import Link from "next/link";
import { cn } from "@/lib/utils";
import type { HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { BubblePattern } from "@/components/brand";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-line bg-surface shadow-panel", className)} {...props} />;
}

const TILE = {
  emerald: "bg-[linear-gradient(135deg,#34d399,#059669)]",
  amber: "bg-[linear-gradient(135deg,#fbbf24,#ea580c)]",
  rose: "bg-[linear-gradient(135deg,#fb7185,#db2777)]",
  sky: "bg-[linear-gradient(135deg,#38bdf8,#4f46e5)]",
  teal: "bg-[linear-gradient(135deg,#2dd4bf,#0f766e)]",
} as const;
export type TileColor = keyof typeof TILE;

export function IconTile({ icon: Icon, color = "teal", size = 40 }: { icon: LucideIcon; color?: TileColor; size?: number }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-xl text-white shadow-sm", TILE[color])} style={{ width: size, height: size }}>
      <Icon className="size-[45%]" strokeWidth={2.1} />
    </span>
  );
}

/** A white panel with a coloured icon tile, a title and a one-line description. */
export function Panel({
  icon, color, title, description, actions, children, className, bodyClassName,
}: {
  icon: LucideIcon; color?: TileColor; title: ReactNode; description?: ReactNode; actions?: ReactNode;
  children: ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <Card className={className}>
      <div className="flex items-start gap-3.5 px-5 pt-5 sm:px-6">
        <IconTile icon={icon} color={color} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] leading-snug font-semibold">{title}</h2>
          {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
      </div>
      <div className={cn("px-5 pt-4 pb-5 sm:px-6", bodyClassName)}>{children}</div>
    </Card>
  );
}

const STAT = {
  emerald: "bg-[linear-gradient(135deg,#047857_0%,#10b981_100%)]",
  amber: "bg-[linear-gradient(135deg,#c2410c_0%,#f59e0b_100%)]",
  rose: "bg-[linear-gradient(135deg,#be185d_0%,#f43f5e_100%)]",
  sky: "bg-[linear-gradient(135deg,#1d4ed8_0%,#0ea5e9_100%)]",
} as const;

/** A coloured figure card: label, big number, one line of context. Optional icon, and a link to the threads behind it. */
export function StatCard({
  label, value, hint, color, icon: Icon, href,
}: {
  label: string; value: ReactNode; hint?: ReactNode; color: keyof typeof STAT; icon?: LucideIcon; href?: string;
}) {
  const body = (
    <>
      <BubblePattern className="pointer-events-none absolute -right-8 -bottom-6 w-44 text-white/15" />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[13.5px] font-medium text-white/85">{label}</div>
          {Icon ? (
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <Icon className="size-4" strokeWidth={2.2} />
            </span>
          ) : null}
        </div>
        <div className="mt-1.5 text-[26px] leading-none font-bold sm:text-[32px] tracking-[-0.02em]">{value}</div>
        {hint ? <div className="mt-2.5 text-[13px] leading-snug text-white/85">{hint}</div> : null}
      </div>
    </>
  );
  const cls = cn(
    "relative block overflow-hidden rounded-2xl px-4 py-4 text-white sm:px-5 sm:py-5 shadow-[0_10px_30px_-14px_rgb(15_31_28/0.5)]",
    STAT[color],
  );
  return href ? (
    <Link href={href} className={cn(cls, "transition-transform hover:-translate-y-0.5 focus-visible:-translate-y-0.5")}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A row of key figures divided by hairlines (used inside white panels). */
export function Figures({ items, className }: { items: { label: string; value: ReactNode; hint?: ReactNode; tone?: "fresh" | "warn" }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 divide-line sm:flex sm:divide-x", className)}>
      {items.map((it) => (
        <div key={it.label} className="px-4 py-2 first:pl-0 sm:flex-1">
          <dt className="text-[13px] text-muted">{it.label}</dt>
          <dd className={cn("mt-0.5 text-[24px] leading-tight font-bold tabular-nums", it.tone === "fresh" && "text-fresh", it.tone === "warn" && "text-warn")}>
            {it.value}
          </dd>
          {it.hint ? <dd className="mt-0.5 text-xs text-faint">{it.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-[72ch] text-[14px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </div>
  );
}
