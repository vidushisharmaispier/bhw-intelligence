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

export function ThemeToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  }

  const Icon = dark ? Sun : Moon;
  return (
    <button
      onClick={toggle}
      className={cn(
        "flex h-10 w-full items-center gap-2.5 rounded-lg border border-white/10 bg-white/5 px-3 text-sm text-emerald-50/85 transition-colors hover:bg-white/10",
        className,
      )}
    >
      <Icon className="size-4" />
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}
