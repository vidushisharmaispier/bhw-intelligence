"use client";

import { useActionState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkSlackNow, type SlackCheckState } from "@/modules/slack/actions";
import { cn } from "@/lib/utils";
import { longDay } from "@/lib/dates";

/** The Slack card's text (children), the "Check Slack now" button, and below them what the check found. */
export function SlackCheck({ children }: { children: React.ReactNode }) {
  const [state, action, pending] = useActionState<SlackCheckState, FormData>(checkSlackNow, null);
  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        {children}
        <form action={action} className="shrink-0">
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {pending ? "Checking Slack…" : "Check Slack now"}
          </Button>
        </form>
      </div>
      {pending ? <p className="mt-3 text-xs text-muted">Downloading and importing new files can take up to a minute.</p> : null}
      {state && !pending ? (
        <div role="status" className={cn("mt-4 rounded-xl px-4 py-3 text-[13px]", state.ok ? "bg-raised" : "bg-danger-soft text-danger")}>
          <p className="flex items-center gap-2 font-medium">
            {state.ok ? <CheckCircle2 className="size-4 text-fresh" /> : <AlertCircle className="size-4" />}
            {state.message}
          </p>
          {state.results?.length ? (
            <ul className="mt-2 space-y-1 text-muted">
              {state.results.map((r) => (
                <li key={r.fileName + r.day} className="flex flex-wrap gap-x-2">
                  <span className="font-medium text-ink">{longDay(r.day)}</span>
                  <span>{r.fileName}</span>
                  <span className={r.outcome === "failed" ? "text-danger" : r.outcome === "imported" ? "text-fresh" : ""}>{r.message}</span>
                  {r.summary && r.outcome !== "failed" ? (
                    <Link href={`/uploads/${r.summary.uploadId}`} className="underline underline-offset-2 hover:text-ink">Report</Link>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
