import "server-only";
import { db } from "@/lib/db";

/**
 * Step 2 sorting. Every thread gets:
 * - one topic (the topic whose keywords fit it best), and
 * - the services whose keywords fit it, which tells you which account could reply.
 *
 * Only the thread title and the first post are read, because they say what the person who
 * started the thread wants. A keyword in the title counts 3 points, a keyword only in the
 * first post counts 1 point. A topic or service needs at least 2 points to count, so one
 * passing mention in a long post is not enough.
 *
 * For topics (not for accounts) the BHW forum section also counts 2 points, so a thread in
 * "Pay Per Click" lands in the PPC topic even when its title is vague.
 */
export const MIN_SCORE = 2;
const TITLE_POINTS = 3;
const SECTION_POINTS = 2;
const BODY_POINTS = 1;
const BATCH = 500;

/** Lower case, letters and digits only, single spaces, padded so whole words can be found. */
export function normalizeText(text: string) {
  return ` ${text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim()} `;
}

export function cleanKeyword(keyword: string) {
  return normalizeText(keyword).trim();
}

/** Whole-word match that also accepts a plain plural ("backlink" finds "backlinks"). */
function contains(text: string, keyword: string) {
  return text.includes(` ${keyword} `) || text.includes(` ${keyword}s `) || text.includes(` ${keyword}es `);
}

export function scoreKeywords(title: string, body: string, keywords: string[], section = "") {
  let score = 0;
  const found: string[] = [];
  for (const raw of keywords) {
    const keyword = cleanKeyword(raw);
    if (!keyword) continue;
    if (contains(title, keyword)) {
      score += TITLE_POINTS;
      found.push(raw);
    } else if (section && contains(section, keyword)) {
      score += SECTION_POINTS;
      found.push(raw);
    } else if (contains(body, keyword)) {
      score += BODY_POINTS;
      found.push(raw);
    }
  }
  return { score, found };
}

/** Splits a comma or line separated list typed by you into clean, unique keywords. */
export function parseKeywords(input: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of input.split(/[,\n]/)) {
    const text = part.trim().toLowerCase();
    const key = cleanKeyword(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

async function loadRules() {
  const [topics, services] = await Promise.all([
    db.topic.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, keywords: true } }),
    db.service.findMany({
      where: { isActive: true, account: { isActive: true } },
      orderBy: [{ account: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, keywords: true },
    }),
  ]);
  return { topics, services };
}

type Rules = Awaited<ReturnType<typeof loadRules>>;

async function sortBatch(rules: Rules, ids: string[]) {
  const threads = await db.thread.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      title: true,
      forumSection: true,
      posts: { where: { isOpeningPost: true }, select: { content: true }, take: 1 },
    },
  });

  const topicRows: { id: string; topicId: string | null }[] = [];
  const matches: { threadId: string; serviceId: string; score: number; keywords: string[] }[] = [];

  for (const t of threads) {
    const title = normalizeText(t.title);
    const body = normalizeText(t.posts[0]?.content ?? "");
    const section = normalizeText(t.forumSection);

    // Topics are already in order, so on a tie the earlier (more specific) topic wins.
    let best: { id: string; score: number } | null = null;
    for (const topic of rules.topics) {
      const { score } = scoreKeywords(title, body, topic.keywords, section);
      if (score >= MIN_SCORE && (!best || score > best.score)) best = { id: topic.id, score };
    }
    topicRows.push({ id: t.id, topicId: best?.id ?? null });

    for (const service of rules.services) {
      const { score, found } = scoreKeywords(title, body, service.keywords);
      if (score >= MIN_SCORE) matches.push({ threadId: t.id, serviceId: service.id, score, keywords: found });
    }
  }

  const threadIds = threads.map((t) => t.id);
  await db.$transaction([
    db.$executeRaw`
      UPDATE "Thread" AS t SET "topicId" = r."topicId", "matchedAt" = now() AT TIME ZONE 'UTC'
      FROM jsonb_to_recordset(${JSON.stringify(topicRows)}::jsonb) AS r(id text, "topicId" text)
      WHERE t.id = r.id`,
    db.serviceMatch.deleteMany({ where: { threadId: { in: threadIds } } }),
    db.serviceMatch.createMany({ data: matches }),
  ]);
  return threads.length;
}

/** Sorts every thread that has not been sorted yet (new threads, or all of them after a settings change). */
export async function sortPendingThreads() {
  const first = await db.thread.findFirst({ where: { matchedAt: null }, select: { id: true } });
  if (!first) return 0;
  const rules = await loadRules();
  let done = 0;
  for (;;) {
    const batch = await db.thread.findMany({ where: { matchedAt: null }, select: { id: true }, take: BATCH });
    if (batch.length === 0) break;
    const sorted = await sortBatch(rules, batch.map((b) => b.id));
    done += sorted;
    if (sorted === 0) break;
  }
  return done;
}

/** Call after any change to topics, accounts or services: every thread is sorted again with the new rules. */
export async function sortAllThreads() {
  await db.$executeRaw`UPDATE "Thread" SET "matchedAt" = NULL`;
  return sortPendingThreads();
}
