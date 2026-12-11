import { requireSession } from "@/lib/auth";
import { AppFrame } from "./sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  return <AppFrame email={session.email}>{children}</AppFrame>;
}
