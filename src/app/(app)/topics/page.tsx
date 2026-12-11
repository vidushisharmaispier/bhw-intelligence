import type { Metadata } from "next";
import Link from "next/link";
import {
  Bot, ChevronDown, Folder, Globe, Megaphone, MessageSquare, MessagesSquare, Search, Send, Share2, Wallet, CircleHelp, Clock,
  type LucideIcon,
} from "lucide-react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { Card, IconTile, PageHeader, type TileColor } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { sortPendingThreads } from "@/modules/matching/match";
import { fitsForThreads, topicGroups } from "@/modules/matching/queries";
import { cn, formatDate, formatNumber, timeAgo } from "@/lib/utils";
import { TopicFilters } from "./topic-filters";

export const metadata: Metadata = { title: "Category & topics" };
export const maxDuration = 60;

const PER_TOPIC = 15;

const LOOK: Record<string, { icon: LucideIcon; color: TileColor }> = {
  SEO: { icon: Search, color: "emerald" },
  Reddit: { icon: MessagesSquare, color: "rose" },
  Telegram: { icon: Send, color: "sky" },
  "Paid ads": { icon: Megaphone, color: "amber" },
  "AI and automation": { icon: Bot, color: "teal" },
  "Social media": { icon: Share2, color: "rose" },
  Websites: { icon: Globe, color: "sky" },
  "Making money": { icon: Wallet, color: "amber" },
};

const RANGES: Record<string, { label: string; days: number }> = {
  "1": { label: "Last 24 hours", days: 1 },
  "7": { label: "Last 7 days", days: 7 },
  "30": { label: "Last 30 days", days: 30 },
};

/** The moment `days` days ago (kept outside the page so rendering stays predictable). */
function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000);
}

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
}

type Row = { id: string; title: string; author: string; bhwReplyCount: number; lastActivityAt: Date | null; topicId: string };

