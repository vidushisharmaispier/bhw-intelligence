import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

const tones = {
  neutral: "bg-raised text-muted ring-line",
  accent: "bg-accent-soft text-accent ring-accent/15",
  fresh: "bg-fresh-soft text-fresh ring-fresh/15",
  warn: "bg-warn-soft text-warn ring-warn/20",
  danger: "bg-danger-soft text-danger ring-danger/15",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const STATUS: Record<string, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "neutral" },
  reviewed: { label: "Reviewed", tone: "neutral" },
  saved: { label: "Saved", tone: "neutral" },
  ready: { label: "Ready to reply", tone: "warn" },
  replied: { label: "Replied", tone: "fresh" },
  dismissed: { label: "Dismissed", tone: "danger" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const PRIORITY: Record<string, { label: string; tone: Tone }> = {
  high: { label: "High", tone: "accent" },
  medium: { label: "Medium", tone: "warn" },
  low: { label: "Low", tone: "neutral" },
  none: { label: "Not relevant", tone: "neutral" },
};

export function PriorityBadge({ priority }: { priority: string }) {
  const p = PRIORITY[priority] ?? { label: priority, tone: "neutral" as const };
  return <Badge tone={p.tone}>{p.label}</Badge>;
}
