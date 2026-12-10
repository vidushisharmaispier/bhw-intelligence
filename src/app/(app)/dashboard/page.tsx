import type { Metadata } from "next";
import { BarChart3, BellRing, CalendarDays, Flame, FolderTree, Handshake, Info, MessageCircle, MessageSquare, Sparkles, Users } from "lucide-react";
import { db } from "@/lib/db";
import { Panel, StatCard } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { BubblePattern } from "@/components/brand";
import { BarList, ColumnChart, SegmentedBar, type Datum } from "@/components/charts";
import { sortPendingThreads } from "@/modules/matching/match";
import { countWaiting } from "@/modules/ai/rank";
import { TZ, dayStart, dayString, daysBetween, longDay, shortDay } from "@/lib/dates";
import { formatNumber } from "@/lib/utils";
import { DashboardFilters } from "./dashboard-filters";

export const metadata: Metadata = { title: "Dashboard" };
export const maxDuration = 60;

const PRESETS: Record<string, { label: string; days: number }> = {
  "1": { label: "Today", days: 1 },
  "7": { label: "Last 7 days", days: 7 },
  "30": { label: "Last 30 days", days: 30 },
};

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
}

/** The period the page shows, as calendar days in the app's time zone. */
function period(range: string, fromParam: string, toParam: string) {
  const today = dayString(new Date());
  const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today;
  if (range === "custom" && valid(fromParam) && valid(toParam) && fromParam <= toParam) {
    const label = fromParam === toParam ? longDay(fromParam) : `${shortDay(fromParam)} to ${shortDay(toParam)}`;
    return { from: fromParam, to: toParam, title: label, inText: `from ${longDay(fromParam)} to ${longDay(toParam)}` };
  }
  const preset = PRESETS[range] ?? PRESETS["7"];
  const from = dayString(new Date(dayStart(today).getTime() - (preset.days - 1) * 86_400_000 + 3_600_000));
  return { from, to: today, title: preset.label, inText: preset.days === 1 ? "today" : `in the ${preset.label.toLowerCase()}` };
}

type Bucket = { bucket: string; n: number };

