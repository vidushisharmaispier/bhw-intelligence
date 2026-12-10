import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, MessageSquare, Clock, Inbox, Sparkles, Upload, FolderTree, X } from "lucide-react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { Panel, StatCard } from "@/components/ui/card";
import { BubblePattern } from "@/components/brand";
import { Badge, PriorityBadge, StatusBadge, STATUS, PRIORITY } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { cn, formatDate, formatNumber, timeAgo } from "@/lib/utils";
import { sortPendingThreads } from "@/modules/matching/match";
import { fitsForThreads, topicGroups } from "@/modules/matching/queries";
import { waitingWhere } from "@/modules/ai/rank";
import { FilterBar } from "./filter-bar";

export const metadata: Metadata = { title: "All threads" };
export const maxDuration = 60;

const PAGE_SIZE = 40;
const SORTS = {
  activity: { label: "Latest activity", orderBy: [{ lastActivityAt: { sort: "desc", nulls: "last" } }] },
  replies: { label: "Most replies", orderBy: [{ bhwReplyCount: "desc" }] },
  new: { label: "Newest in app", orderBy: [{ firstSeenAt: "desc" }] },
} satisfies Record<string, { label: string; orderBy: Prisma.ThreadOrderByWithRelationInput[] }>;

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
}

export default async function ThreadsPage({ searchParams }: PageProps<"/threads">) {
  await sortPendingThreads();
  const sp = await searchParams;
  const q = one(sp.q);
  const topic = one(sp.topic); // a topic id, "c:<category>", or "none"
  const account = one(sp.account); // an account id, or "none"
  const service = one(sp.service); // a service id (from the Account strategy page)
  const section = one(sp.section);
  const priority = one(sp.priority); // high | medium | low | none | waiting
  const status = one(sp.status);
  const fresh = one(sp.fresh) === "1";
  const sort = (one(sp.sort) in SORTS ? one(sp.sort) : "activity") as keyof typeof SORTS;
  const page = Math.max(1, Number.parseInt(one(sp.page) || "1", 10) || 1);

  const latest = await db.upload.findFirst({
    where: { status: "done" },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, exportedAt: true, threadsNew: true, postsNew: true },
  });

  const [allThreads, allPosts, hiring, missingText, threadsWithNew] = await Promise.all([
    db.thread.count(),
    db.post.count(),
    db.thread.count({ where: { forumSection: { in: ["Hire a Freelancer", "Want To Buy"] } } }),
    db.thread.count({ where: { textDownloaded: false } }),
    latest ? db.threadDaily.count({ where: { uploadId: latest.id, newPosts: { gt: 0 } } }) : Promise.resolve(0),
  ]);

  const activeService = { isActive: true, account: { isActive: true } } satisfies Prisma.ServiceWhereInput;
  const where: Prisma.ThreadWhereInput = {
    ...(topic === "none"
      ? { topicId: null }
      : topic.startsWith("c:")
        ? { topic: { category: topic.slice(2) } }
        : topic
          ? { topicId: topic }
          : {}),
    ...(account === "none"
      ? { matches: { none: { service: activeService } } }
      : account
        ? { matches: { some: { service: { ...activeService, accountId: account } } } }
        : {}),
    ...(service ? { matches: { some: { serviceId: service } } } : {}),
    ...(section ? { forumSection: section } : {}),
    ...(priority === "waiting" ? waitingWhere : priority ? { analysis: { priority, model: { not: null } } } : {}),
    ...(status ? { status } : {}),
    ...(fresh && latest ? { daily: { some: { uploadId: latest.id, newPosts: { gt: 0 } } } } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { author: { contains: q, mode: "insensitive" } },
            { posts: { some: { content: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };

  const [total, threads, groups, topicCounts, unsortedCount, accounts, accountCounts, sections, serviceInfo] = await Promise.all([
    db.thread.count({ where }),
    db.thread.findMany({
      where,
      orderBy: SORTS[sort].orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, title: true, url: true, author: true, forumCategory: true, forumSection: true, firstSeenAt: true,
        lastActivityAt: true, bhwReplyCount: true, status: true, textDownloaded: true,
        topic: { select: { name: true, category: true } },
        analysis: { select: { priority: true, model: true } },
      },
    }),
    topicGroups(),
    db.thread.groupBy({ by: ["topicId"], where: { topicId: { not: null } }, _count: { _all: true } }),
    db.thread.count({ where: { topicId: null } }),
    db.account.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.$queryRaw<{ accountId: string; n: number }[]>`
      SELECT s."accountId", count(DISTINCT m."threadId")::int AS n
      FROM "ServiceMatch" m JOIN "Service" s ON s.id = m."serviceId"
      WHERE s."isActive" GROUP BY 1`,
    db.thread.groupBy({ by: ["forumSection"], _count: { _all: true }, orderBy: { forumSection: "asc" } }),
    service ? db.service.findUnique({ where: { id: service }, select: { name: true, account: { select: { name: true } } } }) : null,
  ]);
  const fits = await fitsForThreads(threads.map((t) => t.id));
  const topicCount = new Map(topicCounts.map((c) => [c.topicId!, c._count._all]));
  const accountCount = new Map(accountCounts.map((c) => [c.accountId, c.n]));

  // How many replies the last upload added to each thread on this page.
  const newReplies = new Map<string, number>();
  if (latest && threads.length) {
    const daily = await db.threadDaily.findMany({
      where: { uploadId: latest.id, threadId: { in: threads.map((t) => t.id) } },
      select: { threadId: true, newPosts: true },
    });
    for (const d of daily) newReplies.set(d.threadId, d.newPosts);
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(q || topic || account || service || section || priority || status || fresh || sort !== "activity");
  const pageLink = (p: number, drop?: string) => {
    const params = new URLSearchParams();
    const all = { q, topic, account, service, section, priority, status, fresh: fresh ? "1" : "", sort: sort === "activity" ? "" : sort };
    for (const [k, v] of Object.entries(all)) if (v && k !== drop) params.set(k, v);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/threads?${s}` : "/threads";
  };

  return (
    <div className="mx-auto max-w-[1180px] space-y-6">
      {/* What the last upload brought */}
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(120deg,#064e3b_0%,#0f766e_48%,#0e7490_100%)] px-6 py-8 text-white shadow-[0_20px_50px_-24px_rgb(6_78_59/0.8)] sm:px-10 sm:py-10">
        <BubblePattern className="pointer-events-none absolute -top-6 right-0 hidden w-[420px] text-white/10 lg:block" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          {latest ? (
            <div>
              <p className="text-[15px] text-emerald-50/85">Last upload: {formatDate(latest.exportedAt ?? latest.createdAt)}</p>
              <p className="mt-3 text-[44px] leading-none font-bold tracking-[-0.03em] sm:text-[56px]">
                {formatNumber(latest.postsNew)} <span className="text-emerald-200/80">new {latest.postsNew === 1 ? "reply" : "replies"}</span>
              </p>
              <p className="mt-3 text-[17px] text-emerald-50/90">
                in {formatNumber(threadsWithNew)} {threadsWithNew === 1 ? "thread" : "threads"}
                {latest.threadsNew ? `, including ${formatNumber(latest.threadsNew)} new ${latest.threadsNew === 1 ? "thread" : "threads"}` : ""}
              </p>
            </div>
          ) : (
            <div>
              <p className="text-[15px] text-emerald-50/85">Nothing uploaded yet</p>
              <p className="mt-3 text-[40px] leading-none font-bold tracking-[-0.03em]">Start with today&apos;s file</p>
              <p className="mt-3 text-[17px] text-emerald-50/90">Upload the BHW export and every thread and reply appears here.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2.5">
            {latest ? (
              <Link href="/threads?fresh=1" className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-[15px] font-semibold text-emerald-900 shadow-sm hover:bg-emerald-50">
                <Sparkles className="size-4" /> See what&apos;s new
              </Link>
            ) : null}
            <Link href="/upload" className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 text-[15px] font-medium text-white hover:bg-white/20">
              <Upload className="size-4" /> Upload today&apos;s file
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard color="emerald" label="Threads saved" value={formatNumber(allThreads)} hint={`${formatNumber(allPosts)} posts stored`} />
        <StatCard color="amber" label="New replies" value={formatNumber(latest?.postsNew ?? 0)} hint="From the last upload" />
        <StatCard color="rose" label="Hiring requests" value={formatNumber(hiring)} hint="In Hire a Freelancer and Want To Buy" />
        <StatCard color="sky" label="Text still missing" value={formatNumber(missingText)} hint="Fills in from a later upload" />
      </div>

      <Panel
        icon={Inbox}
        color="teal"
        title="Threads"
        description={`${formatNumber(total)} ${total === 1 ? "thread" : "threads"}${hasFilters ? " match your filters" : ", newest activity first"}`}
        bodyClassName="px-0 pb-0 sm:px-0"
      >
        <div className="px-5 pb-4 sm:px-6">
          {serviceInfo ? (
            <div className="mb-3 flex items-center gap-2 text-[13px]">
              <span className="text-muted">Threads that fit</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pr-1.5 pl-3 font-medium text-accent">
                {serviceInfo.account.name}: {serviceInfo.name}
                <Link href={pageLink(1, "service")} aria-label="Remove this filter" className="rounded-full p-0.5 hover:bg-accent/15">
                  <X className="size-3.5" />
                </Link>
              </span>
            </div>
          ) : null}
          <FilterBar
            q={q} topic={topic} account={account} service={service} section={section} priority={priority} status={status} sort={sort} fresh={fresh} hasFilters={hasFilters}
            topicGroups={groups.map((g) => ({
              category: g.category,
              total: g.topics.reduce((n, t) => n + (topicCount.get(t.id) ?? 0), 0),
              topics: g.topics.map((t) => ({ value: t.id, label: `${t.name} (${topicCount.get(t.id) ?? 0})` })),
            }))}
            unsorted={unsortedCount}
            accounts={accounts.map((a) => ({ value: a.id, label: `${a.name} (${accountCount.get(a.id) ?? 0})` }))}
            sections={sections.map((s) => ({ value: s.forumSection, label: `${s.forumSection} (${s._count._all})` }))}
            statuses={Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))}
            priorities={[...Object.entries(PRIORITY).map(([value, p]) => ({ value, label: p.label })), { value: "waiting", label: "Waiting to be ranked" }]}
            sorts={Object.entries(SORTS).map(([value, s]) => ({ value, label: s.label }))}
          />
        </div>
        <div className="overflow-hidden rounded-b-2xl border-t border-line">
        {threads.length === 0 ? (
          <div className="px-6 py-16 text-center">
            {total === 0 && !hasFilters ? (
              <>
                <p className="font-medium">No threads yet</p>
                <p className="mt-1 text-sm text-muted">Upload today&apos;s BHW file and its threads will appear here.</p>
                <Link href="/upload" className={buttonClass("primary", "mt-4")}>Upload JSON</Link>
              </>
            ) : (
              <>
                <p className="font-medium">No threads match these filters</p>
                <Link href="/threads" className={buttonClass("secondary", "mt-4")}>Clear filters</Link>
              </>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {threads.map((t) => {
              const added = newReplies.get(t.id) ?? 0;
              const isNewThread = latest ? t.firstSeenAt >= latest.createdAt : false;
              return (
                <li key={t.id} className="group relative flex gap-3.5 px-4 py-3.5 hover:bg-raised sm:px-5">
                  <Avatar name={t.author} size={34} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <Link
                        href={`/threads/${t.id}`}
                        className="line-clamp-2 text-[15px] leading-snug font-medium after:absolute after:inset-0 hover:text-accent"
                      >
                        {t.title}
                      </Link>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                      <span className="font-medium text-ink/80">{t.author}</span>
                      {t.topic ? (
                        <span className="flex items-center gap-1" title={`${t.topic.category} topic (BHW sub-forum: ${t.forumSection})`}>
                          <FolderTree className="size-3.5 text-faint" />
                          {t.topic.name}
                        </span>
                      ) : (
                        <span title={t.forumCategory}>{t.forumSection}</span>
                      )}
                      <span className="flex items-center gap-1" title={formatDate(t.lastActivityAt)}>
                        <Clock className="size-3.5 text-faint" />
                        {timeAgo(t.lastActivityAt)}
                      </span>
                      {(() => {
                        const f = fits.get(t.id) ?? [];
                        if (!f.length) return null;
                        return (
                          <Badge tone="accent" title={f.map((x) => `${x.accountName}: ${x.serviceName}`).join("\n")}>
                            {f[0].accountName}
                            {f.length > 1 ? ` +${f.length - 1}` : ""}
                          </Badge>
                        );
                      })()}
                      {t.analysis?.model && t.analysis.priority !== "none" ? <PriorityBadge priority={t.analysis.priority} /> : null}
                      {!t.textDownloaded ? <Badge tone="warn">Text not downloaded yet</Badge> : null}
                      {t.status !== "new" ? <StatusBadge status={t.status} /> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="flex items-center gap-1.5 text-sm tabular-nums text-muted" title="Replies on BHW">
                      <MessageSquare className="size-3.5 text-faint" />
                      {formatNumber(t.bhwReplyCount)}
                    </span>
                    {isNewThread ? (
                      <Badge tone="fresh">New thread</Badge>
                    ) : added > 0 ? (
                      <Badge tone="fresh">+{formatNumber(added)} new</Badge>
                    ) : null}
                  </div>
                  <a
                    href={t.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open on BHW"
                    className="relative z-10 hidden self-center rounded-md p-1.5 text-faint opacity-0 group-hover:opacity-100 hover:bg-surface hover:text-accent focus:opacity-100 sm:block"
                  >
                    <ExternalLink className="size-4" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        {pages > 1 ? (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px] text-muted">
            <span>
              {formatNumber((page - 1) * PAGE_SIZE + 1)}–{formatNumber(Math.min(page * PAGE_SIZE, total))} of {formatNumber(total)}
            </span>
            <div className="flex gap-2">
              <Link href={pageLink(page - 1)} aria-disabled={page <= 1} className={cn(buttonClass("secondary", undefined, "sm"), page <= 1 && "pointer-events-none opacity-40")}>Previous</Link>
              <Link href={pageLink(page + 1)} aria-disabled={page >= pages} className={cn(buttonClass("secondary", undefined, "sm"), page >= pages && "pointer-events-none opacity-40")}>Next</Link>
            </div>
          </div>
        ) : null}
        </div>
      </Panel>
    </div>
  );
}
