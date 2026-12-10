import { requireSession } from "@/lib/auth";
import { Sidebar } from "./sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  return (
    <div className="min-h-screen md:flex">
      <Sidebar email={session.email} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 md:px-10 md:py-9">{children}</main>
    </div>
  );
}
