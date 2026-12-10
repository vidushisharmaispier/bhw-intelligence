import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, AlertTriangle, ChevronLeft, Info, CalendarDays, Users, Flame, PenLine, ClipboardCheck, History, Quote, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { Panel } from "@/components/ui/card";
import { BubblePattern } from "@/components/brand";
import { StatusBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Badge, PriorityBadge, STATUS } from "@/components/ui/badge";
import { Input, Select, fieldClass } from "@/components/ui/input";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { aiConfigured } from "@/modules/ai/client";
import { rankOneAction, saveWorkflow } from "@/modules/workflow/actions";
import { ReplyDrafter } from "./reply-drafter";
import { sortPendingThreads } from "@/modules/matching/match";
import { fitsForThreads } from "@/modules/matching/queries";
import { cn, formatDate, formatNumber, timeAgo } from "@/lib/utils";
import { PostsView, type PostItem } from "./posts-view";

export async function generateMetadata({ params }: PageProps<"/threads/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = await db.thread.findUnique({ where: { id }, select: { title: true } });
  return { title: t?.title ?? "Thread" };
}

function describeActivity(action: string, detail: unknown) {
  const d = (detail ?? {}) as Record<string, unknown>;
  if (action === "thread_ranked") return `Ranked by AI: ${String(d.priority ?? "")}`;
  if (action === "progress_saved") {
    const parts: string[] = [];
    const st = d.status as { to?: string } | undefined;
    if (st?.to) parts.push(`status set to ${STATUS[st.to]?.label ?? st.to}`);
    if ("repliedWith" in d) parts.push(d.repliedWith ? `replied with ${String(d.repliedWith)}` : "reply account cleared");
    if ("replyUrl" in d) parts.push("reply link saved");
    if (d.notes) parts.push("notes changed");
    if ("followUpAt" in d) parts.push(d.followUpAt ? `follow-up set for ${String(d.followUpAt)}` : "follow-up cleared");
    if ("confirmedClient" in d) parts.push(d.confirmedClient ? "marked as a client" : "client mark removed");
    const text = parts.join(", ");
    return text ? text[0].toUpperCase() + text.slice(1) : "Progress saved";
  }
  return action.replace(/_/g, " ");
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="text-right text-[13px] font-medium">{children}</dd>
    </div>
  );
}

