import type { Metadata } from "next";
import Link from "next/link";
import { Clock, ExternalLink, FolderTree, MessageSquare, PenLine, Quote, Bookmark, Check, X, Undo2, Flame } from "lucide-react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { Card, PageHeader } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { SubmitButton } from "@/components/action-form";
import { sortPendingThreads } from "@/modules/matching/match";
import { topicGroups } from "@/modules/matching/queries";
import { aiConfigured, aiUsageToday } from "@/modules/ai/client";
import { countWaiting } from "@/modules/ai/rank";
import { quickStatus } from "@/modules/workflow/actions";
import { cn, formatDate, formatNumber, timeAgo } from "@/lib/utils";
import { RankRunner } from "./rank-runner";
import { PriorityFilters } from "./priority-filters";

export const metadata: Metadata = { title: "Priority threads" };
export const maxDuration = 60;

const RANGES: Record<string, { label: string; days: number }> = {
  "1": { label: "Last 24 hours", days: 1 },
  "7": { label: "Last 7 days", days: 7 },
  "30": { label: "Last 30 days", days: 30 },
};

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000);
}

const cardSelect = {
  id: true, title: true, url: true, author: true, bhwReplyCount: true, lastActivityAt: true, status: true, repliedWith: true, forumSection: true,
  topic: { select: { name: true } },
  analysis: {
    select: {
      priority: true, intent: true, isPotentialClient: true, isConfirmedClient: true, reason: true, budget: true, timeline: true,
      evidence: true, confidence: true, nextAction: true,
      account: { select: { name: true } },
      service: { select: { name: true } },
    },
  },
} satisfies Prisma.ThreadSelect;
type CardThread = Prisma.ThreadGetPayload<{ select: typeof cardSelect }>;

