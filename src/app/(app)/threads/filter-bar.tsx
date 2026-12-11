"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Search, Sparkles } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };
type TopicGroup = { category: string; total: number; topics: Option[] };

export function FilterBar({
  q, topic, account, service, section, priority, status, sort, fresh, topicGroups, unsorted, accounts, sections, priorities, statuses, sorts, hasFilters,
}: {
  q: string; topic: string; account: string; service: string; section: string; priority: string; status: string; sort: string; fresh: boolean;
  topicGroups: TopicGroup[]; unsorted: number; accounts: Option[];
  sections: Option[]; priorities: Option[]; statuses: Option[]; sorts: Option[]; hasFilters: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  // Sub-forum and status are tucked away until needed, so the bar stays simple.
  const [more, setMore] = useState(Boolean(section || status));
  const submit = () => form.current?.requestSubmit();

  return (
    <form ref={form} action="/threads" className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Input name="q" defaultValue={q} placeholder="Search titles, posts and authors" icon={<Search className="size-4" />} aria-label="Search" />
        </div>
        <label
          className={cn(
            "flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium whitespace-nowrap select-none",
            fresh ? "border-accent/40 bg-accent-soft text-accent" : "border-line-strong bg-surface text-muted hover:text-ink",
          )}
          title="Show only threads that got new replies in the last upload"
        >
          <input type="checkbox" name="fresh" value="1" defaultChecked={fresh} onChange={submit} className="sr-only" />
          <Sparkles className="size-3.5" />
          <span className="hidden sm:inline">New in last upload</span>
          <span className="sm:hidden">New</span>
        </label>
        {hasFilters ? <Link href="/threads" className={buttonClass("ghost")}>Clear</Link> : null}
      </div>
      {service ? <input type="hidden" name="service" value={service} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Select name="topic" defaultValue={topic} onChange={submit} aria-label="Topic" className="w-auto min-w-44 flex-1 sm:flex-none">
          <option value="">All topics</option>
          {topicGroups.map((g) => (
            <optgroup key={g.category} label={g.category}>
              <option value={`c:${g.category}`}>All {g.category} ({g.total})</option>
              {g.topics.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
          ))}
          <option value="none">Not sorted ({unsorted})</option>
        </Select>
        <Select name="account" defaultValue={account} onChange={submit} aria-label="Account that fits" className="w-auto min-w-40 flex-1 sm:flex-none">
          <option value="">Any account</option>
          {accounts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          <option value="none">No account fits</option>
        </Select>
        <Select name="priority" defaultValue={priority} onChange={submit} aria-label="Priority" className="w-auto min-w-40 flex-1 sm:flex-none">
          <option value="">Any priority</option>
          {priorities.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
        {more ? (
          <>
            <Select name="section" defaultValue={section} onChange={submit} aria-label="Sub-forum" className="w-auto min-w-44 flex-1 sm:flex-none">
              <option value="">All sub-forums</option>
              {sections.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
            <Select name="status" defaultValue={status} onChange={submit} aria-label="Status" className="w-auto min-w-36 flex-1 sm:flex-none">
              <option value="">Any status</option>
              {statuses.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </>
        ) : (
          <button type="button" onClick={() => setMore(true)} className="h-10 rounded-full px-3 text-[13px] font-medium text-muted hover:text-ink">
            More filters
          </button>
        )}
        <Select name="sort" defaultValue={sort} onChange={submit} aria-label="Sort" className="ml-auto w-auto min-w-40">
          {sorts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </div>
    </form>
  );
}
