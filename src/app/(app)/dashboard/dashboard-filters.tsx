"use client";

import { useRef, useState } from "react";
import { Input, Select } from "@/components/ui/input";

/** The period every figure and chart on the Dashboard uses. Sits on the dark banner. */
export function DashboardFilters({
  range, from, to, today, presets,
}: {
  range: string; from: string; to: string; today: string; presets: { value: string; label: string }[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const [choice, setChoice] = useState(range);
  return (
    <form ref={form} action="/dashboard" className="flex flex-wrap items-end gap-2 text-white">
      <label className="space-y-1">
        <span className="block text-[13px] font-medium text-emerald-50/90">Period</span>
        <Select
          name="range"
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value);
            if (e.target.value !== "custom") requestAnimationFrame(() => form.current?.requestSubmit());
          }}
          className="w-44"
        >
          {presets.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          <option value="custom">Pick dates</option>
        </Select>
      </label>
      {choice === "custom" ? (
        <>
          <label className="space-y-1">
            <span className="block text-[13px] font-medium text-emerald-50/90">From</span>
            <Input type="date" name="from" defaultValue={from} max={today} required className="w-44" />
          </label>
          <label className="space-y-1">
            <span className="block text-[13px] font-medium text-emerald-50/90">To</span>
            <Input type="date" name="to" defaultValue={to} max={today} required className="w-44" />
          </label>
          <button type="submit" className="h-10 rounded-lg bg-white px-4 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">Show</button>
        </>
      ) : null}
    </form>
  );
}
