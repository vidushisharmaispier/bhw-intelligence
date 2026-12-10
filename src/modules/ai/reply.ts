import "server-only";
import { db } from "@/lib/db";
import { AiError, AI_MODEL, aiText } from "./client";
import { describeThread, loadThreadForAi } from "./context";

export const REPLY_CHANGES = {
  generate: "Write the reply.",
  regenerate: "Write a new, different version of the reply from scratch.",
  shorter: "Rewrite the current draft shorter, keeping its main point.",
  longer: "Rewrite the current draft with more useful detail, still under 200 words.",
  professional: "Rewrite the current draft in a more professional tone.",
  casual: "Rewrite the current draft in a more relaxed, forum-style tone.",
} as const;
export type ReplyChange = keyof typeof REPLY_CHANGES;

const INSTRUCTIONS = `You write forum replies for BlackHatWorld (BHW). The team posts them by hand from the seller account named below.

Write like an experienced forum member, not like an AI:
- No openers such as "Great question" or "As an expert", no sign-off, no emojis, no hashtags. Use a list only if the thread asks for one.
- Be plain, direct and specific to what this thread says. Don't repeat points earlier replies already made; add something new.
- Never invent experience, results, numbers, client names or case studies. Never promise guaranteed results or rankings.
- No links, prices, contact details or Telegram handles unless the style notes say so.
- If the starter wants to hire or buy: say briefly what this account does that fits, ask 2 or 3 useful questions about their project (such as niche, budget, timeline, what they already tried), and invite them to send a PM. Keep it short.
- If it is a discussion or a question: give genuinely useful help first. Mention the account's service at most once, lightly, and only if it really fits. Often, don't pitch at all.
- Usually 40 to 120 words. BHW replies are short.
Return only the reply text.`;

/** Writes (or rewrites) a suggested reply and saves it. */
export async function draftReply(opts: { threadId: string; accountId: string | null; change: ReplyChange; current?: string }) {
  const thread = await loadThreadForAi(opts.threadId);
  if (!thread) throw new AiError("That thread no longer exists.");
  const [account, analysis] = await Promise.all([
    opts.accountId
      ? db.account.findUnique({
          where: { id: opts.accountId },
          select: { id: true, name: true, replyStyle: true, services: { where: { isActive: true }, select: { name: true } } },
        })
      : null,
    db.analysis.findUnique({ where: { threadId: opts.threadId }, select: { intent: true, isPotentialClient: true, service: { select: { name: true } } } }),
  ]);
  const rewriting = opts.change !== "generate" && opts.change !== "regenerate";
  if (rewriting && !opts.current?.trim()) throw new AiError("There's no draft to change yet. Suggest a reply first.");

  const buying = analysis?.isPotentialClient || analysis?.intent === "hiring";
  const input = [
    account ? `ACCOUNT: ${account.name}` : "ACCOUNT: none chosen (write a helpful reply without promoting any service)",
    account ? `ITS SERVICES: ${account.services.map((s) => s.name).join("; ") || "none listed"}` : "",
    analysis?.service ? `SERVICE THAT FITS THIS THREAD: ${analysis.service.name}` : "",
    account?.replyStyle ? `STYLE NOTES: ${account.replyStyle}` : "",
    `THREAD TYPE: ${buying ? "the starter wants to hire or buy" : "discussion or question"}`,
    "",
    describeThread(thread),
    "",
    rewriting ? `CURRENT DRAFT:\n${opts.current!.trim()}\n` : "",
    `TASK: ${REPLY_CHANGES[opts.change]}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  const content = await aiText({ kind: "reply", threadId: opts.threadId, instructions: INSTRUCTIONS, input, maxOutputTokens: 2500 });
  const saved = await db.suggestedReply.create({
    data: { threadId: opts.threadId, accountId: account?.id ?? null, instruction: opts.change, content, model: AI_MODEL },
    select: { id: true, content: true, createdAt: true },
  });
  return saved;
}
