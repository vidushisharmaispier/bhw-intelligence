// Your look settings (light or dark, Sky, Lagoon or Orange colours, full or shrunk sidebar) are kept in cookies, so the server
// can draw the page the right way straight away, with no flash and no script in the page.

export const THEME_COOKIE = "theme"; // "light" | "dark" (light when missing)
export const SIDEBAR_COOKIE = "sidebar"; // "rail" | "full" (full when missing)
export const PALETTE_COOKIE = "palette"; // "sky" | "lagoon" | "orange" (sky when missing)

export type Palette = "sky" | "lagoon" | "orange";
export const PALETTES: { id: Palette; name: string; swatch: string }[] = [
  { id: "sky", name: "Sky", swatch: "#5aa7e6" },
  { id: "lagoon", name: "Lagoon", swatch: "#0f4c5c" },
  { id: "orange", name: "Orange", swatch: "#e8631c" },
];
export const readPalette = (value: string | undefined): Palette =>
  value === "lagoon" ? "lagoon" : value === "orange" || value === "gold" ? "orange" : "sky";

/** Saves a look setting for a year. Runs in the browser. */
export function saveLook(name: typeof THEME_COOKIE | typeof SIDEBAR_COOKIE | typeof PALETTE_COOKIE, value: string) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax${secure}`;
}
