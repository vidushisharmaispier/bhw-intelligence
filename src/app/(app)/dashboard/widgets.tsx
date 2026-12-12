import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Datum } from "@/components/charts";
import { cn, formatNumber } from "@/lib/utils";

/** The dashboard's card: white glass, so the band behind the top row shows through a little. */
export function GlassCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        "relative rounded-[24px] border border-white/70 bg-surface/85 p-5 shadow-panel backdrop-blur-xl sm:p-6 dark:border-line",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** A card heading with an optional link or control on the right. */
export function CardHead({ title, hint, action }: { title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {hint ? <p className="mt-0.5 text-[13px] text-muted">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PillLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-medium text-ink hover:border-line-strong">
      {children}
    </Link>
  );
}

/** Rounds a chart's top value up to a tidy number. */
function niceMax(n: number) {
  if (n <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((s) => s >= n) ?? 10 * p;
}

/** Which bucket labels to print under a chart, so they never crowd. */
function showLabel(i: number, n: number) {
  if (n <= 10) return true;
  const every = Math.ceil(n / 7);
  return i % every === 0 || i === n - 1;
}

/** The short label under a column: the day of the month, or the hour. */
function tick(d: Datum) {
  const m = d.hint?.match(/^(\d{1,2})\s/);
  return m ? m[1] : (d.hint ?? "");
}

function DataTable({ data, unit }: { data: Datum[]; unit: string }) {
  return (
    <table className="sr-only">
      <caption>{unit}</caption>
      <tbody>
        {data.map((d) => (
          <tr key={d.label}>
            <th scope="row">{d.label}</th>
            <td>{formatNumber(d.value)} {unit}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A smooth line through the values, ending in a dot. Decorative; the number beside it says the total. */
export function Sparkline({ data, className }: { data: Datum[]; className?: string }) {
  const values = data.map((d) => d.value);
  if (values.length < 2) return null;
  // Running total, so the line always climbs to the period's figure.
  const cum = values.reduce<number[]>((acc, v) => [...acc, (acc.at(-1) ?? 0) + v], []);
  const max = Math.max(1, cum[cum.length - 1]);
  const W = 200;
  const H = 100;
  const pts = cum.map((v, i) => [(i / (cum.length - 1)) * W, H - 6 - (v / max) * (H - 18)] as const);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1] ?? pts[i];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const [x3, y3] = pts[i + 2] ?? pts[i + 1];
    const c1 = [x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6];
    const c2 = [x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${x2},${y2}`;
  }
  const end = pts[pts.length - 1];
  return (
    <div aria-hidden className={cn("relative", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        {Array.from({ length: 7 }, (_, i) => (
          <line key={i} x1={(i / 6) * W} x2={(i / 6) * W} y1={0} y2={H} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-[0_0_0_5px_var(--accent-soft)]"
        style={{ left: `${(end[0] / W) * 100}%`, top: `${(end[1] / H) * 100}%` }}
      />
    </div>
  );
}

/** Columns of dots, one column per day or hour; the top dot of each is the value. */
export function DotChart({ data, unit, rows = 12 }: { data: Datum[]; unit: string; rows?: number }) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const n = data.length;
  // Faint columns between the real ones keep the grid even when there are only a few days.
  const spacers = n <= 8 ? 2 : n <= 16 ? 1 : 0;
  const cols: { d?: Datum; i: number }[] = [];
  data.forEach((d, i) => {
    cols.push({ d, i });
    if (i < n - 1) for (let s = 0; s < spacers; s++) cols.push({ i: -1 });
  });
  return (
    <figure className="mt-4">
      <div role="img" aria-label={`${unit}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`} className="flex items-end justify-between">
        {cols.map((c, k) => {
          const filled = c.d ? (c.d.value > 0 ? Math.max(1, Math.round((c.d.value / max) * rows)) : 0) : 0;
          return (
            <div key={k} className="flex flex-col items-center gap-2" title={c.d ? `${c.d.label}: ${formatNumber(c.d.value)} ${unit}` : undefined}>
              <div className="flex flex-col gap-[3px]">
                {Array.from({ length: rows }, (_, r) => {
                  const level = rows - r;
                  const on = level <= filled;
                  const top = on && level === filled;
                  return (
                    <i
                      key={r}
                      className={cn(
                        "block size-[6px] rounded-full",
                        top ? "bg-accent shadow-[0_0_0_3px_var(--accent-soft)]" : on ? "bg-accent/45" : "bg-line",
                      )}
                    />
                  );
                })}
              </div>
              <span className={cn("h-3 text-[11px] leading-3 text-faint", !c.d || !showLabel(c.i, n) ? "invisible" : "")}>{c.d ? tick(c.d) : "0"}</span>
            </div>
          );
        })}
      </div>
      <DataTable data={data} unit={unit} />
    </figure>
  );
}

/** Rounded bars with the busiest one picked out and labelled. */
export function PeakBars({ data, unit, height = 250 }: { data: Datum[]; unit: string; height?: number }) {
  const top = Math.max(0, ...data.map((d) => d.value));
  const max = niceMax(top);
  const peak = top > 0 ? data.findIndex((d) => d.value === top) : -1;
  const n = data.length;
  if (top === 0) {
    return <p className="mt-6 rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[14px] text-muted">No new {unit} in this period.</p>;
  }
  return (
    <figure className="mt-6">
      <div role="img" aria-label={`${unit}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`} className="flex items-end justify-between gap-[3%]" style={{ height: height + 22 }}>
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(6, (d.value / max) * height) : 3;
          const isPeak = i === peak;
          return (
            <div key={d.label} className="flex min-w-0 flex-1 flex-col items-center gap-2" title={`${d.label}: ${formatNumber(d.value)} ${unit}`}>
              <div className="relative flex w-full items-end" style={{ height }}>
                {isPeak ? (
                  <span className="absolute left-1/2 z-10 -translate-x-1/2 rounded-lg bg-[#10242b] px-2 py-1 text-[11.5px] font-semibold whitespace-nowrap text-white dark:bg-white dark:text-[#10242b]" style={{ bottom: h + 18 }}>
                    {formatNumber(d.value)} {unit}
                  </span>
                ) : null}
                <div
                  className={cn("w-full", n > 16 ? "rounded-[4px]" : "rounded-[12px]", isPeak ? "[background:var(--chart-accent)]" : d.value >= top * 0.35 ? "bg-[var(--chart-ink)]" : "bg-[var(--chart-ink)] opacity-55")}
                  style={{ height: h }}
                />
              </div>
              <span className={cn("h-3 text-[11px] leading-3 text-faint", showLabel(i, n) ? "" : "invisible")}>{tick(d)}</span>
            </div>
          );
        })}
      </div>
      <DataTable data={data} unit={unit} />
    </figure>
  );
}

/** A row of small segments, filled in proportion to the value. */
export function SegMeter({ value, max, segments = 12 }: { value: number; max: number; segments?: number }) {
  const on = value > 0 ? Math.max(1, Math.round((value / Math.max(1, max)) * segments)) : 0;
  return (
    <span aria-hidden className="flex gap-[3px]">
      {Array.from({ length: segments }, (_, i) => (
        <i key={i} className={cn("block h-[18px] w-[5px] rounded-[3px]", i < on ? "bg-accent" : "bg-line")} />
      ))}
    </span>
  );
}

const STATUS: Record<string, { label: string; className: string }> = {
  replied: { label: "Replied", className: "bg-fresh-soft text-fresh" },
  saved: { label: "Saved", className: "bg-warn-soft text-warn" },
  ready: { label: "Ready", className: "bg-accent-soft text-accent" },
  reviewed: { label: "Reviewed", className: "bg-raised text-muted" },
  new: { label: "New", className: "bg-accent-soft text-accent" },
};

export function AttentionRow({ id, title, status, avatar, sub }: { id: string; title: string; status: string; avatar: ReactNode; sub: string }) {
  const s = STATUS[status] ?? STATUS.new;
  return (
    <li>
      <Link href={`/threads/${id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 transition-colors hover:border-line-strong">
        {avatar}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{title}</span>
          <span className="block truncate text-[12.5px] text-muted">{sub}</span>
        </span>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold", s.className)}>{s.label}</span>
      </Link>
    </li>
  );
}

export function FeaturedLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-10 items-center gap-2 self-start rounded-full bg-white px-5 text-[14px] font-semibold text-[#10242b] shadow-sm hover:bg-white/90">
      {children}
      <ArrowUpRight className="size-4" />
    </Link>
  );
}