/** Short periods are shown hour by hour, longer ones day by day. */
function bucketsFor(days: string[]) {
  if (days.length > 2) return { hourly: false, keys: days.map((d) => ({ key: d, label: longDay(d), hint: shortDay(d) })) };
  const keys = days.flatMap((d) =>
    Array.from({ length: 24 }, (_, h) => {
      const hh = String(h).padStart(2, "0");
      const twelve = `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
      return { key: `${d} ${hh}`, label: `${longDay(d)}, ${hh}:00 to ${hh}:59`, hint: days.length > 1 && h === 0 ? shortDay(d) : twelve };
    }),
  );
  return { hourly: true, keys };
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  await sortPendingThreads();
  const sp = await searchParams;
  const rangeParam = one(sp.range) || "7";
  const p = period(rangeParam, one(sp.from), one(sp.to));
  const since = dayStart(p.from);
  const until = new Date(dayStart(p.to).getTime() + 86_400_000);
  const today = dayString(new Date());
  const { hourly, keys } = bucketsFor(daysBetween(p.from, p.to));
  const fmt = hourly ? "YYYY-MM-DD HH24" : "YYYY-MM-DD";
  const activeWhere = { lastActivityAt: { gte: since, lt: until } };
  const relevant = { model: { not: null }, priority: { in: ["high", "medium"] } };

  const [
    totalThreads, totalPosts, newThreads, newReplies, high, medium, potential, ready, saved, followUps, waiting,
    byCategory, byTopic, threadsPerBucket, repliesPerBucket, byPriority, repliedBy, clientsPerBucket,
  ] = await Promise.all([
    db.thread.count(),
    db.post.count(),
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Thread" WHERE "startedAt" >= ${since} AND "startedAt" < ${until}`,
    db.post.count({ where: { isOpeningPost: false, postedAt: { gte: since, lt: until } } }),
    db.thread.count({ where: { ...activeWhere, analysis: { priority: "high", model: { not: null } } } }),
    db.thread.count({ where: { ...activeWhere, analysis: { priority: "medium", model: { not: null } } } }),
    db.thread.count({ where: { ...activeWhere, analysis: { ...relevant, isPotentialClient: true } } }),
    db.thread.count({ where: { status: "ready" } }),
    db.thread.count({ where: { status: "saved" } }),
    // A follow-up date is saved as that calendar day, so it is due once today's date reaches it.
    db.thread.count({ where: { followUpAt: { lte: new Date(`${today}T00:00:00Z`) }, status: { not: "dismissed" } } }),
    countWaiting(),
    db.$queryRaw<{ category: string | null; n: number }[]>`
      SELECT tp.category, count(*)::int AS n FROM "Thread" t LEFT JOIN "Topic" tp ON tp.id = t."topicId"
      WHERE t."lastActivityAt" >= ${since} AND t."lastActivityAt" < ${until}
      GROUP BY 1 ORDER BY 2 DESC`,
    db.$queryRaw<{ id: string; name: string; n: number }[]>`
      SELECT tp.id, tp.name, count(*)::int AS n FROM "Thread" t JOIN "Topic" tp ON tp.id = t."topicId"
      WHERE t."lastActivityAt" >= ${since} AND t."lastActivityAt" < ${until}
      GROUP BY 1, 2 ORDER BY 3 DESC, 2 LIMIT 10`,
    db.$queryRaw<Bucket[]>`
      SELECT to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, ${fmt}) AS bucket, count(*)::int AS n
      FROM "Thread" WHERE "startedAt" >= ${since} AND "startedAt" < ${until} GROUP BY 1`,
    db.$queryRaw<Bucket[]>`
      SELECT to_char(("postedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, ${fmt}) AS bucket, count(*)::int AS n
      FROM "Post" WHERE NOT "isOpeningPost" AND "postedAt" >= ${since} AND "postedAt" < ${until} GROUP BY 1`,
    db.$queryRaw<{ priority: string; n: number }[]>`
      SELECT a.priority, count(*)::int AS n FROM "Analysis" a JOIN "Thread" t ON t.id = a."threadId"
      WHERE a.model IS NOT NULL AND t."lastActivityAt" >= ${since} AND t."lastActivityAt" < ${until} GROUP BY 1`,
    db.$queryRaw<{ account: string; n: number }[]>`
      SELECT t."repliedWith" AS account, count(DISTINCT t.id)::int AS n
      FROM "Thread" t JOIN "Activity" ac ON ac."threadId" = t.id
      WHERE t.status = 'replied' AND t."repliedWith" IS NOT NULL
        AND ac.action = 'progress_saved' AND ac.detail->'status'->>'to' = 'replied'
        AND ac."createdAt" >= ${since} AND ac."createdAt" < ${until}
      GROUP BY 1 ORDER BY 2 DESC`,
    db.$queryRaw<Bucket[]>`
      SELECT to_char((t."startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, ${fmt}) AS bucket, count(*)::int AS n
      FROM "Analysis" a JOIN "Thread" t ON t.id = a."threadId"
      WHERE a."isPotentialClient" AND a.model IS NOT NULL AND a.priority IN ('high', 'medium')
        AND t."startedAt" >= ${since} AND t."startedAt" < ${until}
      GROUP BY 1`,
  ]);

  const series = (rows: Bucket[]): Datum[] => {
    const by = new Map(rows.map((r) => [r.bucket, r.n]));
    return keys.map((k) => ({ label: k.label, hint: k.hint, value: by.get(k.key) ?? 0 }));
  };
  const count = (k: string) => byPriority.find((r) => r.priority === k)?.n ?? 0;
  const attention = ready + saved + followUps + waiting;
  const per = hourly ? "per hour" : "per day";
  const started = newThreads[0]?.n ?? 0;

  return (
    <div className="mx-auto max-w-[1180px] space-y-6">
      {/* What happened in the period */}
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(120deg,#064e3b_0%,#0f766e_48%,#0e7490_100%)] px-6 py-8 text-white shadow-[0_20px_50px_-24px_rgb(6_78_59/0.8)] sm:px-10 sm:py-10">
        <BubblePattern className="pointer-events-none absolute -top-6 right-0 hidden w-[420px] text-white/10 lg:block" />
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[15px] text-emerald-50/85">{p.title} on BHW</p>
            <div className="mt-3 flex flex-wrap gap-x-12 gap-y-4">
              <div>
                <p className="text-[52px] leading-none font-bold tracking-[-0.03em]">{formatNumber(started)}</p>
                <p className="mt-2 text-[15px] text-emerald-50/90">new {started === 1 ? "thread" : "threads"} started</p>
              </div>
              <div>
                <p className="text-[52px] leading-none font-bold tracking-[-0.03em] text-emerald-200">{formatNumber(newReplies)}</p>
                <p className="mt-2 text-[15px] text-emerald-50/90">new {newReplies === 1 ? "reply" : "replies"} posted</p>
              </div>
            </div>
            <p className="mt-5 text-[14px] text-emerald-50/75">
              {formatNumber(totalThreads)} threads and {formatNumber(totalPosts)} posts saved from all your uploads so far.
            </p>
          </div>
          <DashboardFilters
            range={rangeParam === "custom" ? "custom" : PRESETS[rangeParam] ? rangeParam : "7"}
            from={p.from}
            to={p.to}
            today={today}
            presets={Object.entries(PRESETS).map(([value, x]) => ({ value, label: x.label }))}
          />
        </div>
      </section>

      {/* Where to act */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard color="rose" icon={Flame} label="High priority" value={formatNumber(high)} hint="They want to buy something you sell" href="/priority" />
        <StatCard color="amber" icon={MessageCircle} label="Medium priority" value={formatNumber(medium)} hint="On your topics, worth a helpful reply" href="/priority" />
        <StatCard color="emerald" icon={Handshake} label="Potential clients" value={formatNumber(potential)} hint="High or Medium, and they want to hire or buy" href="/priority" />
        <StatCard
          color="sky"
          icon={BellRing}
          label="Need your attention"
          value={formatNumber(attention)}
          hint={attention ? `${ready} ready, ${saved} saved, ${followUps} follow-ups, ${waiting} to rank` : "You're all caught up"}
          href={waiting ? "/priority" : "/replies"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel icon={CalendarDays} color="emerald" title={`New threads ${per}`} description="When each thread was started on BHW">
          <ColumnChart data={series(threadsPerBucket)} unit="threads" tone="emerald" labelHeader={hourly ? "Hour" : "Day"} />
        </Panel>
        <Panel icon={MessageSquare} color="sky" title={`New replies ${per}`} description="Replies posted on BHW in the threads you've saved">
          <ColumnChart data={series(repliesPerBucket)} unit="replies" tone="sky" labelHeader={hourly ? "Hour" : "Day"} />
        </Panel>
      </div>

      <Panel icon={Flame} color="rose" title="Priority mix" description={`Threads the AI ranked, with activity ${p.inText}. Click a part to see its threads.`}>
        <SegmentedBar
          unit="threads"
          empty="No ranked threads in this period yet. Rank them on the Priority page."
          parts={[
            { label: "High", value: count("high"), href: "/threads?priority=high", note: "They want to buy something you sell", className: "bg-[#4c0519] text-white dark:bg-[#fb7185] dark:text-[#1c1917]" },
            { label: "Medium", value: count("medium"), href: "/threads?priority=medium", note: "On your topics, worth a helpful reply", className: "bg-[#881337] text-white dark:bg-[#f43f5e] dark:text-[#1c1917]" },
            { label: "Low", value: count("low"), href: "/threads?priority=low", note: "Loosely related, or mostly sellers", className: "bg-[#be123c] text-white dark:bg-[#c81640] dark:text-white" },
            { label: "Not relevant", value: count("none"), href: "/threads?priority=none", note: "Nothing to do with your services", className: "bg-[#e11d48] text-white dark:bg-[#9f1239] dark:text-white" },
          ]}
        />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel icon={FolderTree} color="teal" title="Threads by category" description={`Threads with activity ${p.inText}`}>
          <BarList
            tone="teal"
            labelHeader="Category"
            unit="threads"
            data={byCategory.map((r) => ({
              label: r.category ?? "Not sorted",
              value: r.n,
              href: `/threads?topic=${encodeURIComponent(r.category ? `c:${r.category}` : "none")}`,
            }))}
          />
        </Panel>
        <Panel icon={BarChart3} color="amber" title="Top 10 topics" description={`Threads with activity ${p.inText}`}>
          <BarList tone="amber" labelHeader="Topic" unit="threads" data={byTopic.map((r) => ({ label: r.name, value: r.n, href: `/threads?topic=${r.id}` }))} />
        </Panel>
        <Panel icon={Users} color="sky" title="Your replies by account" description={`Threads you marked replied ${p.inText}`}>
          <BarList
            tone="sky"
            labelHeader="Account"
            unit="threads"
            empty="No threads marked replied in this period. Use Mark replied on the Priority page."
            data={repliedBy.map((r) => ({ label: r.account, value: r.n, icon: <Avatar name={r.account} size={22} />, href: "/replies?tab=replied" }))}
          />
        </Panel>
        <Panel icon={Sparkles} color="emerald" title={`Potential clients ${per}`} description="High or Medium threads where the starter wants to hire or buy, by when they started">
          <ColumnChart data={series(clientsPerBucket)} unit="potential clients" tone="emerald" labelHeader={hourly ? "Hour" : "Day"} />
        </Panel>
      </div>

      <Panel icon={Info} color="sky" title="What these numbers mean">
        <dl className="grid gap-x-8 gap-y-4 text-[14px] sm:grid-cols-2">
          {[
            ["New threads started", "Threads whose first post was written on BHW in this period. Threads whose first post wasn't in the export yet have no start date, so they're left out until a later upload fills it in."],
            ["New replies posted", "Replies written on BHW in this period, inside the threads you've uploaded. First posts aren't counted here."],
            ["Threads and posts saved", "Everything stored from all your uploads so far. Posts means first posts plus replies."],
            ["High priority", "The AI found the starter wants to hire or buy something one of your accounts sells."],
            ["Medium priority", "A problem or discussion on your services where a helpful reply shows you know your stuff."],
            ["Potential clients", "High or Medium threads where the starter shows they want to hire or buy. Tick 'They became a client' on a thread when it's real."],
            ["Need your attention", "Threads marked Ready to reply, Saved for later, follow-ups that are due, and threads still waiting to be ranked."],
            ["Activity in this period", "The category, topic and priority charts count threads that had a new post in the period, old or new."],
          ].map(([term, text]) => (
            <div key={term}>
              <dt className="font-semibold">{term}</dt>
              <dd className="mt-0.5 text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[13px] text-faint">Days and hours are counted in {TZ === "Asia/Kolkata" ? "India time" : TZ}.</p>
      </Panel>
    </div>
  );
}
