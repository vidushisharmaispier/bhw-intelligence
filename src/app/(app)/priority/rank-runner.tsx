"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, AlertCircle, CheckCircle2 } from "lucide-react";
import { rankBatchAction } from "@/modules/workflow/actions";
import { Button } from "@/components/ui/button";

/** Sends waiting threads to the AI a few at a time, until none are left or the day's limit is reached. */
export function RankRunner({ waiting: initialWaiting, left: initialLeft, limit, configured }: { waiting: number; left: number; limit: number; configured: boolean }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [, startTransition] = useTransition();
  const [ranked, setRanked] = useState(0);
  const [waiting, setWaiting] = useState(initialWaiting);
  const [left, setLeft] = useState(initialLeft);
  const [error, setError] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  async function run() {
    setRunning(true);
    setError(null);
    setFailures([]);
    setFinished(false);
    let total = 0;
    for (;;) {
      const r = await rankBatchAction();
      if (r.error) {
        setError(r.error);
        setLeft(r.left);
        break;
      }
      total += r.done;
      setRanked(total);
      setWaiting(r.waiting);
      setLeft(r.left);
      if (r.failed.length) setFailures((f) => [...f, ...r.failed.map((x) => `${x.title}: ${x.error}`)]);
      if (r.waiting === 0 || r.done === 0 || r.left <= 0) break;
    }
    setRunning(false);
    setFinished(true);
    startTransition(() => router.refresh());
  }

  if (!configured) {
    return (
      <div className="flex gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-5 py-4 text-[14px] text-warn">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <span>
          Add your OpenAI key to start ranking: put <code className="font-mono text-[13px]">OPENAI_API_KEY=&quot;...&quot;</code> in your
          .env file (and in Vercel), then restart the app.
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-panel sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          {running ? (
            <p className="flex items-center gap-2 text-[15px] font-medium">
              <Loader2 className="size-4 animate-spin text-accent" />
              Ranking… {ranked} done{waiting > 0 ? `, ${waiting} to go` : ""}
            </p>
          ) : waiting > 0 ? (
            <p className="text-[15px] font-medium">
              {waiting} {waiting === 1 ? "thread is" : "threads are"} waiting to be ranked
            </p>
          ) : (
            <p className="flex items-center gap-2 text-[15px] font-medium">
              <CheckCircle2 className="size-4 text-fresh" /> Every matching thread is ranked
            </p>
          )}
          <p className="mt-0.5 text-[13px] text-muted">
            Threads that fit a service or ask to hire are read by the AI. {left} of {limit} AI calls left today.
          </p>
        </div>
        {waiting > 0 ? (
          <Button onClick={run} disabled={running || left <= 0}>
            {running ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {running ? "Ranking…" : "Rank them now"}
          </Button>
        ) : null}
      </div>
      {finished && !error ? <p className="mt-3 text-[13px] text-fresh">Ranked {ranked} {ranked === 1 ? "thread" : "threads"}.</p> : null}
      {error ? (
        <p role="alert" className="mt-3 flex items-start gap-1.5 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {error}
        </p>
      ) : null}
      {failures.length ? (
        <details className="mt-2 text-[13px] text-danger">
          <summary className="cursor-pointer">{failures.length} could not be ranked</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {failures.slice(0, 10).map((f) => <li key={f}>{f}</li>)}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
