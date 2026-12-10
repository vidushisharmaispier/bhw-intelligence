import "server-only";
import OpenAI from "openai";
import { db } from "@/lib/db";
import { dayStart, dayString } from "@/lib/dates";

/**
 * All AI calls go through here. The key stays on the server (OPENAI_API_KEY) and every call
 * is counted, so the app stops for the day once AI_DAILY_LIMIT calls have been made.
 */
export const AI_MODEL = process.env.OPENAI_MODEL || "gpt-6-luna";
const DAILY_LIMIT = Math.max(1, Number.parseInt(process.env.AI_DAILY_LIMIT || "200", 10) || 200);

export class AiError extends Error {}

let client: OpenAI | null = null;
function openai() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new AiError("The OpenAI key isn't set. Add OPENAI_API_KEY to your .env file (and to Vercel), then restart the app.");
  client ??= new OpenAI({ apiKey, timeout: 50_000, maxRetries: 1 });
  return client;
}

export function aiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY);
}

/** Midnight today in the app's time zone. */
function startOfToday() {
  return dayStart(dayString(new Date()));
}

export async function aiUsageToday() {
  const used = await db.activity.count({ where: { action: "ai_call", createdAt: { gte: startOfToday() } } });
  return { used, limit: DAILY_LIMIT, left: Math.max(0, DAILY_LIMIT - used) };
}

async function checkLimit() {
  const { left } = await aiUsageToday();
  if (left <= 0) throw new AiError(`Today's AI limit of ${DAILY_LIMIT} calls is used up. It resets at midnight, or raise AI_DAILY_LIMIT.`);
}

function explain(err: unknown): never {
  if (err instanceof AiError) throw err;
  if (err instanceof OpenAI.APIError) {
    if (err.status === 401) throw new AiError("OpenAI didn't accept the key. Check OPENAI_API_KEY.");
    if (err.status === 429) throw new AiError("OpenAI says the account is over its rate or spending limit. Try again in a minute, or check billing on OpenAI.");
    if (err.status === 404) throw new AiError(`OpenAI doesn't know the model "${AI_MODEL}". Set OPENAI_MODEL to a model your account can use.`);
    throw new AiError(`OpenAI returned an error: ${err.message}`);
  }
  if (err instanceof Error && /timed? ?out/i.test(err.message)) throw new AiError("OpenAI took too long to answer. Try again.");
  throw err;
}

async function logCall(kind: string, threadId: string | undefined, usage: unknown) {
  await db.activity.create({
    data: { action: "ai_call", threadId: threadId ?? null, detail: { kind, model: AI_MODEL, usage: (usage ?? null) as object | null } },
  });
}

/** Ask for an answer that must follow `schema`, and get it back as an object. */
export async function aiJson<T>(opts: {
  kind: string;
  threadId?: string;
  instructions: string;
  input: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
}): Promise<T> {
  await checkLimit();
  try {
    const res = await openai().responses.create({
      model: AI_MODEL,
      instructions: opts.instructions,
      input: opts.input,
      max_output_tokens: opts.maxOutputTokens ?? 4000,
      text: { format: { type: "json_schema", name: opts.schemaName, schema: opts.schema, strict: true } },
    });
    await logCall(opts.kind, opts.threadId, res.usage);
    const text = res.output_text;
    if (!text) throw new AiError("OpenAI sent back an empty answer. Try again.");
    return JSON.parse(text) as T;
  } catch (err) {
    explain(err);
  }
}

/** Ask for plain text. */
export async function aiText(opts: { kind: string; threadId?: string; instructions: string; input: string; maxOutputTokens?: number }) {
  await checkLimit();
  try {
    const res = await openai().responses.create({
      model: AI_MODEL,
      instructions: opts.instructions,
      input: opts.input,
      max_output_tokens: opts.maxOutputTokens ?? 3000,
    });
    await logCall(opts.kind, opts.threadId, res.usage);
    const text = res.output_text?.trim();
    if (!text) throw new AiError("OpenAI sent back an empty answer. Try again.");
    return text;
  } catch (err) {
    explain(err);
  }
}
