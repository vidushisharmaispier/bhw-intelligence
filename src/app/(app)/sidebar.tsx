"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, Upload, Flame, Inbox, FolderTree, Users, CircleOff, MessageSquareReply, History, Settings, LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/app/login/actions";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/priority", label: "Priority threads", icon: Flame },
  { href: "/threads", label: "Threads", icon: Inbox },
  { href: "/topics", label: "Category & topics", icon: FolderTree },
  { href: "/accounts", label: "Account strategy", icon: Users },
  { href: "/replies", label: "Reply manager", icon: MessageSquareReply },
  { href: "/unmatched", label: "Unmatched services", icon: CircleOff },
  { href: "/upload", label: "Upload JSON", icon: Upload },
  { href: "/uploads", label: "Upload history", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

const SIDEBAR_BG = "bg-[linear-gradient(180deg,#0a2a25_0%,#0a1d22_100%)]";

export function Sidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      {/* Phones: a slim top bar */}
      <header className={cn("sticky top-0 z-20 md:hidden", SIDEBAR_BG)}>
        <div className="flex items-center justify-between px-4 py-3">
          <Brand />
          <form action={logoutAction}>
            <button className="flex items-center gap-1.5 text-[13px] text-emerald-50/70 hover:text-white">
              <LogOut className="size-4" /> Log out
            </button>
          </form>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto px-3 pb-3">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium",
                isActive(href) ? "bg-[linear-gradient(90deg,#10b981,#0d9488)] text-white" : "text-emerald-50/70",
              )}
            >
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
      </header>

      {/* Desktop: a fixed sidebar */}
      <aside className={cn("sticky top-0 hidden h-screen w-64 shrink-0 flex-col md:flex", SIDEBAR_BG)}>
        <div className="px-5 pt-6 pb-8">
          <Brand />
        </div>

        <nav className="flex-1 overflow-y-auto px-4">
          <div className="space-y-1">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14.5px] transition-colors",
                    active
                      ? "bg-[linear-gradient(90deg,#10b981,#0d9488)] font-medium text-white shadow-[0_6px_20px_-8px_rgb(16_185_129/0.7)]"
                      : "text-emerald-50/70 hover:bg-white/5 hover:text-white",
                  )}
                >
                  <Icon className="size-[18px]" />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="space-y-2 px-4 pt-4 pb-5">
          <ThemeToggle />
          <form action={logoutAction}>
            <button className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-sm text-emerald-50/70 hover:bg-white/5 hover:text-white">
              <LogOut className="size-4" /> Log out
            </button>
          </form>
          <p className="px-3 pt-2 text-xs leading-relaxed text-emerald-100/35">
            Signed in as {email}. Data comes from your daily BHW exports.
          </p>
        </div>
      </aside>
    </>
  );
}
