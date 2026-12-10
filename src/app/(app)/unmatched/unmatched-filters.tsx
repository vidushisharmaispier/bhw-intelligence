"use client";

import { useRef } from "react";
import { Select } from "@/components/ui/input";

export function UnmatchedFilters({ range }: { range: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action="/unmatched" className="flex items-center gap-2">
      <label htmlFor="unmatched-range" className="text-[13px] font-medium">Period</label>
      <Select id="unmatched-range" name="range" defaultValue={range} onChange={() => form.current?.requestSubmit()} className="w-48">
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="all">All uploads</option>
      </Select>
    </form>
  );
}
