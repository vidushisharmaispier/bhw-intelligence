"use client";

import { useRef } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { buttonClass } from "@/components/ui/button";

export function TopicFilters({
  q, range, category, ranges, categories,
}: {
  q: string; range: string; category: string; ranges: { value: string; label: string }[]; categories: string[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  return (
    <form ref={form} action="/topics" className="flex flex-col gap-2 sm:flex-row">
      <div className="min-w-0 flex-1">
        <Input name="q" defaultValue={q} placeholder="Search thread titles" icon={<Search className="size-4" />} aria-label="Search thread titles" />
      </div>
      <Select name="category" defaultValue={category} onChange={submit} aria-label="Category" className="sm:w-48">
        <option value="">All categories</option>
        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
      </Select>
      <Select name="range" defaultValue={range} onChange={submit} aria-label="Last activity" className="sm:w-44">
        <option value="">Any time</option>
        {ranges.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </Select>
      {q || range || category ? <Link href="/topics" className={buttonClass("ghost")}>Clear</Link> : null}
    </form>
  );
}