export default async function PriorityPage({ searchParams }: PageProps<"/priority">) {
  await sortPendingThreads();
  const sp = await searchParams;
  const account = one(sp.account);
  const category = one(sp.category);
  const range = one(sp.range) in RANGES ? one(sp.range) : "";
  const show = one(sp.show) === "all" ? "all" : "open";

  const where: Prisma.ThreadWhereInput = {
    ...(show === "open" ? { status: { notIn: ["replied", "dismissed"] } } : {}),
    ...(category ? { topic: { category } } : {}),
    ...(range ? { lastActivityAt: { gte: daysAgo(RANGES[range].days) } } : {}),
  };
  const analysisWhere = (priority: string): Prisma.ThreadWhereInput => ({
    ...where,
    analysis: { priority, ...(account === "none" ? { accountId: null } : account ? { accountId: account } : {}) },
  });
  const order: Prisma.ThreadOrderByWithRelationInput[] = [{ lastActivityAt: { sort: "desc", nulls: "last" } }];

  const [high, medium, low, waiting, usage, accounts, groups] = await Promise.all([
    db.thread.findMany({ where: analysisWhere("high"), orderBy: order, select: cardSelect, take: 100 }),
    db.thread.findMany({ where: analysisWhere("medium"), orderBy: order, select: cardSelect, take: 100 }),
    db.thread.findMany({ where: analysisWhere("low"), orderBy: order, select: cardSelect, take: 100 }),
    countWaiting(),
    aiUsageToday(),
    db.account.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    topicGroups(),
  ]);

  const filtered = Boolean(account || category || range || show === "all");

  return (
    <div className="mx-auto max-w-[1080px] space-y-6">
      <PageHeader
        title="Priority threads"
        description="Where you should reply. The AI reads the threads that fit your services or ask to hire someone, marks them High, Medium or Low, and picks the account. It never posts anything."
      />

      <RankRunner waiting={waiting} left={usage.left} limit={usage.limit} configured={aiConfigured()} />

      <PriorityFilters
        account={account}
        category={category}
        range={range}
        show={show}
        filtered={filtered}
        accounts={accounts.map((a) => ({ value: a.id, label: a.name }))}
        categories={groups.map((g) => g.category)}
        ranges={Object.entries(RANGES).map(([value, r]) => ({ value, label: r.label }))}
      />

      <Section title="High priority" hint="They want to hire or buy something you sell" items={high} tone="danger" />
      <Section title="Medium priority" hint="On your topics, where a helpful reply shows you know your stuff" items={medium} tone="warn" />

      <Card className="overflow-hidden">
        <details>
          <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
            <span className="text-[16px] font-semibold">Low priority</span>
            <Badge>{formatNumber(low.length)}</Badge>
            <span className="text-[13px] text-muted">Loosely related or mostly sellers. Open to look through.</span>
          </summary>
          {low.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {low.map((t) => (
                <li key={t.id} className="relative flex items-start gap-3 px-5 py-3 hover:bg-raised sm:px-6">
                  <div className="min-w-0 flex-1">
                    <Link href={`/threads/${t.id}`} className="line-clamp-1 text-[14px] font-medium after:absolute after:inset-0 hover:text-accent">
                      {t.title}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">{t.analysis?.reason}</p>
                  </div>
                  {t.status !== "new" ? <StatusBadge status={t.status} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-line px-6 py-4 text-[13px] text-muted">None.</p>
          )}
        </details>
      </Card>
    </div>
  );
}

function Section({ title, hint, items, tone }: { title: string; hint: string; items: CardThread[]; tone: "danger" | "warn" }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3">
        <h2 className="flex items-center gap-2 text-[19px] font-bold tracking-[-0.01em]">
          <Flame className={cn("size-5", tone === "danger" ? "text-danger" : "text-warn")} />
          {title}
        </h2>
        <span className="text-[13px] text-muted">
          {formatNumber(items.length)} {items.length === 1 ? "thread" : "threads"}. {hint}.
        </span>
      </div>
      {items.length === 0 ? (
        <Card className="px-6 py-8 text-center text-[14px] text-muted">
          Nothing here yet. Rank waiting threads above, or change the filters.
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((t) => <PriorityCard key={t.id} t={t} />)}
        </div>
      )}
    </section>
  );
}

function PriorityCard({ t }: { t: CardThread }) {
  const a = t.analysis!;
  const evidence = (Array.isArray(a.evidence) ? a.evidence : []) as { quote?: string }[];
  const quote = evidence.find((e) => e.quote)?.quote;
  const done = t.status === "replied" || t.status === "dismissed";
  return (
    <Card className={cn("px-5 py-4 sm:px-6", done && "opacity-70")}>
      <div className="flex flex-col gap-4 md:flex-row">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <PriorityBadge priority={a.priority} />
            {a.isConfirmedClient ? <Badge tone="fresh">Confirmed client</Badge> : a.isPotentialClient ? <Badge tone="accent">Potential client</Badge> : null}
            {t.status !== "new" ? <StatusBadge status={t.status} /> : null}
          </div>
          <Link href={`/threads/${t.id}`} className="mt-2 block text-[16.5px] leading-snug font-semibold hover:text-accent">
            {t.title}
          </Link>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
            <span className="font-medium text-ink/80">{t.author}</span>
            {t.topic ? (
              <span className="flex items-center gap-1"><FolderTree className="size-3.5 text-faint" />{t.topic.name}</span>
            ) : (
              <span>{t.forumSection}</span>
            )}
            <span className="flex items-center gap-1"><MessageSquare className="size-3.5 text-faint" />{formatNumber(t.bhwReplyCount)}</span>
            <span className="flex items-center gap-1" title={formatDate(t.lastActivityAt)}><Clock className="size-3.5 text-faint" />{timeAgo(t.lastActivityAt)}</span>
          </p>
          <p className="mt-3 max-w-[72ch] text-[14px] leading-relaxed">{a.reason}</p>
          {a.budget || a.timeline ? (
            <div className="mt-2.5 flex flex-wrap gap-2 text-[13px]">
              {a.budget ? <span className="rounded-md bg-fresh-soft px-2 py-0.5 font-medium text-fresh">Budget: {a.budget}</span> : null}
              {a.timeline ? <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">Timeline: {a.timeline}</span> : null}
            </div>
          ) : null}
          {quote ? (
            <p className="mt-2.5 flex max-w-[72ch] gap-2 text-[13px] text-muted italic">
              <Quote className="mt-0.5 size-3.5 shrink-0 text-faint" /> {quote}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col gap-3 md:w-56">
          {a.account ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-raised px-3 py-2.5">
              <Avatar name={a.account.name} size={32} />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">{a.account.name}</p>
                <p className="truncate text-xs text-muted" title={a.service?.name}>{a.service?.name}</p>
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-raised px-3 py-2.5 text-[13px] text-muted">No account fits</p>
          )}
          {a.nextAction ? <p className="text-[13px] text-muted"><span className="font-medium text-ink">Next:</span> {a.nextAction}</p> : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Link href={`/threads/${t.id}#reply`} className={buttonClass("primary", undefined, "sm")}>
          <PenLine className="size-3.5" /> Read and reply
        </Link>
        <a href={t.url} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", undefined, "sm")}>
          Open on BHW <ExternalLink className="size-3.5" />
        </a>
        <div className="ml-auto flex flex-wrap gap-1">
          {done || t.status === "saved" ? (
            <StatusButton threadId={t.id} status="new" label="Undo" icon={<Undo2 className="size-3.5" />} />
          ) : (
            <>
              <StatusButton threadId={t.id} status="saved" label="Save for later" icon={<Bookmark className="size-3.5" />} />
              <StatusButton threadId={t.id} status="replied" repliedWith={a.account?.name} label="Mark replied" icon={<Check className="size-3.5" />} />
              <StatusButton threadId={t.id} status="dismissed" label="Dismiss" icon={<X className="size-3.5" />} />
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

function StatusButton({ threadId, status, label, icon, repliedWith }: { threadId: string; status: string; label: string; icon: React.ReactNode; repliedWith?: string }) {
  return (
    <form action={quickStatus}>
      <input type="hidden" name="threadId" value={threadId} />
      <input type="hidden" name="status" value={status} />
      {repliedWith ? <input type="hidden" name="repliedWith" value={repliedWith} /> : null}
      <SubmitButton variant="ghost" pendingText="Saving…">
        {icon} {label}
      </SubmitButton>
    </form>
  );
}
