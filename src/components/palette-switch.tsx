"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { PALETTES, PALETTE_COOKIE, type Palette, readPalette, saveLook } from "@/lib/look";

// The palette lives on <html data-palette="…">; this reads it and re-renders when it changes.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-palette"] });
  return () => observer.disconnect();
}
const current = () => readPalette(document.documentElement.dataset.palette);

/** Picks the colours: Sky (soft blue), Lagoon (deep teal) or Orange (the original black and orange look). Works in light and dark.
 *  `initialPalette` is what the server drew (from the palette cookie), so the right one is marked from the start. */
export function PaletteSwitch({ initialPalette, className }: { initialPalette: Palette; className?: string }) {
  const palette = useSyncExternalStore(subscribe, current, () => initialPalette);

  function choose(next: Palette) {
    document.documentElement.setAttribute("data-palette", next);
    saveLook(PALETTE_COOKIE, next);
  }

  return (
    <div role="radiogroup" aria-label="Colours" className={cn("flex h-9 items-center gap-0.5 rounded-full border border-line bg-surface p-1", className)}>
      {PALETTES.map((p) => {
        const on = palette === p.id;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={on}
            title={`${p.name} colours`}
            onClick={() => choose(p.id)}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-full px-2 text-[13px] transition-colors sm:px-2.5",
              on ? "bg-accent-soft font-medium text-ink" : "text-muted hover:text-ink",
            )}
          >
            <span aria-hidden className="size-3 rounded-full ring-1 ring-black/10" style={{ background: p.swatch }} />
            <span className="hidden sm:inline">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}
