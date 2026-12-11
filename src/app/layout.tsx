import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "BHW Intelligence", template: "%s · BHW Intelligence" },
  description: "Daily BHW thread analysis and reply planning",
  robots: { index: false, follow: false },
};

// Dark is the default. Applied before the page paints, so it never flashes white; light only if you picked it.
// The same goes for the sidebar: shrunk to icons only if you chose that.
const themeScript = `try{var d=document.documentElement;if(localStorage.getItem("theme")!=="light")d.classList.add("dark");if(localStorage.getItem("sidebar")==="rail")d.classList.add("rail")}catch(e){document.documentElement.classList.add("dark")}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
