import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, MessageSquare } from "lucide-react";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { sortPendingThreads } from "@/modules/matching/match";
import { formatNumber } from "@/lib/utils";
import { dayStart, dayString } from "@/lib/dates";
import { UnmatchedFilters } from "./unmatched-filters";

export const metadata: Metadata = { title: "Unmatched services" };
export const maxDuration = 60;

const RANGES: Record<string, { label: string; days: number | null }> = {
  "7": { label: "in the last 7 days", days: 7 },
  "30": { label: "in the last 30 days", days: 30 },
  all: { label: "in all your uploads", days: null },
};

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
}

function sinceFor(days: number | null) {
  if (days === null) return null;
  return dayStart(dayString(new Date(Date.now() - (days - 1) * 86_400_000)));
}

type Counts = { serviceId: string; matched: number; ranked: number; waiting: number; noText: number };
type Related = { serviceId: string; id: string; title: string; bhwReplyCount: number };

export default async function UnmatchedPage({ searchParams }: PageProps<"/unmatched">) {
  await sortPendingThreads();
  const sp = await searchParams;
  const range = one(sp.range) in RANGES ? one(sp.range) : "7";
  const since = sinceFor(RANGES[range].days);
  const sinceText = since?.toISOString() ?? null;

  const [services, counts, strong, related] = await Promise.all([
    db.service.findMany({
      where: { isActive: true, account: { isActive: true } },
      orderBy: [{ account: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, keywords: true, account: { select: { id: true, name: true } } },
    }),
    db.$queryRaw<Counts[]>`
      SELECT m."serviceId", count(*)::int AS matched,
             count(*) FILTER (WHERE an.model IS NOT NULL AND NOT t."needsAnalysis")::int AS ranked,
             count(*) FILTER (WHERE t."needsAnalysis" AND t."textDownloaded" AND t.status <> 'dismissed')::int AS waiting,
             count(*) FILTER (WHERE NOT t."textDownloaded")::int AS "noText"
      FROM "ServiceMatch" m
      JOIN "Thread" t ON t.id = m."threadId"
      LEFT JOIN "Analysis" an ON an."threadId" = t.id
      WHERE (${sinceText}::text IS NULL OR t."lastActivityAt" >= ${sinceText}::timestamp)
      GROUP BY 1`,
    db.$queryRaw<{ serviceId: string; n: number }[]>`
      SELECT an."serviceId", count(*)::int AS n
      FROM "Analysis" an JOIN "Thread" t ON t.id = an."threadId"
      WHERE an.model IS NOT NULL AND an.priority IN ('high', 'medium') AND an."serviceId" IS NOT NULL
        AND (${sinceText}::text IS NULL OR t."lastActivityAt" >= ${sinceText}::timestamp)
      GROUP BY 1`,
    db.$queryRaw<Related[]>`
      SELECT "serviceId", id, title, "bhwReplyCount" FROM (
        SELECT m."serviceId", t.id, t.title, t."bhwReplyCount",
               row_number() OVER (PARTITION BY m."serviceId" ORDER BY m.score DESC, t."lastActivityAt" DESC NULLS LAST) AS rn
        FROM "ServiceMatch" m JOIN "Thread" t ON t.id = m."threadId"
        WHERE (${sinceText}::text IS NULL OR t."lastActivityAt" >= ${sinceText}::timestamp)
      ) x WHERE rn <= 3`,
  ]);

  const countBy = new Map(counts.map((c) => [c.serviceId, c]));
  const strongBy = new Map(strong.map((s) => [s.serviceId, s.n]));
  const relatedBy = new Map<string, Related[]>();
  for (const r of related) relatedBy.set(r.serviceId, [...(relatedBy.get(r.serviceId) ?? []), r]);
  const label = RANGES[range].label;

  const rows = services.map((s) => {
    const c = countBy.get(s.id) ?? { matched: 0, ranked: 0, waiting: 0, noText: 0 };
    const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
    const good = strongBy.get(s.id) ?? 0;
    let reason: string;
    if (s.keywords.length === 0) reason = "It has no keywords, so no thread can match it. Add some on the Account strategy page if you want threads for it.";
    else if (c.matched === 0) reason = `No thread ${label} mentions any of its keywords (${s.keywords.slice(0, 4).join(", ")}${s.keywords.length > 4 ? " and more" : ""}).`;
    else if (c.waiting > 0) reason = `${many(c.waiting, "thread mentions its keywords but hasn't", "threads mention its keywords but haven't")} been ranked yet. Rank them on the Priority page.`;
    else if (c.ranked === 0 && c.noText > 0) reason = `${many(c.noText, "thread mentions", "threads mention")} its keywords, but the export didn't include ${c.noText === 1 ? "its" : "their"} text yet, so the AI can't rank ${c.noText === 1 ? "it" : "them"}. A later upload usually fills it in.`;
    else reason = `${many(c.matched, "thread mentions", "threads mention")} its keywords, but the AI ranked ${c.matched === 1 ? "it" : "them"} Low or not relevant, or chose another service.`;
    return { ...s, matched: c.matched, good, reason, related: relatedBy.get(s.id) ?? [] };
  });
  const unmatched = rows.filter((r) => r.good === 0);
  const matched = rows.filter((r) => r.good > 0);

  return (
    <div className="mx-auto max-w-[1000px] space-y-6">
      <PageHeader
        title="Unmatched services"
        description="Services that found no High or Medium thread, and why. Nothing is pushed where it doesn't fit: these simply had no real opportunity in the period."
      />

      <UnmatchedFilters range={range} />

      <p className="text-[15px]">
        <span className="font-semibold">{unmatched.length} of {rows.length} services</span> found no strong match {label}.
      </p>

      {unmatched.length ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {unmatched.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:px-6">
                <div className="flex min-w-0 flex-1 gap-3">
                  <Avatar name={s.account.name} size={34} className="mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium">{s.name}</p>
                    <p className="text-[13px] text-muted">{s.account.name}</p>
                    <p className="mt-1.5 max-w-[70ch] text-[13.5px]">{s.reason}</p>
                    {s.related.length ? (
                      <div className="mt-2 space-y-1">
                        <p className="text-xs text-faint">Closest discussions</p>
                        <ul className="space-y-1">
                          {s.related.map((r) => (
                            <li key={r.id} className="flex items-center gap-2 text-[13px]">
                              <Link href={`/threads/${r.id}`} className="line-clamp-1 hover:text-accent">{r.title}</Link>
                              <span className="flex shrink-0 items-center gap-1 text-faint"><MessageSquare className="size-3" />{formatNumber(r.bhwReplyCount)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="shrink-0 sm:text-right">
                  <Badge>{formatNumber(s.matched)} keyword {s.matched === 1 ? "match" : "matches"}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="flex items-center gap-3 px-6 py-6 text-[14px]">
          <CheckCircle2 className="size-5 text-fresh" /> Every service had at least one High or Medium thread {label}.
        </Card>
      )}

      {matched.length ? (
        <Card className="overflow-hidden">
          <details>
            <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
              <CheckCircle2 className="size-4 text-fresh" />
              <span className="text-[15px] font-semibold">{matched.length} services with opportunities</span>
              <span className="text-[13px] text-muted">Open to see them</span>
            </summary>
            <ul className="divide-y divide-line border-t border-line">
              {matched.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                  <Avatar name={s.account.name} size={26} />
                  <span className="min-w-0 flex-1 text-[14px]">
                    <span className="font-medium">{s.name}</span> <span className="text-muted">{s.account.name}</span>
                  </span>
                  <Link href={`/priority?account=${s.account.id}`} className={buttonClass("ghost", undefined, "sm")}>
                    {formatNumber(s.good)} High or Medium
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      ) : null}
    </div>
  );
}
