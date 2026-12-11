// Your look settings (light or dark, full or shrunk sidebar) are kept in cookies, so the server
// can draw the page the right way straight away, with no flash and no script in the page.

export const THEME_COOKIE = "theme"; // "light" | "dark" (dark when missing)
export const SIDEBAR_COOKIE = "sidebar"; // "rail" | "full" (full when missing)

/** Saves a look setting for a year. Runs in the browser. */
export function saveLook(name: typeof THEME_COOKIE | typeof SIDEBAR_COOKIE, value: string) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax${secure}`;
}
