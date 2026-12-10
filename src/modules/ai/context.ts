import "server-only";
import { db } from "@/lib/db";

const OP_CHARS = 6000;
const REPLY_CHARS = 700;
const REPLIES_SENT = 15;

/** The parts of a thread the AI is shown: title, where it was posted, first post and the latest replies. */
export async function loadThreadForAi(threadId: string) {
  const thread = await db.thread.findUnique({
    where: { id: threadId },
    select: {
      id: true, title: true, author: true, forumCategory: true, forumSection: true, bhwReplyCount: true, textDownloaded: true,
      topic: { select: { name: true, category: true } },
      posts: { orderBy: [{ postedAt: "asc" }, { bhwId: "asc" }], select: { author: true, content: true, postedAt: true, isOpeningPost: true } },
      matches: { select: { score: true, keywords: true, service: { select: { name: true, account: { select: { name: true } } } } } },
    },
  });
  if (!thread) return null;
  const opening = thread.posts.find((p) => p.isOpeningPost);
  const replies = thread.posts.filter((p) => !p.isOpeningPost);
  return { ...thread, opening, replies };
}

export type AiThread = NonNullable<Awaited<ReturnType<typeof loadThreadForAi>>>;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)} [cut]` : text);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "unknown date");

export function describeThread(t: AiThread) {
  const latest = t.replies.slice(-REPLIES_SENT);
  const lines = [
    `TITLE: ${t.title}`,
    `BHW FORUM: ${t.forumCategory} > ${t.forumSection}`,
    `STARTED BY: ${t.author}`,
    `REPLIES ON BHW: ${t.bhwReplyCount}`,
    "",
    "FIRST POST:",
    t.opening?.content ? cut(t.opening.content, OP_CHARS) : "(the export did not include the first post's text)",
    "",
    latest.length
      ? `LATEST ${latest.length} OF ${t.replies.length} SAVED REPLIES (oldest first):`
      : "REPLIES: none saved",
    ...latest.map((r) => `- ${r.author} (${day(r.postedAt)}): ${cut(r.content.replace(/\s+/g, " ").trim(), REPLY_CHARS)}`),
  ];
  return lines.join("\n");
}

/** The source text the AI may quote from, for checking that quotes are real. */
export function sourceText(t: AiThread) {
  return [t.title, t.opening?.content ?? "", ...t.replies.map((r) => r.content)].join("\n");
}

export async function loadAccountsForAi() {
  return db.account.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true, name: true, replyStyle: true,
      services: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } },
    },
  });
}

export type AiAccounts = Awaited<ReturnType<typeof loadAccountsForAi>>;

export function describeAccounts(accounts: AiAccounts) {
  return accounts
    .filter((a) => a.services.length)
    .map((a) => `- ${a.name}: ${a.services.map((s) => s.name).join("; ")}`)
    .join("\n");
}

/** Squash spacing and case so a quote can be found in the source even if line breaks differ. */
export function squash(text: string) {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}
