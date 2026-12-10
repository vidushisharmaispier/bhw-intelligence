import type { Metadata } from "next";
import { ChevronDown, FolderPlus, RefreshCw, KeyRound, ListChecks, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { Card, PageHeader, Panel } from "@/components/ui/card";
import { Input, fieldClass } from "@/components/ui/input";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { sortPendingThreads } from "@/modules/matching/match";
import { topicGroups } from "@/modules/matching/queries";
import { AI_MODEL, aiConfigured, aiUsageToday } from "@/modules/ai/client";
import { deleteTopic, resortThreads, saveTopic } from "@/modules/matching/actions";
import { cn, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };
export const maxDuration = 60;

const KEYWORDS_SHOWN = 8;

export default async function SettingsPage() {
  const session = await requireSession();
  await sortPendingThreads();
  const [groups, counts, usage] = await Promise.all([
    topicGroups(),
    db.thread.groupBy({ by: ["topicId"], where: { topicId: { not: null } }, _count: { _all: true } }),
    aiUsageToday(),
  ]);
  const countBy = new Map(counts.map((c) => [c.topicId!, c._count._all]));
  const categories = groups.map((g) => g.category);

  return (
    <div className="mx-auto max-w-[1000px] space-y-6">
      <PageHeader
        title="Settings"
        description="The topics threads are sorted into, and the keywords that decide it. Saving a change sorts every thread again straight away."
      />

      <Panel icon={ListChecks} color="sky" title="How a thread gets its topic">
        <ul className="space-y-1.5 text-[14px] text-muted">
          <li>A keyword in the thread title counts 3 points, in the BHW sub-forum name 2 points, and only in the first post 1 point.</li>
          <li>The topic with the most points wins, and it needs at least 2. On a tie, the topic higher on this page wins, so keep specific topics above general ones.</li>
          <li>Accounts are matched the same way using each service&apos;s keywords, but the sub-forum name doesn&apos;t count there.</li>
        </ul>
      </Panel>

      {groups.map((g) => (
        <Card key={g.category} className="overflow-hidden">
          <div className="px-5 pt-5 pb-3 sm:px-6">
            <h2 className="text-[17px] font-semibold">{g.category}</h2>
            <p className="text-[13px] text-muted">{g.topics.length} {g.topics.length === 1 ? "topic" : "topics"}</p>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {g.topics.map((t) => {
              const n = countBy.get(t.id) ?? 0;
              const extra = t.keywords.length - KEYWORDS_SHOWN;
              return (
                <li key={t.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-start gap-4 px-5 py-3 hover:bg-raised sm:px-6 [&::-webkit-details-marker]:hidden">
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-medium">{t.name}</p>
                        <p className="mt-0.5 text-[13px] text-muted">
                          {t.keywords.slice(0, KEYWORDS_SHOWN).join(", ")}
                          {extra > 0 ? `, and ${extra} more` : ""}
                        </p>
                      </div>
                      <span className={cn("shrink-0 pt-0.5 text-[13px] tabular-nums", n ? "font-semibold text-accent" : "text-faint")}>
                        {formatNumber(n)} {n === 1 ? "thread" : "threads"}
                      </span>
                      <ChevronDown className="mt-0.5 size-4 shrink-0 text-faint transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="space-y-3 bg-raised px-5 pt-1 pb-4 sm:px-6">
                      <ActionForm action={saveTopic} className="space-y-3" keepValues>
                        <input type="hidden" name="id" value={t.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-1.5">
                            <span className="text-[13px] font-medium">Topic name</span>
                            <Input name="name" defaultValue={t.name} required maxLength={80} />
                          </label>
                          <label className="block space-y-1.5">
                            <span className="text-[13px] font-medium">Category</span>
                            <Input name="category" defaultValue={t.category} required maxLength={80} list="topic-categories" />
                          </label>
                        </div>
                        <label className="block space-y-1.5">
                          <span className="text-[13px] font-medium">Keywords</span>
                          <textarea name="keywords" defaultValue={t.keywords.join(", ")} rows={3} className={cn(fieldClass, "h-auto py-2 leading-relaxed")} />
                          <span className="block text-xs text-faint">Separate with commas. Plurals are found too.</span>
                        </label>
                        <SubmitButton>Save topic</SubmitButton>
                      </ActionForm>
                      <form action={deleteTopic}>
                        <input type="hidden" name="id" value={t.id} />
                        <SubmitButton variant="ghost" pendingText="Removing…" className="-ml-3 text-danger hover:text-danger">
                          Remove this topic
                        </SubmitButton>
                      </form>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      <datalist id="topic-categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      <Panel icon={FolderPlus} color="emerald" title="Add a topic" description="Pick an existing category or type a new one.">
        <ActionForm action={saveTopic} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium">Category</span>
              <Input name="category" required maxLength={80} list="topic-categories" placeholder="For example: SEO" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium">Topic name</span>
              <Input name="name" required maxLength={80} placeholder="For example: Google Discover" />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">Keywords</span>
            <textarea name="keywords" rows={2} placeholder="google discover, discover traffic" className={cn(fieldClass, "h-auto py-2")} />
          </label>
          <SubmitButton>Add topic</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel icon={Sparkles} color="rose" title="AI (OpenAI)" description="Ranks threads and writes suggested replies">
        <dl className="grid gap-3 text-[14px] sm:grid-cols-3">
          <div><dt className="text-[13px] text-muted">Key</dt><dd className="font-medium">{aiConfigured() ? "Set" : "Not set"}</dd></div>
          <div><dt className="text-[13px] text-muted">Model</dt><dd className="font-mono text-[13px] font-medium">{AI_MODEL}</dd></div>
          <div><dt className="text-[13px] text-muted">Used today</dt><dd className="font-medium">{formatNumber(usage.used)} of {formatNumber(usage.limit)} calls</dd></div>
        </dl>
        <p className="mt-3 text-[13px] text-muted">
          Set OPENAI_API_KEY, OPENAI_MODEL and AI_DAILY_LIMIT in your .env file, and in Vercel once the app is online. One ranked thread or one suggested reply is one call.
        </p>
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel icon={RefreshCw} color="teal" title="Sort all threads again" description="Happens on its own after every change. Use this if lists ever look out of date.">
          <ActionForm action={resortThreads}>
            <SubmitButton variant="secondary" pendingText="Sorting…">Sort all threads again</SubmitButton>
          </ActionForm>
        </Panel>
        <Panel icon={KeyRound} color="amber" title="Login" description={`Signed in as ${session.email}`}>
          <p className="text-[13.5px] text-muted">
            The email and password are set on the server as ADMIN_EMAIL and ADMIN_PASSWORD. Change them in your .env file, and in Vercel once the app is online.
          </p>
        </Panel>
      </div>
    </div>
  );
}
