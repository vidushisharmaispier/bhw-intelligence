import "server-only";
import { db } from "@/lib/db";

export type Fit = {
  accountId: string;
  accountName: string;
  serviceName: string;
  score: number;
  keywords: string[];
};

/**
 * For each thread, the accounts whose services fit it, best first.
 * Best = most keyword points; on a tie, the account listed first on the Account strategy page.
 * One entry per account (its best service).
 */
export async function fitsForThreads(threadIds: string[]) {
  const out = new Map<string, Fit[]>();
  if (threadIds.length === 0) return out;
  const rows = await db.serviceMatch.findMany({
    where: { threadId: { in: threadIds }, service: { isActive: true, account: { isActive: true } } },
    select: {
      threadId: true,
      score: true,
      keywords: true,
      service: { select: { name: true, sortOrder: true, account: { select: { id: true, name: true, sortOrder: true } } } },
    },
  });
  rows.sort(
    (a, b) =>
      b.score - a.score ||
      a.service.account.sortOrder - b.service.account.sortOrder ||
      a.service.sortOrder - b.service.sortOrder,
  );
  for (const r of rows) {
    const list = out.get(r.threadId) ?? [];
    if (list.some((f) => f.accountId === r.service.account.id)) continue;
    list.push({
      accountId: r.service.account.id,
      accountName: r.service.account.name,
      serviceName: r.service.name,
      score: r.score,
      keywords: r.keywords,
    });
    out.set(r.threadId, list);
  }
  return out;
}

/** Topics grouped by category, in the order set on the Settings page. */
export async function topicGroups() {
  const topics = await db.topic.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const groups: { category: string; topics: typeof topics }[] = [];
  for (const t of topics) {
    let g = groups.find((x) => x.category === t.category);
    if (!g) {
      g = { category: t.category, topics: [] };
      groups.push(g);
    }
    g.topics.push(t);
  }
  return groups;
}
