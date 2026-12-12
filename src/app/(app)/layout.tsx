import { cookies } from "next/headers";
import { requireSession } from "@/lib/auth";
import { PALETTE_COOKIE, SIDEBAR_COOKIE, THEME_COOKIE, readPalette } from "@/lib/look";
import { AppFrame } from "./sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const jar = await cookies();
  return (
    <AppFrame
      email={session.email}
      initialDark={jar.get(THEME_COOKIE)?.value === "dark"}
      initialPalette={readPalette(jar.get(PALETTE_COOKIE)?.value)}
      initialRail={jar.get(SIDEBAR_COOKIE)?.value === "rail"}
    >
      {children}
    </AppFrame>
  );
}
