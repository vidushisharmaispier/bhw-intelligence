import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ExternalLink, StickyNote } from "lucide-react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { dayString } from "@/lib/dates";

export const metadata: Metadata = { title: "Reply manager" };

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
}

/** A follow-up date is saved as that calendar day, so it is due once today's date reaches it. */
function dueBy() {
  return new Date(`${dayString(new Date())}T00:00:00Z`);
}

const TABS = {
  all: { label: "Everything you worked on", where: { status: { not: "new" } } },
  ready: { label: "Ready to reply", where: { status: "ready" } },
  saved: { label: "Saved", where: { status: "saved" } },
  replied: { label: "Replied", where: { status: "replied" } },
  followup: { label: "Follow-ups due", where: {} },
  dismissed: { label: "Dismissed", where: { status: "dismissed" } },
} satisfies Record<string, { label: string; where: Prisma.ThreadWhereInput }>;

export default async function RepliesPage({ searchParams }: PageProps<"/replies">) {
  const sp = await searchParams;
  const tab = (one(sp.tab) in TABS ? one(sp.tab) : "all") as keyof typeof TABS;
  const account = one(sp.account);
  const due = dueBy();
  const followWhere: Prisma.ThreadWhereInput = { followUpAt: { lte: due }, status: { not: "dismissed" } };

  const where: Prisma.ThreadWhereInput = {
    ...(tab === "followup" ? followWhere : TABS[tab].where),
    ...(account ? { repliedWith: account } : {}),
  };

  const [threads, counts, followUps, accounts] = await Promise.all([
    db.thread.findMany({
      where,
      orderBy: [{ followUpAt: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 200,
      select: {
        id: true, title: true, url: true, status: true, repliedWith: true, replyUrl: true, notes: true, followUpAt: true, lastActivityAt: true,
        analysis: { select: { priority: true, model: true, account: { select: { name: true } } } },
      },
    }),
    db.thread.groupBy({ by: ["status"], _count: { _all: true } }),
    db.thread.count({ where: followWhere }),
    db.thread.groupBy({ by: ["repliedWith"], where: { repliedWith: { not: null } }, _count: { _all: true } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const tabCount: Record<string, number> = {
    all: counts.filter((c) => c.status !== "new").reduce((n, c) => n + c._count._all, 0),
    ready: count("ready"), saved: count("saved"), replied: count("replied"), followup: followUps, dismissed: count("dismissed"),
  };
  const link = (t: string, a = account) => {
    const p = new URLSearchParams();
    if (t !== "all") p.set("tab", t);
    if (a) p.set("account", a);
    const s = p.toString();
    return s ? `/replies?${s}` : "/replies";
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-6">
      <PageHeader
        title="Reply manager"
        description="Threads you've worked on: what you replied to, with which account, your notes and follow-up dates. Change any of these on the thread's page."
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard color="amber" label="Ready to reply" value={formatNumber(tabCount.ready)} hint="Marked as ready" />
        <StatCard color="sky" label="Saved for later" value={formatNumber(tabCount.saved)} hint="Come back to these" />
        <StatCard color="emerald" label="Replied" value={formatNumber(tabCount.replied)} hint="Posted on BHW" />
        <StatCard color="rose" label="Follow-ups due" value={formatNumber(tabCount.followup)} hint="Today or earlier" />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <nav className="flex flex-wrap gap-1.5" aria-label="Which threads">
          {Object.entries(TABS).map(([key, t]) => (
            <Link
              key={key}
              href={link(key)}
              aria-current={tab === key ? "page" : undefined}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[13px] font-medium",
                tab === key ? "bg-[linear-gradient(90deg,#10b981,#0d9488)] text-white" : "bg-surface text-muted shadow-panel ring-1 ring-line hover:text-ink",
              )}
            >
              {t.label} <span className={tab === key ? "text-white/80" : "text-faint"}>{formatNumber(tabCount[key] ?? 0)}</span>
            </Link>
          ))}
        </nav>
        {accounts.length ? (
          <div className="flex flex-wrap gap-1.5 lg:ml-auto">
            {accounts.map((a) => (
              <Link
                key={a.repliedWith}
                href={link(tab, account === a.repliedWith ? "" : a.repliedWith!)}
                className={cn("rounded-full px-3 py-1.5 text-[13px]", account === a.repliedWith ? "bg-accent-soft font-medium text-accent" : "text-muted hover:text-ink")}
              >
                {a.repliedWith} ({a._count._all})
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        {threads.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-medium">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted">Use Save for later, Mark replied or Dismiss on the Priority page, or set a status on a thread&apos;s page.</p>
            <Link href="/priority" className={buttonClass("primary", "mt-4")}>Go to Priority threads</Link>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {threads.map((t) => {
              const isDue = t.followUpAt && t.followUpAt <= due && t.status !== "dismissed";
              const shownAccount = t.repliedWith ?? t.analysis?.account?.name ?? null;
              return (
                <li key={t.id} className="relative flex flex-col gap-2 px-5 py-4 hover:bg-raised sm:flex-row sm:items-start sm:px-6">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={t.status} />
                      {t.analysis?.model ? <PriorityBadge priority={t.analysis.priority} /> : null}
                    </div>
                    <Link href={`/threads/${t.id}`} className="mt-1.5 line-clamp-2 block text-[15px] font-medium after:absolute after:inset-0 hover:text-accent">
                      {t.title}
                    </Link>
                    {t.notes ? (
                      <p className="mt-1 flex gap-1.5 text-[13px] text-muted"><StickyNote className="mt-0.5 size-3.5 shrink-0 text-faint" /><span className="line-clamp-2">{t.notes}</span></p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 sm:w-72 sm:justify-end">
                    {shownAccount ? (
                      <span className="flex items-center gap-2 text-[13px]">
                        <Avatar name={shownAccount} size={22} />
                        <span className={t.repliedWith ? "font-medium" : "text-muted"}>{shownAccount}{t.repliedWith ? "" : " (suggested)"}</span>
                      </span>
                    ) : null}
                    {t.followUpAt ? (
                      <span className={cn("flex items-center gap-1 text-[13px]", isDue ? "font-semibold text-danger" : "text-muted")}>
                        <CalendarClock className="size-3.5" /> {formatDate(t.followUpAt, false)}
                      </span>
                    ) : null}
                    {t.replyUrl ? (
                      <a href={t.replyUrl} target="_blank" rel="noopener noreferrer" className="relative z-10 flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                        Your reply <ExternalLink className="size-3.5" />
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
