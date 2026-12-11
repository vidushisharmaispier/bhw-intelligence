"use client";

import { useRef } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Select } from "@/components/ui/input";
import { buttonClass } from "@/components/ui/button";

type Option = { value: string; label: string };

export function PriorityFilters({
  account, category, range, show, filtered, accounts, categories, ranges, exportHref, exportCount,
}: {
  account: string; category: string; range: string; show: string; filtered: boolean;
  accounts: Option[]; categories: string[]; ranges: Option[];
  /** Downloads the threads these filters show (High, Medium and Low) as a CSV file. */
  exportHref: string; exportCount: number;
}) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  return (
    <form ref={form} action="/priority" className="grid grid-cols-2 gap-2 sm:flex">
      <Select name="account" defaultValue={account} onChange={submit} aria-label="Account" className="sm:w-48">
        <option value="">Every account</option>
        {accounts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        <option value="none">No account fits</option>
      </Select>
      <Select name="category" defaultValue={category} onChange={submit} aria-label="Category" className="sm:w-48">
        <option value="">All categories</option>
        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
      </Select>
      <Select name="range" defaultValue={range} onChange={submit} aria-label="Last activity" className="sm:w-44">
        <option value="">Any time</option>
        {ranges.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
      <Select name="show" defaultValue={show} onChange={submit} aria-label="Which threads" className="sm:w-72">
        <option value="open">Hide replied and dismissed</option>
        <option value="all">Show replied and dismissed</option>
      </Select>
      {filtered ? <Link href="/priority" className={buttonClass("ghost")}>Clear</Link> : null}
      {exportCount > 0 ? (
        <a
          href={exportHref}
          download
          title={`Download the ${exportCount} High, Medium and Low threads these filters show`}
          className={buttonClass("secondary", "col-span-2 sm:col-span-1 sm:ml-auto")}
        >
          <Download className="size-4" /> Export CSV
          <span className="text-faint">{exportCount}</span>
        </a>
      ) : (
        <span aria-disabled className={buttonClass("secondary", "col-span-2 cursor-not-allowed opacity-50 sm:col-span-1 sm:ml-auto")} title="No threads to export with these filters">
          <Download className="size-4" /> Export CSV
        </span>
      )}
    </form>
  );
}