export default async function ThreadPage({ params }: PageProps<"/threads/[id]">) {
  const { id } = await params;
  await sortPendingThreads();
  const thread = await db.thread.findUnique({
    where: { id },
    include: {
      topic: { select: { id: true, name: true, category: true } },
      analysis: { include: { account: { select: { id: true, name: true } }, service: { select: { name: true } } } },
      suggestedReplies: { orderBy: { createdAt: "desc" }, take: 1, select: { content: true, accountId: true } },
      activity: { where: { action: { not: "ai_call" } }, orderBy: { createdAt: "desc" }, take: 12 },
      posts: { orderBy: [{ postedAt: "asc" }, { bhwId: "asc" }] },
      daily: { orderBy: { createdAt: "desc" }, include: { upload: { select: { createdAt: true, exportedAt: true } } } },
    },
  });
  if (!thread) notFound();

  const posts: PostItem[] = thread.posts.map((p) => ({
    id: p.id,
    author: p.author,
    content: p.content,
    postedAt: p.postedAt?.toISOString() ?? null,
    isOpeningPost: p.isOpeningPost,
    mentions: p.mentions,
  }));
  const fits = (await fitsForThreads([thread.id])).get(thread.id) ?? [];
  const accounts = await db.account.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
  // Only show a ranking the AI made (a "they became a client" mark alone isn't a ranking).
  const analysis = thread.analysis?.model ? thread.analysis : null;
  const latestDraft = thread.suggestedReplies[0] ?? null;
  const replyAccountId = latestDraft?.accountId ?? analysis?.account?.id ?? fits[0]?.accountId ?? accounts[0]?.id ?? null;
  const evidence = (Array.isArray(analysis?.evidence) ? analysis.evidence : []) as { quote?: string }[];
  const accountNames = accounts.map((a) => a.name);
  if (thread.repliedWith && !accountNames.includes(thread.repliedWith)) accountNames.push(thread.repliedWith);
  const repliesHeld = posts.filter((p) => !p.isOpeningPost).length;
  const missing = thread.bhwReplyCount - repliesHeld;

  return (
    <div className="mx-auto max-w-[1180px]">
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(120deg,#064e3b_0%,#0f766e_48%,#0e7490_100%)] px-6 py-7 text-white sm:px-8">
        <BubblePattern className="pointer-events-none absolute -top-4 right-4 hidden w-72 text-white/10 md:block" />
        <div className="relative">
          <Link href="/threads" className="inline-flex items-center gap-1 text-[13px] text-emerald-50/80 hover:text-white">
            <ChevronLeft className="size-4" /> Threads
          </Link>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-[13.5px] text-emerald-50/80">{thread.forumCategory} / {thread.forumSection}</p>
              <h1 className="mt-1.5 max-w-[60ch] text-[26px] leading-tight font-bold tracking-[-0.02em]">{thread.title}</h1>
            </div>
            <a
              href={thread.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-white px-5 text-[15px] font-semibold text-emerald-900 hover:bg-emerald-50 sm:self-auto"
            >
              Open on BHW <ExternalLink className="size-4" />
            </a>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="min-w-0 space-y-4">
          <Panel
            icon={Flame}
            color="rose"
            title="AI ranking"
            description={analysis ? `Ranked ${timeAgo(analysis.analyzedAt)}${thread.needsAnalysis ? ", and the thread has changed since" : ""}` : "Not ranked yet"}
            actions={
              <ActionForm action={rankOneAction}>
                <input type="hidden" name="threadId" value={thread.id} />
                <SubmitButton variant="secondary" pendingText="Ranking…">
                  <Sparkles className="size-3.5" /> {analysis ? "Rank again" : "Rank with AI"}
                </SubmitButton>
              </ActionForm>
            }
          >
            {analysis ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <PriorityBadge priority={analysis.priority} />
                  {analysis.isConfirmedClient ? <Badge tone="fresh">Confirmed client</Badge> : analysis.isPotentialClient ? <Badge tone="accent">Potential client</Badge> : null}
                  {analysis.account ? <Badge tone="accent">Reply as {analysis.account.name}{analysis.service ? `: ${analysis.service.name}` : ""}</Badge> : <Badge>No account fits</Badge>}
                  {analysis.confidence !== null ? <span className="text-xs text-faint">{Math.round(analysis.confidence * 100)}% sure</span> : null}
                </div>
                {analysis.reason ? <p className="text-[14px] leading-relaxed">{analysis.reason}</p> : null}
                {analysis.budget || analysis.timeline ? (
                  <div className="flex flex-wrap gap-2 text-[13px]">
                    {analysis.budget ? <span className="rounded-md bg-fresh-soft px-2 py-0.5 font-medium text-fresh">Budget: {analysis.budget}</span> : null}
                    {analysis.timeline ? <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">Timeline: {analysis.timeline}</span> : null}
                  </div>
                ) : null}
                {evidence.length ? (
                  <ul className="space-y-1.5">
                    {evidence.map((e) => (
                      <li key={e.quote} className="flex gap-2 text-[13px] text-muted italic"><Quote className="mt-0.5 size-3.5 shrink-0 text-faint" />{e.quote}</li>
                    ))}
                  </ul>
                ) : null}
                {analysis.nextAction ? <p className="text-[13px] text-muted"><span className="font-medium text-ink not-italic">Next:</span> {analysis.nextAction}</p> : null}
              </div>
            ) : (
              <p className="text-[13.5px] text-muted">
                The AI reads threads that fit your services or ask to hire someone. Use Rank with AI to rank this one now.
              </p>
            )}
          </Panel>

          <div id="reply" className="scroll-mt-6">
            <Panel icon={PenLine} color="emerald" title="Suggested reply" description="Written for you to check, edit and post on BHW yourself">
              <ReplyDrafter
                threadId={thread.id}
                accounts={accounts}
                defaultAccountId={replyAccountId}
                latest={latestDraft?.content ?? null}
                configured={aiConfigured()}
              />
            </Panel>
          </div>

          {!thread.textDownloaded ? (
            <div className="mb-4 flex gap-3 rounded-xl bg-warn-soft px-4 py-3 text-[13px] text-warn">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>The export didn&apos;t include this thread&apos;s text yet. It will appear after a later upload that has it; open it on BHW to read it now.</span>
            </div>
          ) : missing > 0 ? (
            <div className="mb-4 flex gap-3 rounded-xl bg-warn-soft px-4 py-3 text-[13px] text-warn">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                Showing {formatNumber(repliesHeld)} of {formatNumber(thread.bhwReplyCount)} replies.
                {thread.repliesTruncated ? " The export only includes up to 100 posts of long threads." : " Some replies weren't in the export."}
              </span>
            </div>
          ) : null}
          <PostsView posts={posts} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <Panel icon={Users} color="emerald" title="Who could reply" description="From the keywords in the title and first post">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-muted">Topic</span>
                {thread.topic ? (
                  <Link href={`/threads?topic=${thread.topic.id}`} className="text-right font-medium hover:text-accent">
                    {thread.topic.name}
                    <span className="block text-xs font-normal text-faint">{thread.topic.category}</span>
                  </Link>
                ) : (
                  <span className="text-faint">Not sorted</span>
                )}
              </div>
              {fits.length ? (
                <ul className="space-y-3">
                  {fits.map((f, i) => (
                    <li key={f.accountId} className="flex gap-3">
                      <Avatar name={f.accountName} size={32} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-[14px] font-semibold">
                          {f.accountName}
                          {i === 0 && fits.length > 1 ? <Badge tone="fresh">Best fit</Badge> : null}
                        </p>
                        <p className="text-[13px] text-muted">{f.serviceName}</p>
                        <p className="mt-0.5 text-xs text-faint">Found: {f.keywords.join(", ")}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted">
                  None of your accounts&apos; services fit this thread.{" "}
                  <Link href="/accounts" className="font-medium text-accent hover:underline">Edit services</Link>
                </p>
              )}
            </div>
          </Panel>

          <Panel icon={ClipboardCheck} color="amber" title="Your progress" description="Track what you did on BHW">
            <ActionForm action={saveWorkflow} className="space-y-3" keepValues>
              <input type="hidden" name="threadId" value={thread.id} />
              <label className="block space-y-1">
                <span className="text-[13px] font-medium">Status</span>
                <Select name="status" defaultValue={thread.status}>
                  {Object.entries(STATUS).map(([value, st]) => <option key={value} value={value}>{st.label}</option>)}
                </Select>
              </label>
              <label className="block space-y-1">
                <span className="text-[13px] font-medium">Replied with</span>
                <Select name="repliedWith" defaultValue={thread.repliedWith ?? ""}>
                  <option value="">Not replied yet</option>
                  {accountNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </label>
              <label className="block space-y-1">
                <span className="text-[13px] font-medium">Link to your reply</span>
                <Input name="replyUrl" type="url" defaultValue={thread.replyUrl ?? ""} placeholder="https://www.blackhatworld.com/…" />
              </label>
              <label className="block space-y-1">
                <span className="text-[13px] font-medium">Follow up on</span>
                <Input name="followUpAt" type="date" defaultValue={thread.followUpAt?.toISOString().slice(0, 10) ?? ""} />
              </label>
              <label className="block space-y-1">
                <span className="text-[13px] font-medium">Notes</span>
                <textarea name="notes" defaultValue={thread.notes ?? ""} rows={3} className={cn(fieldClass, "h-auto py-2")} />
              </label>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" name="confirmedClient" value="yes" defaultChecked={thread.analysis?.isConfirmedClient ?? false} className="size-4 accent-[var(--accent)]" />
                They became a client
              </label>
              <SubmitButton>Save progress</SubmitButton>
            </ActionForm>
          </Panel>

          <Panel icon={Info} color="sky" title="Thread details" bodyClassName="pt-2">
            <dl className="divide-y divide-line">
              <Detail label="Started by">
                <span className="inline-flex items-center gap-2">
                  <Avatar name={thread.author} size={20} />
                  {thread.author}
                </span>
              </Detail>
              <Detail label="Started">{formatDate(thread.startedAt, false)}</Detail>
              <Detail label="Last activity">{formatDate(thread.lastActivityAt)}</Detail>
              <Detail label="Replies on BHW">{formatNumber(thread.bhwReplyCount)}</Detail>
              <Detail label="Replies saved here">{formatNumber(repliesHeld)}</Detail>
              <Detail label="Status"><StatusBadge status={thread.status} /></Detail>
            </dl>
          </Panel>

          {thread.daily.length > 0 ? (
            <Panel icon={CalendarDays} color="amber" title="Daily history" description="What each uploaded file said about this thread">
              <ol className="space-y-2.5">
                {thread.daily.map((d) => (
                  <li key={d.id} className="flex items-baseline justify-between gap-3 text-[13.5px]">
                    <span className="text-muted">{formatDate(d.upload.exportedAt ?? d.upload.createdAt, false)}</span>
                    <span className="tabular-nums">
                      {formatNumber(d.bhwReplyCount)} replies
                      {d.newPosts > 0 ? <span className="ml-1.5 font-semibold text-fresh">+{formatNumber(d.newPosts)}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            </Panel>
          ) : null}

          {thread.activity.length > 0 ? (
            <Panel icon={History} color="teal" title="History" description="What happened to this thread here">
              <ol className="space-y-2.5">
                {thread.activity.map((a) => (
                  <li key={String(a.id)} className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span>{describeActivity(a.action, a.detail)}</span>
                    <span className="shrink-0 text-faint" title={formatDate(a.createdAt)}>{timeAgo(a.createdAt)}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
