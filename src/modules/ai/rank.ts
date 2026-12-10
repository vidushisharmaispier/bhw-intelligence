import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { AiError, AI_MODEL, aiJson } from "./client";
import { describeAccounts, describeThread, loadAccountsForAi, loadThreadForAi, sourceText, squash, type AiAccounts } from "./context";

/** BHW sub-forums where people post what they want to buy. */
export const HIRING_SECTIONS = ["Hire a Freelancer", "Want To Buy"];

/**
 * Threads worth sending to the AI: their text is in, they changed since they were last ranked,
 * you haven't dismissed them, and either a service's keywords fit or they are in a hiring sub-forum.
 */
export const waitingWhere: Prisma.ThreadWhereInput = {
  needsAnalysis: true,
  textDownloaded: true,
  status: { not: "dismissed" },
  OR: [
    { matches: { some: { service: { isActive: true, account: { isActive: true } } } } },
    { forumSection: { in: HIRING_SECTIONS } },
  ],
};

export async function countWaiting() {
  return db.thread.count({ where: waitingWhere });
}

const INSTRUCTIONS = `You help a team that sells marketing services on the BlackHatWorld (BHW) forum decide which threads are worth a reply, and from which of their seller accounts.

Decide for the thread you are given:
- priority:
  high = the person who started the thread wants to hire or buy something that one of the listed services provides (a hiring request, "service wanted", asking for quotes or prices, a stated budget).
  medium = a problem or discussion squarely about one of the listed services, where a helpful expert reply would show the account knows the subject. No clear wish to buy.
  low = only loosely related, or quiet, or the thread is mostly sellers advertising.
  none = nothing to do with any listed service.
- intent: hiring (wants to hire or buy), potential_client (could become a buyer), question, discussion, selling (the starter advertises their own service), or none.
- is_potential_client: true only when the starter shows a real wish to buy or hire. A good discussion is not a potential client.
- account and service: the single best account and one of THAT account's services, copied exactly from the list. Use null for both when no service genuinely fits. Never stretch a service to make it fit.
- reason: one or two plain sentences for the team saying why.
- budget and timeline: only when written in the thread, copied exactly as written (for example "$1,750" or "Less than 1 month"). Otherwise null. Never guess.
- evidence: up to 3 short quotes, copied word for word from the thread, that support the decision.
- confidence: a number from 0 to 1.
- next_action: one short instruction, for example "Reply as ZenWolf and ask about their niche and budget" or "Skip".

Rules: use only what is written in the thread. Do not invent facts, numbers, names or needs. If the first post is missing, judge from the title and replies and lower your confidence. A starter who is selling their own service is low or none.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["priority", "intent", "is_potential_client", "account", "service", "reason", "budget", "timeline", "evidence", "confidence", "next_action"],
  properties: {
    priority: { type: "string", enum: ["high", "medium", "low", "none"] },
    intent: { type: "string", enum: ["hiring", "potential_client", "question", "discussion", "selling", "none"] },
    is_potential_client: { type: "boolean" },
    account: { type: ["string", "null"] },
    service: { type: ["string", "null"] },
    reason: { type: "string" },
    budget: { type: ["string", "null"] },
    timeline: { type: ["string", "null"] },
    evidence: { type: "array", items: { type: "string" } },
    confidence: { type: "number" },
    next_action: { type: "string" },
  },
} as const;

type Answer = {
  priority: "high" | "medium" | "low" | "none";
  intent: string;
  is_potential_client: boolean;
  account: string | null;
  service: string | null;
  reason: string;
  budget: string | null;
  timeline: string | null;
  evidence: string[];
  confidence: number;
  next_action: string;
};

const digits = (s: string) => s.replace(/[^0-9]/g, "");

/** Keep only what can be found in the thread, so nothing invented is shown as fact. */
function checkAnswer(a: Answer, source: string, accounts: AiAccounts) {
  const plain = squash(source);
  const plainDigits = source.replace(/[,\s]/g, "");

  const account = a.account ? accounts.find((x) => x.name.toLowerCase() === a.account!.trim().toLowerCase()) : undefined;
  const service = account && a.service ? account.services.find((s) => s.name.toLowerCase() === a.service!.trim().toLowerCase()) : undefined;
  const fits = a.priority !== "none" && account && service;

  const budget = a.budget && digits(a.budget) && plainDigits.includes(digits(a.budget)) ? a.budget.trim() : null;
  const timeline = a.timeline && plain.includes(squash(a.timeline)) ? a.timeline.trim() : null;
  const evidence = a.evidence
    .map((q) => q.trim().replace(/^["“']|["”']$/g, ""))
    .filter((q) => q.length >= 4 && plain.includes(squash(q)))
    .slice(0, 3)
    .map((quote) => ({ quote }));

  return {
    priority: a.priority,
    intent: a.intent,
    isPotentialClient: a.is_potential_client,
    accountId: fits ? account.id : null,
    serviceId: fits ? service.id : null,
    reason: a.reason.trim().slice(0, 1000),
    budget,
    timeline,
    evidence,
    confidence: Math.min(1, Math.max(0, Number(a.confidence) || 0)),
    nextAction: a.next_action.trim().slice(0, 300),
  };
}

/** Ranks one thread and saves the result. */
export async function rankThread(threadId: string, accounts?: AiAccounts) {
  const thread = await loadThreadForAi(threadId);
  if (!thread) throw new AiError("That thread no longer exists.");
  accounts ??= await loadAccountsForAi();
  const hints = thread.matches.length
    ? thread.matches.map((m) => `- ${m.service.account.name} / ${m.service.name} (found: ${m.keywords.join(", ")})`).join("\n")
    : "- none";
  const input = [
    "ACCOUNTS AND THEIR SERVICES:",
    describeAccounts(accounts) || "- (no active accounts)",
    "",
    "KEYWORD MATCHES (only a hint, can be wrong):",
    hints,
    "",
    "THREAD:",
    describeThread(thread),
  ].join("\n");

  const answer = await aiJson<Answer>({
    kind: "rank",
    threadId,
    instructions: INSTRUCTIONS,
    input,
    schemaName: "thread_priority",
    schema: SCHEMA as unknown as Record<string, unknown>,
  });
  const data = checkAnswer(answer, sourceText(thread), accounts);
  await db.$transaction([
    db.analysis.upsert({
      where: { threadId },
      create: { threadId, ...data, model: AI_MODEL },
      update: { ...data, model: AI_MODEL, analyzedAt: new Date() },
    }),
    db.thread.update({ where: { id: threadId }, data: { needsAnalysis: false } }),
    db.activity.create({ data: { threadId, action: "thread_ranked", detail: { priority: data.priority } } }),
  ]);
  return data;
}

/** Ranks the next few waiting threads at the same time. Newest activity first. */
export async function rankNext(count = 4) {
  const next = await db.thread.findMany({
    where: waitingWhere,
    orderBy: [{ lastActivityAt: { sort: "desc", nulls: "last" } }],
    take: count,
    select: { id: true, title: true },
  });
  const accounts = await loadAccountsForAi();
  const results = await Promise.allSettled(next.map((t) => rankThread(t.id, accounts)));
  const failed = results
    .map((r, i) => (r.status === "rejected" ? { title: next[i].title, error: r.reason instanceof Error ? r.reason.message : String(r.reason) } : null))
    .filter((x): x is { title: string; error: string } => x !== null);
  return { done: results.length - failed.length, failed, waiting: await countWaiting() };
}
