import Link from "next/link";
import type { ReactNode } from "react";
import { cn, formatNumber } from "@/lib/utils";

/**
 * Small, dependency-free charts for the Dashboard.
 * One series per chart in one colour (each colour checked for contrast and lightness on the light
 * and dark backgrounds), thin marks with a 4px rounded end, hairline grid, values printed sparingly,
 * a hover/focus tooltip on each column, and a table view under every chart.
 */

export type Datum = { label: string; value: number; href?: string; hint?: string; icon?: ReactNode };

/** Strong, solid bar colours for light and dark mode (no pale tints). */
export const TONES = {
  emerald: { solid: "bg-[#059669] dark:bg-[#10b981]" },
  teal: { solid: "bg-[#0d9488] dark:bg-[#0d9488]" },
  sky: { solid: "bg-[#0284c7] dark:bg-[#0ea5e9]" },
  amber: { solid: "bg-[#d97706] dark:bg-[#d97706]" },
  rose: { solid: "bg-[#e11d48] dark:bg-[#f43f5e]" },
  violet: { solid: "bg-[#7c3aed] dark:bg-[#8b5cf6]" },
} as const;
export type Tone = keyof typeof TONES;

/** A round top for the axis whose half is also a whole number (2, 4, 6, 10, 20, 40, 60, 100…). */
function niceMax(max: number) {
  if (max <= 2) return 2;
  for (let pow = 1; ; pow *= 10) for (const m of [2, 4, 6, 10]) if (m * pow >= max) return m * pow;
}

