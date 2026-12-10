import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

const tones = {
  neutral: "bg-raised text-muted ring-line",
  accent: "bg-accent-soft text-accent ring-accent/20",
  fresh: "bg-fresh-soft text-fresh ring-fresh/20",
  warn: "bg-warn-soft text-warn ring-warn/25",
  danger: "bg-danger-soft text-danger ring-danger/20",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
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
  reviewed: { label: "Reviewed", tone: "accent" },
  saved: { label: "Saved", tone: "accent" },
  ready: { label: "Ready to reply", tone: "warn" },
  replied: { label: "Replied", tone: "fresh" },
  dismissed: { label: "Dismissed", tone: "danger" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const PRIORITY: Record<string, { label: string; tone: Tone }> = {
  high: { label: "High", tone: "danger" },
  medium: { label: "Medium", tone: "warn" },
  low: { label: "Low", tone: "neutral" },
  none: { label: "Not relevant", tone: "neutral" },
};

export function PriorityBadge({ priority }: { priority: string }) {
  const p = PRIORITY[priority] ?? { label: priority, tone: "neutral" as const };
  return <Badge tone={p.tone}>{p.label}</Badge>;
}
