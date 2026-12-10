import { cn } from "@/lib/utils";
import type { CSSProperties } from "react";

function hue(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

function initials(name: string) {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] ?? name).slice(0, 2).toUpperCase() || "?";
}

/** Each author gets the same colour everywhere, so you can follow who said what. */
export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ "--h": hue(name), width: size, height: size, fontSize: Math.round(size * 0.38) } as CSSProperties}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        "bg-[hsl(var(--h)_65%_92%)] text-[hsl(var(--h)_45%_32%)] dark:bg-[hsl(var(--h)_30%_22%)] dark:text-[hsl(var(--h)_70%_80%)]",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
