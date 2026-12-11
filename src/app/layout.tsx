import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SIDEBAR_COOKIE, THEME_COOKIE } from "@/lib/look";

export const metadata: Metadata = {
  title: { default: "BHW Intelligence", template: "%s · BHW Intelligence" },
  description: "Daily BHW thread analysis and reply planning",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Dark is the default; light only if you picked it. The sidebar is shrunk to icons only if you chose that.
  const jar = await cookies();
  const dark = jar.get(THEME_COOKIE)?.value !== "light";
  const rail = jar.get(SIDEBAR_COOKIE)?.value === "rail";
  return (
    // suppressHydrationWarning: browser extensions often add their own attributes to <html>.
    <html lang="en" className={cn("h-full antialiased", dark && "dark", rail && "rail")} suppressHydrationWarning>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
