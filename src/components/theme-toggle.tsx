"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

// The theme lives on <html class="dark">; this reads it and re-renders when it changes.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");

/** Switches between the dark and light look. `compact` shows a round icon button. */
export function ThemeToggle({ className, compact = false }: { className?: string; compact?: boolean }) {
  // Dark is the default, so the server assumes dark.
  const dark = useSyncExternalStore(subscribe, isDark, () => true);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  }

  const Icon = dark ? Sun : Moon;
  const label = dark ? "Light mode" : "Dark mode";
  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        title={label}
        aria-label={label}
        className={cn("flex size-9 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink", className)}
      >
        <Icon className="size-4" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("flex h-9 w-full items-center gap-3 rounded-full px-3 text-[14px] text-muted hover:bg-raised hover:text-ink", className)}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}
