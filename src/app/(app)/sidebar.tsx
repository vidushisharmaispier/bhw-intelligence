"use client";

// The app's frame: a sidebar with every page (it can shrink to icons) and a slim top bar with
// search and the theme switch. On phones the sidebar slides in from the menu button.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  BarChart3, Upload, Flame, Inbox, FolderTree, Users, CircleOff, MessageSquareReply, History, Settings, LogOut,
  Menu, X, PanelLeftClose, PanelLeftOpen, ChevronRight, Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/app/login/actions";
import { Brand, BrandMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { PaletteSwitch } from "@/components/palette-switch";
import type { Palette } from "@/lib/look";
import { SIDEBAR_COOKIE, saveLook } from "@/lib/look";

const GROUPS = [
  {
    name: "Daily",
    links: [
      { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
      { href: "/priority", label: "Priority", icon: Flame },
      { href: "/threads", label: "Threads", icon: Inbox },
      { href: "/replies", label: "Replies", icon: MessageSquareReply },
      { href: "/upload", label: "Upload", icon: Upload },
    ],
  },
  {
    name: "Setup",
    links: [
      { href: "/accounts", label: "Account strategy", icon: Users },
      { href: "/topics", label: "Category & topics", icon: FolderTree },
      { href: "/unmatched", label: "Unmatched services", icon: CircleOff },
      { href: "/uploads", label: "Upload history", icon: History },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

// Whether the sidebar is shrunk to icons lives on <html class="rail">, which the server sets from
// a cookie (see the root layout) so it never jumps.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const isRail = () => document.documentElement.classList.contains("rail");

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(href + "/");
}

/** Shown beside an icon when the sidebar is shrunk and you point at it. */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-primary-ink shadow-lg lg:rail:group-hover:block lg:rail:group-focus-visible:block"
    >
      {children}
    </span>
  );
}

const rowClass =
  "group relative flex h-10 items-center gap-3 rounded-full px-3.5 text-[14px] font-medium transition-colors lg:rail:justify-center lg:rail:px-0";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const isActive = useActive();
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      {GROUPS.map((group, i) => (
        <div key={group.name}>
          {i > 0 ? <div aria-hidden className="mx-auto mb-4 hidden h-px w-8 bg-line lg:rail:block" /> : null}
          <p className="mb-2 px-3.5 text-xs font-medium text-faint lg:rail:sr-only">{group.name}</p>
          <ul className="flex flex-col gap-1">
            {group.links.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(rowClass, active ? "bg-primary text-primary-ink" : "text-muted hover:bg-raised hover:text-ink")}
                  >
                    <Icon className="size-[18px] shrink-0" strokeWidth={1.9} />
                    <span className="truncate lg:rail:sr-only">{label}</span>
                    <Tip>{label}</Tip>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function LogoutRow({ email }: { email: string }) {
  return (
    <div className="border-t border-line p-3">
      <form action={logoutAction}>
        <button className={cn(rowClass, "w-full text-muted hover:bg-raised hover:text-ink")}>
          <LogOut className="size-[18px] shrink-0" strokeWidth={1.9} />
          <span className="lg:rail:sr-only">Log out</span>
          <Tip>Log out</Tip>
        </button>
      </form>
      <p className="truncate px-3.5 pt-1 text-xs text-faint lg:rail:hidden">{email}</p>
    </div>
  );
}

export function AppFrame({
  email, initialDark, initialPalette, initialRail, children,
}: { email: string; initialDark: boolean; initialPalette: Palette; initialRail: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isActive = useActive();
  const rail = useSyncExternalStore(subscribe, isRail, () => initialRail);
  const [drawer, setDrawer] = useState(false); // the phone menu

  const current = GROUPS.flatMap((g) => g.links.map((l) => ({ ...l, group: g.name }))).find((l) => isActive(l.href));

  function toggleRail() {
    const next = !rail;
    document.documentElement.classList.toggle("rail", next);
    saveLook(SIDEBAR_COOKIE, next ? "rail" : "full");
  }

  // Escape closes the phone menu.
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  function search(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    router.push(q ? `/threads?q=${encodeURIComponent(q)}` : "/threads");
  }

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="app-side fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-line bg-surface transition-[width] duration-200 lg:flex lg:rail:w-[76px]">
        <div className="flex h-16 shrink-0 items-center px-5 lg:rail:justify-center lg:rail:px-0">
          <Link href="/dashboard" aria-label="BHW Intelligence, go to Dashboard">
            <span className="lg:rail:hidden">
              <Brand />
            </span>
            <span className="hidden lg:rail:inline-flex">
              <BrandMark />
            </span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4 lg:rail:overflow-visible">
          <NavLinks />
        </div>
        <LogoutRow email={email} />
      </aside>

      {/* Phone menu: the same sidebar, sliding in */}
      {drawer ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/55" onClick={() => setDrawer(false)} />
          <div className="app-side absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col border-r border-line bg-surface">
            <div className="flex h-16 shrink-0 items-center justify-between px-4">
              <Brand />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawer(false)}
                className="flex size-9 items-center justify-center rounded-full border border-line text-muted hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <NavLinks onNavigate={() => setDrawer(false)} />
            </div>
            <LogoutRow email={email} />
          </div>
        </div>
      ) : null}

      <div className="relative transition-[padding] duration-200 lg:pl-[248px] lg:rail:pl-[76px]">
        {/* A soft tint behind the top of each page; only some palettes show it (see globals.css). */}
        <div aria-hidden className="page-wash" />
        {/* Top bar */}
        <header className="app-top sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink lg:hidden"
            >
              <Menu className="size-4" />
            </button>
            <button
              type="button"
              onClick={toggleRail}
              title={rail ? "Show the full sidebar" : "Shrink the sidebar to icons"}
              aria-label={rail ? "Show the full sidebar" : "Shrink the sidebar to icons"}
              className="hidden size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink lg:flex"
            >
              {rail ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>

            <Link href="/dashboard" className="sm:hidden" aria-label="BHW Intelligence, go to Dashboard">
              <BrandMark size={32} />
            </Link>
            <Link href="/dashboard" className="hidden sm:block lg:hidden" aria-label="BHW Intelligence, go to Dashboard">
              <Brand />
            </Link>

            {current ? (
              <p className="hidden items-center gap-1.5 text-[14px] lg:flex">
                <span className="text-faint">{current.group}</span>
                <ChevronRight className="size-3.5 text-faint" />
                <span className="font-medium">{current.label}</span>
              </p>
            ) : null}

            <div className="ml-auto flex items-center gap-2">
              {pathname !== "/threads" ? (
                <form onSubmit={search} role="search" className="relative hidden md:block">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
                  <input
                    name="q"
                    type="search"
                    aria-label="Search threads"
                    placeholder="Search threads"
                    className="h-9 w-64 rounded-full border border-line bg-surface pr-4 pl-10 text-[14px] text-ink placeholder:text-faint focus:border-accent focus:outline-none xl:w-80"
                  />
                </form>
              ) : null}
              <PaletteSwitch initialPalette={initialPalette} />
              <ThemeToggle compact initialDark={initialDark} />
            </div>
          </div>
        </header>

        <main className="relative mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