function TableView({ data, unit, labelHeader }: { data: Datum[]; unit: string; labelHeader: string }) {
  return (
    <details className="mt-3 text-[13px]">
      <summary className="cursor-pointer text-muted hover:text-ink">Show as a table</summary>
      <table className="mt-2 w-full">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-1.5 font-medium">{labelHeader}</th>
            <th className="py-1.5 text-right font-medium">{unit[0].toUpperCase() + unit.slice(1)}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {data.map((d) => (
            <tr key={d.label}>
              <td className="py-1.5">{d.label}</td>
              <td className="py-1.5 text-right tabular-nums">{formatNumber(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Ranked horizontal bars: compare a handful of named parts. */
export function BarList({
  data, unit, tone = "teal", labelHeader = "Name", empty = "Nothing in this period.",
}: {
  data: Datum[]; unit: string; tone?: Tone; labelHeader?: string; empty?: string;
}) {
  if (data.length === 0 || data.every((d) => d.value === 0)) return <p className="py-8 text-center text-[13px] text-muted">{empty}</p>;
  const max = Math.max(...data.map((d) => d.value));
  const t = TONES[tone];
  return (
    <div>
      <ul className="space-y-0.5">
        {data.map((d) => {
          const row = (
            <>
              <span className="flex min-w-0 items-center gap-2">
                {d.icon}
                <span className="truncate text-[13.5px]" title={d.label}>{d.label}</span>
              </span>
              <span className="relative h-3">
                <span
                  className={cn("absolute inset-y-0 left-0 rounded-r-[4px] transition-[filter] group-hover:brightness-110", t.solid)}
                  style={{ width: `${d.value ? Math.max(2, (d.value / max) * 100) : 0}%` }}
                />
              </span>
              <span className="text-right text-[13.5px] font-semibold tabular-nums">{formatNumber(d.value)}</span>
            </>
          );
          const cls = "group grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-3 rounded-lg px-2 py-1.5";
          const title = `${d.label}: ${formatNumber(d.value)} ${unit}`;
          return (
            <li key={d.label}>
              {d.href ? (
                <Link href={d.href} className={cn(cls, "hover:bg-raised")} title={title}>{row}</Link>
              ) : (
                <div className={cls} title={title}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
      <TableView data={data} unit={unit} labelHeader={labelHeader} />
    </div>
  );
}

/** Columns over time: one column per day (or per hour for short periods). */
export function ColumnChart({ data, unit, tone = "emerald", labelHeader = "Day" }: { data: Datum[]; unit: string; tone?: Tone; labelHeader?: string }) {
  if (data.length === 0 || data.every((d) => d.value === 0)) return <p className="py-8 text-center text-[13px] text-muted">Nothing in this period.</p>;
  const top = niceMax(Math.max(...data.map((d) => d.value)));
  const maxIndex = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const every = Math.ceil(data.length / 8); // at most about 8 labels along the bottom
  const t = TONES[tone];
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative h-44 w-8 shrink-0 text-right text-[11px] text-faint tabular-nums">
          <span className="absolute right-0 -translate-y-1/2" style={{ top: "0%" }}>{formatNumber(top)}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: "50%" }}>{formatNumber(top / 2)}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: "100%" }}>0</span>
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-line" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-line" />
          <div className="relative flex h-44 items-end gap-[2px] border-b border-line-strong">
            {data.map((d, i) => {
              const showValue = d.value > 0 && (i === maxIndex || i === data.length - 1);
              const pct = (d.value / top) * 100;
              return (
                <div
                  key={d.label}
                  tabIndex={0}
                  aria-label={`${d.label}: ${formatNumber(d.value)} ${unit}`}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none"
                >
                  {showValue ? (
                    <span className="absolute text-[11px] font-semibold tabular-nums" style={{ bottom: `calc(${pct}% + 3px)` }}>
                      {formatNumber(d.value)}
                    </span>
                  ) : null}
                  <span
                    className={cn("w-full max-w-10 rounded-t-[4px] group-hover:brightness-110 group-focus-visible:brightness-110", t.solid)}
                    style={{ height: `${pct}%`, minHeight: d.value ? 3 : 0 }}
                  />
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-ink px-2 py-1 text-center text-[12px] whitespace-nowrap text-bg shadow group-hover:block group-focus-visible:block"
                  >
                    <strong className="block font-semibold">{formatNumber(d.value)} {unit}</strong>
                    <span className="opacity-80">{d.label}</span>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-[2px]">
            {data.map((d, i) => (
              <span key={d.label} className="min-w-0 flex-1 overflow-visible text-center text-[11px] whitespace-nowrap text-faint">
                {i % every === 0 ? d.hint ?? d.label : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <TableView data={data} unit={unit} labelHeader={labelHeader} />
    </div>
  );
}

/**
 * One whole split into ordered parts (for example High / Medium / Low), as a tall segmented bar.
 * Each part's share is printed inside when it fits; the legend names the parts in order.
 */
export function SegmentedBar({
  parts, unit, empty = "Nothing in this period.",
}: {
  /** className sets the fill and the text colour inside it, for light and dark mode. */
  parts: { label: string; value: number; className: string; href?: string; note?: string }[];
  unit: string;
  empty?: string;
}) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (!total) return <p className="py-8 text-center text-[13px] text-muted">{empty}</p>;
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={parts.map((p) => `${p.label}: ${p.value} ${unit}`).join(", ")}>
        {shown.map((p) => {
          const share = Math.round((p.value / total) * 100);
          const wide = p.value / total >= 0.1;
          const block = (
            <span
              className={cn(
                "flex h-full items-center rounded-[4px] px-2 text-[12px] font-semibold tabular-nums",
                p.className,
              )}
            >
              {wide ? `${share}%` : ""}
            </span>
          );
          return p.href ? (
            <Link key={p.label} href={p.href} style={{ flexGrow: p.value, flexBasis: 0 }} className="min-w-[6px] hover:brightness-110" title={`${p.label}: ${formatNumber(p.value)} ${unit} (${share}%)`}>
              {block}
            </Link>
          ) : (
            <span key={p.label} style={{ flexGrow: p.value, flexBasis: 0 }} className="min-w-[6px]" title={`${p.label}: ${formatNumber(p.value)} ${unit} (${share}%)`}>
              {block}
            </span>
          );
        })}
      </div>
      <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-start gap-2.5">
            <span className={cn("mt-1 size-3 shrink-0 rounded-[3px]", p.className)} />
            <div className="min-w-0">
              <p className="text-[13.5px]">
                <span className="font-semibold">{p.label}</span>{" "}
                <span className="tabular-nums text-muted">{formatNumber(p.value)}</span>
              </p>
              {p.note ? <p className="text-xs text-faint">{p.note}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
