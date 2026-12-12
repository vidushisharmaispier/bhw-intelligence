import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { cn } from "@/lib/utils";
import { PALETTE_COOKIE, SIDEBAR_COOKIE, THEME_COOKIE, readPalette } from "@/lib/look";

export const metadata: Metadata = {
  title: { default: "BHW Intelligence", template: "%s · BHW Intelligence" },
  description: "Daily BHW thread analysis and reply planning",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Light is the default; dark only if you picked it. Sky colours unless you picked Lagoon or Orange. The sidebar is shrunk to icons only if you chose that.
  const jar = await cookies();
  const dark = jar.get(THEME_COOKIE)?.value === "dark";
  const rail = jar.get(SIDEBAR_COOKIE)?.value === "rail";
  const palette = readPalette(jar.get(PALETTE_COOKIE)?.value);
  return (
    // suppressHydrationWarning: browser extensions often add their own attributes to <html>.
    <html lang="en" className={cn("h-full antialiased", dark && "dark", rail && "rail")} data-palette={palette} suppressHydrationWarning>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
