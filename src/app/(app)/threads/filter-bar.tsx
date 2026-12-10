"use client";

import { useRef } from "react";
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
  const submit = () => form.current?.requestSubmit();

  return (
    <form ref={form} action="/threads" className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Input name="q" defaultValue={q} placeholder="Search titles, posts and authors" icon={<Search className="size-4" />} aria-label="Search" />
        </div>
        <label
          className={cn(
            "flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium whitespace-nowrap select-none",
            fresh ? "border-fresh/40 bg-fresh-soft text-fresh" : "border-line-strong bg-surface text-muted shadow-panel hover:text-ink",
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
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Select name="topic" defaultValue={topic} onChange={submit} aria-label="Topic">
          <option value="">All topics</option>
          {topicGroups.map((g) => (
            <optgroup key={g.category} label={g.category}>
              <option value={`c:${g.category}`}>All {g.category} ({g.total})</option>
              {g.topics.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
          ))}
          <option value="none">Not sorted ({unsorted})</option>
        </Select>
        <Select name="account" defaultValue={account} onChange={submit} aria-label="Account that fits">
          <option value="">Any account</option>
          {accounts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          <option value="none">No account fits</option>
        </Select>
        <Select name="section" defaultValue={section} onChange={submit} aria-label="Sub-forum">
          <option value="">All sub-forums</option>
          {sections.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
        <Select name="priority" defaultValue={priority} onChange={submit} aria-label="Priority">
          <option value="">Any priority</option>
          {priorities.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
        <Select name="status" defaultValue={status} onChange={submit} aria-label="Status">
          <option value="">Any status</option>
          {statuses.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
        <Select name="sort" defaultValue={sort} onChange={submit} aria-label="Sort">
          {sorts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </div>
    </form>
  );
}
