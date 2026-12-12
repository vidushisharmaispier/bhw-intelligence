import Link from "next/link";
import { cn } from "@/lib/utils";
import type { HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[20px] border border-line bg-surface shadow-panel", className)} {...props} />;
}

/** Kept so older pages can still pass a colour; every tile now uses the same quiet style. */
export type TileColor = "emerald" | "amber" | "rose" | "sky" | "teal";

/** A small square holding an icon, in the card's own quiet tone. */
export function IconTile({ icon: Icon, size = 34 }: { icon: LucideIcon; color?: TileColor; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-line bg-raised text-ink"
      style={{ width: size, height: size }}
    >
      <Icon className="size-[48%]" strokeWidth={1.9} />
    </span>
  );
}

/** A card with a title, a one-line description and optional actions. */
export function Panel({
  icon, title, description, actions, children, className, bodyClassName,
}: {
  icon?: LucideIcon; color?: TileColor; title: ReactNode; description?: ReactNode; actions?: ReactNode;
  children: ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <Card className={className}>
      <div className="flex items-start gap-3 px-5 pt-5 sm:px-6">
        {icon ? <IconTile icon={icon} /> : null}
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] leading-snug font-semibold tracking-[-0.01em]">{title}</h2>
          {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
      </div>
      <div className={cn("px-5 pt-4 pb-5 sm:px-6", bodyClassName)}>{children}</div>
    </Card>
  );
}

/**
 * A figure card: label, big number, one line of context. Can link to the threads behind it.
 * `featured` makes it the one highlighted card on a page, for the number that needs you most.
 */
export function StatCard({
  label, value, hint, icon: Icon, href, featured = false,
}: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; href?: string; featured?: boolean;
}) {
  const body = (
    <div className="relative flex h-full flex-col">
      <div className="flex items-center justify-between gap-2">
        <div className={cn("text-[13.5px] font-medium", featured ? "text-[var(--featured-muted)]" : "text-muted")}>{label}</div>
        {Icon ? (
          <span
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-full",
              featured ? "bg-[var(--featured-icon)] text-[var(--featured-ink)]" : "border border-line bg-raised text-ink",
            )}
          >
            <Icon className="size-4" strokeWidth={2} />
          </span>
        ) : null}
      </div>
      <div className="mt-3 text-[30px] leading-none font-bold tracking-[-0.03em] sm:text-[36px]">{value}</div>
      {hint ? <div className={cn("mt-auto pt-3 text-[13px] leading-snug", featured ? "text-[var(--featured-muted)]" : "text-muted")}>{hint}</div> : null}
    </div>
  );
  const cls = cn(
    "relative block overflow-hidden rounded-[20px] px-5 py-5",
    featured
      ? "[background:var(--featured)] text-[var(--featured-ink)] shadow-[var(--featured-shadow)]"
      : "border border-line bg-surface shadow-panel",
  );
  return href ? (
    <Link href={href} className={cn(cls, featured ? "hover:brightness-105" : "transition-colors hover:border-line-strong")}>{body}</Link>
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
        <h1 className="text-[30px] leading-tight font-bold tracking-[-0.03em]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-[72ch] text-[14px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </div>
  );
}
