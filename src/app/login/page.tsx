import type { Metadata } from "next";
import { FileUp, MessagesSquare, Sparkles } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Brand, BrandMark, BubblePattern } from "@/components/brand";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

/** What the app does, in the order you use it each day. On screen they light up one after another. */
const STEPS = [
  { icon: FileUp, title: "Upload the day's file", text: "Add the BHW JSON export once a day. Marketplace threads are left out." },
  { icon: Sparkles, title: "See what changed", text: "New threads and new replies since the last upload are marked for you." },
  { icon: MessagesSquare, title: "Read, then reply on BHW", text: "Open the full conversation here, then post your reply on BHW yourself." },
] as const;

export default async function LoginPage() {
  if (await getSession()) redirect("/threads");
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.15fr)_minmax(440px,1fr)]">
      <section className="relative hidden overflow-hidden bg-[linear-gradient(140deg,#0a2a25_0%,#0f766e_55%,#0e7490_100%)] px-12 py-10 text-white lg:flex">
        <div aria-hidden className="login-glow-a pointer-events-none absolute -top-40 -left-40 size-[520px] rounded-full bg-[radial-gradient(circle,rgb(52_211_153/0.28),transparent_65%)]" />
        <div aria-hidden className="login-glow-b pointer-events-none absolute -right-40 -bottom-48 size-[600px] rounded-full bg-[radial-gradient(circle,rgb(34_211_238/0.22),transparent_65%)]" />
        <BubblePattern className="pointer-events-none absolute -right-20 -bottom-20 hidden w-[520px] text-white/[0.08] 2xl:block" />
        <div className="relative mx-auto flex w-full max-w-[560px] flex-col">
          <Brand />

          <div className="my-auto py-12">
            <h2 className="text-[40px] leading-[1.08] font-bold tracking-[-0.03em] text-balance">
              Every BHW thread and reply from your daily uploads, in one place.
            </h2>
            <ol className="mt-10">
              {STEPS.map((step, i) => {
                const delay = { animationDelay: `${-((STEPS.length - i) % STEPS.length) * 3}s` };
                const Icon = step.icon;
                return (
                  <li key={step.title} className="relative flex gap-5 pb-8 last:pb-0">
                    {i < STEPS.length - 1 ? (
                      <span aria-hidden className="absolute top-12 bottom-1 left-[21px] w-0.5 overflow-hidden rounded-full bg-white/15">
                        <span className={`absolute inset-0 rounded-full bg-emerald-300 ${i === 0 ? "login-line-1" : "login-line-2"}`} />
                      </span>
                    ) : null}
                    <span style={delay} className="login-step-dot flex size-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white">
                      <Icon style={delay} className="login-step-icon size-5" strokeWidth={2} aria-hidden />
                    </span>
                    <div style={delay} className="login-step-text pt-1.5">
                      <p className="text-[16px] font-semibold text-white">{step.title}</p>
                      <p className="mt-1 max-w-[44ch] text-[14px] leading-relaxed text-emerald-50/75">{step.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <section className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <BrandMark />
            <span className="text-[16px] font-semibold tracking-[-0.01em]">BHW Intelligence</span>
          </div>
          <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em]">Sign in</h1>
          <p className="mt-1.5 text-[15px] text-muted">Use the email and password set for this app.</p>
          <div className="mt-8">
            <LoginForm />
          </div>
        </div>
      </section>
    </main>
  );
}