export default async function TopicsPage({ searchParams }: PageProps<"/topics">) {
  await sortPendingThreads();
  const sp = await searchParams;
  const q = one(sp.q);
  const range = one(sp.range) in RANGES ? one(sp.range) : "";
  const onlyCategory = one(sp.category);
  const since = range ? daysAgo(RANGES[range].days) : null;

  const where: Prisma.ThreadWhereInput = {
    ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
    ...(since ? { lastActivityAt: { gte: since } } : {}),
  };
  const like = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null;
  const sinceText = since ? since.toISOString() : null;

  const [groups, counts, unsorted, rows] = await Promise.all([
    topicGroups(),
    db.thread.groupBy({
      by: ["topicId"],
      where: { ...where, topicId: { not: null } },
      _count: { _all: true },
      _sum: { bhwReplyCount: true },
    }),
    db.thread.count({ where: { ...where, topicId: null } }),
    db.$queryRaw<Row[]>`
      SELECT id, title, author, "bhwReplyCount", "lastActivityAt", "topicId" FROM (
        SELECT t.id, t.title, t.author, t."bhwReplyCount", t."lastActivityAt", t."topicId",
               row_number() OVER (PARTITION BY t."topicId" ORDER BY t."lastActivityAt" DESC NULLS LAST, t.id) AS rn
        FROM "Thread" t
        WHERE t."topicId" IS NOT NULL
          AND (${like}::text IS NULL OR t.title ILIKE ${like}::text)
          AND (${sinceText}::text IS NULL OR t."lastActivityAt" >= ${sinceText}::timestamp)
      ) x
      WHERE rn <= ${PER_TOPIC}`,
  ]);

  const countBy = new Map(counts.map((c) => [c.topicId!, { threads: c._count._all, replies: c._sum.bhwReplyCount ?? 0 }]));
  const rowsBy = new Map<string, Row[]>();
  for (const r of rows) rowsBy.set(r.topicId, [...(rowsBy.get(r.topicId) ?? []), r]);
  const fits = await fitsForThreads(rows.map((r) => r.id));

  const shown = groups
    .filter((g) => !onlyCategory || g.category === onlyCategory)
    .map((g) => {
      const topics = g.topics.map((t) => ({ ...t, ...(countBy.get(t.id) ?? { threads: 0, replies: 0 }) }));
      return { ...g, topics, threads: topics.reduce((n, t) => n + t.threads, 0) };
    });
  const filtering = Boolean(q || range);
  const totalShown = shown.reduce((n, g) => n + g.threads, 0);

  return (
    <div className="mx-auto max-w-[1360px] space-y-6">
      <PageHeader
        title="Category & topics"
        description="Every saved thread, sorted into a topic by the keywords in its title, first post and BHW sub-forum. Open a topic to see its latest threads, and change the topics and keywords on the Settings page."
        actions={<Link href="/settings" className={buttonClass("secondary", undefined, "sm")}>Edit topics</Link>}
      />

      <TopicFilters
        q={q}
        range={range}
        category={onlyCategory}
        ranges={Object.entries(RANGES).map(([value, r]) => ({ value, label: r.label }))}
        categories={groups.map((g) => g.category)}
      />

      {filtering ? (
        <p className="text-[14px] text-muted">
          {formatNumber(totalShown)} sorted {totalShown === 1 ? "thread matches" : "threads match"}
          {q ? <> &ldquo;{q}&rdquo;</> : null}
          {range ? ` in the ${RANGES[range].label.toLowerCase()}` : null}.
        </p>
      ) : null}

      {shown.map((g) => {
        const look = LOOK[g.category] ?? { icon: Folder, color: "teal" as const };
        const withThreads = g.topics.filter((t) => t.threads > 0);
        const empty = g.topics.filter((t) => t.threads === 0);
        if (filtering && withThreads.length === 0) return null;
        return (
          <Card key={g.category} className="overflow-hidden">
            <div className="flex items-center gap-3.5 px-5 pt-5 pb-4 sm:px-6">
              <IconTile icon={look.icon} color={look.color} />
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] font-semibold">{g.category}</h2>
                <p className="text-[13px] text-muted">
                  {formatNumber(g.threads)} {g.threads === 1 ? "thread" : "threads"} in {withThreads.length} of {g.topics.length} topics
                </p>
              </div>
              {g.threads > 0 ? (
                <Link href={`/threads?topic=${encodeURIComponent(`c:${g.category}`)}`} className={buttonClass("ghost", "hidden sm:inline-flex", "sm")}>
                  See all
                </Link>
              ) : null}
            </div>

            {withThreads.length > 0 ? (
              <ul className="divide-y divide-line border-t border-line">
                {withThreads.map((t) => {
                  const list = rowsBy.get(t.id) ?? [];
                  return (
                    <li key={t.id}>
                      <details className="group" open={filtering}>
                        <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-3.5 hover:bg-raised sm:px-6 [&::-webkit-details-marker]:hidden">
                          <span className="min-w-0 flex-1 text-[15px] font-medium">{t.name}</span>
                          <span className="hidden text-[13px] text-faint tabular-nums sm:inline">{formatNumber(t.replies)} replies</span>
                          <span className="w-20 text-right text-[13px] font-semibold text-accent tabular-nums">
                            {formatNumber(t.threads)} {t.threads === 1 ? "thread" : "threads"}
                          </span>
                          <ChevronDown className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="border-t border-line bg-raised">
                          <ul className="divide-y divide-line">
                            {list.map((r) => {
                              const best = fits.get(r.id)?.[0];
                              return (
                                <li key={r.id} className="relative flex items-start gap-3 px-5 py-3 hover:bg-surface sm:px-6 sm:pl-10">
                                  <div className="min-w-0 flex-1">
                                    <Link href={`/threads/${r.id}`} className="line-clamp-2 text-[14px] font-medium after:absolute after:inset-0 hover:text-accent">
                                      {r.title}
                                    </Link>
                                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted">
                                      <span>{r.author}</span>
                                      <span className="flex items-center gap-1" title={formatDate(r.lastActivityAt)}>
                                        <Clock className="size-3 text-faint" /> {timeAgo(r.lastActivityAt)}
                                      </span>
                                      <span className="flex items-center gap-1">
                                        <MessageSquare className="size-3 text-faint" /> {formatNumber(r.bhwReplyCount)}
                                      </span>
                                    </p>
                                  </div>
                                  {best ? <Badge tone="accent" title={`Fits ${best.serviceName}`}>{best.accountName}</Badge> : null}
                                </li>
                              );
                            })}
                          </ul>
                          {t.threads > list.length ? (
                            <div className="px-5 py-2.5 sm:px-6 sm:pl-10">
                              <Link href={`/threads?topic=${t.id}`} className="text-[13px] font-medium text-accent hover:underline">
                                See all {formatNumber(t.threads)} threads in {t.name}
                              </Link>
                            </div>
                          ) : null}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {!filtering && empty.length > 0 ? (
              <p className={cn("px-5 py-3 text-[13px] text-faint sm:px-6", withThreads.length > 0 && "border-t border-line")}>
                No threads yet in {empty.map((t) => t.name).join(", ")}.
              </p>
            ) : null}
          </Card>
        );
      })}

      {!onlyCategory ? (
        <Card className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <IconTile icon={CircleHelp} color="amber" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold">
              {formatNumber(unsorted)} {unsorted === 1 ? "thread doesn't" : "threads don't"} fit any topic
            </h2>
            <p className="text-[13px] text-muted">
              Mostly introductions and off-topic chat. If you see threads you care about, add their words as keywords on the Settings page.
            </p>
          </div>
          {unsorted > 0 ? (
            <Link href="/threads?topic=none" className={buttonClass("secondary", undefined, "sm")}>See them</Link>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
