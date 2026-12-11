"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileJson, UploadCloud, CheckCircle2, AlertCircle, X, Loader2, Circle } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, Figures, IconTile, StatCard } from "@/components/ui/card";
import { cn, formatBytes, formatDate, formatNumber } from "@/lib/utils";
import { fieldClass } from "@/components/ui/input";
import { dayString, longDay } from "@/lib/dates";

type Preview = {
  threads: number;
  posts: number;
  marketplace: number;
  categories: [string, number][];
  from: string | null;
  to: string | null;
  exportedAt: string | null;
};

type Summary = {
  uploadId: string;
  duplicate: boolean;
  threadsNew: number;
  threadsUpdated: number;
  threadsSkipped: number;
  marketplaceLeftOut: number;
  postsNew: number;
  durationMs: number;
};

type Phase = "idle" | "checking" | "ready" | "uploading" | "importing" | "done" | "error";

const MAX_BYTES = 50 * 1024 * 1024;
// Same label clean-up as the importer.
const LABEL_ALIASES: Record<string, string> = { "aking monmey": "Making Money", facebook: "Facebook" };

/** Reads the file in the browser to check it and show what's inside before importing. */
function previewExport(text: string): Preview {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.threads)) throw new Error('This isn\'t a BHW export: it has no "threads" list.');
  const cats = new Map<string, number>();
  let posts = 0;
  let marketplace = 0;
  let from: string | null = null;
  let to: string | null = null;
  for (const t of data.threads) {
    const raw = String(t?.main_category ?? "Unknown").trim() || "Unknown";
    const main = LABEL_ALIASES[raw.toLowerCase()] ?? raw;
    if (t?.is_marketplace === true || main.toLowerCase() === "the marketplace") {
      marketplace++;
      continue;
    }
    cats.set(main, (cats.get(main) ?? 0) + 1);
    posts += Array.isArray(t?.replies) ? t.replies.length : 0;
    const u = typeof t?.updated_at === "string" ? t.updated_at : null;
    if (u && !Number.isNaN(Date.parse(u))) {
      if (!from || u < from) from = u;
      if (!to || u > to) to = u;
    }
  }
  return {
    threads: data.threads.length - marketplace,
    posts,
    marketplace,
    categories: [...cats.entries()].sort((a, b) => b[1] - a[1]),
    from,
    to,
    exportedAt: typeof data.exported_at === "string" ? data.exported_at : null,
  };
}

/** The day a file is most likely from: its export date, else its newest thread activity, never after today. */
function guessDay(p: Preview) {
  const today = dayString(new Date());
  const from = p.exportedAt ?? p.to;
  const d = from && !Number.isNaN(Date.parse(from)) ? dayString(new Date(from)) : today;
  return d > today ? today : d;
}

/** What happens after "Import file", in order. The server doesn't report its own steps, so the last two share one wait. */
const IMPORT_STAGES = ["Uploading the file", "Saving threads and replies", "Sorting threads into topics and accounts"] as const;

/** A big loader with the import's stages, a timer and a note to keep the page open. */
function ImportProgress({ phase, progress, seconds }: { phase: "uploading" | "importing"; progress: number; seconds: number }) {
  const current = phase === "uploading" ? 0 : 1;
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center py-4 text-center">
      <span className="relative flex size-16 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-accent/15 motion-reduce:animate-none" />
        <span className="relative flex size-16 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Loader2 className="size-8 animate-spin motion-reduce:animate-none" />
        </span>
      </span>
      <p className="mt-4 text-[17px] font-semibold">
        {phase === "uploading" ? `Uploading… ${progress}%` : "Processing your file…"}
      </p>
      <p className="mt-1 text-[13px] text-muted">
        {seconds}s so far. Usually 5 to 30 seconds. Keep this page open until it finishes.
      </p>

      <div className="mt-4 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-raised">
        {phase === "uploading" ? (
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
        ) : (
          <div className="h-full w-1/3 animate-[slide_1.2s_ease-in-out_infinite] rounded-full bg-accent motion-reduce:w-full motion-reduce:animate-none" />
        )}
      </div>

      <ol className="mt-5 w-full max-w-sm space-y-2 text-left text-[13px]">
        {IMPORT_STAGES.map((label, i) => {
          const done = i < current;
          const active = i === current || (current === 1 && i === 2);
          return (
            <li key={label} className={cn("flex items-center gap-2.5", done || active ? "text-ink" : "text-faint")}>
              {done ? (
                <CheckCircle2 className="size-4 text-fresh" />
              ) : active ? (
                <Loader2 className="size-4 animate-spin text-accent motion-reduce:animate-none" />
              ) : (
                <Circle className="size-4" />
              )}
              {label}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

async function gzip(file: File) {
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  return new Blob([await new Response(stream).arrayBuffer()]);
}

const STEPS = ["Choose file", "Check contents", "Import"] as const;

export function UploadForm() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [day, setDay] = useState(""); // the day the file is from
  const [seconds, setSeconds] = useState(0); // time since "Import file" was clicked
  const today = dayString(new Date());

  const busy = phase === "uploading" || phase === "importing" || phase === "checking";
  const sending = phase === "uploading" || phase === "importing";

  // While a file is being sent and saved: count the seconds, and warn before leaving the page.
  useEffect(() => {
    if (!sending) return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [sending]);
  const step = phase === "idle" || phase === "error" ? (preview ? 1 : 0) : phase === "checking" || phase === "ready" ? 1 : 2;

  function reset() {
    setFile(null);
    setPreview(null);
    setSummary(null);
    setMessage(null);
    setPhase("idle");
  }

  function fail(text: string) {
    setMessage(text);
    setPhase("error");
  }

  async function choose(f: File | undefined | null) {
    setSummary(null);
    setMessage(null);
    setPreview(null);
    if (!f) return;
    setFile(f);
    if (!f.name.toLowerCase().endsWith(".json")) return fail("Choose a .json file.");
    if (f.size > MAX_BYTES) return fail("This file is larger than 50 MB.");
    setPhase("checking");
    try {
      const p = previewExport(await f.text());
      setPreview(p);
      setDay(guessDay(p));
      setPhase("ready");
    } catch (e) {
      fail(e instanceof SyntaxError ? "This file isn't valid JSON. Check that it's the BHW export." : (e as Error).message);
    }
  }

  async function upload() {
    if (!file) return;
    setPhase("uploading");
    setProgress(0);
    setSeconds(0);
    setMessage(null);
    try {
      const body = await gzip(file);
      const result = await new Promise<{ status: number; json: { summary?: Summary; error?: { message: string } } }>(
        (resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/uploads");
          xhr.setRequestHeader("content-type", "application/octet-stream");
          xhr.setRequestHeader("x-gzip", "1");
          xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
          if (day && day !== today) xhr.setRequestHeader("x-file-day", day);
          xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
          xhr.upload.onload = () => setPhase("importing");
          xhr.onload = () => {
            try {
              resolve({ status: xhr.status, json: JSON.parse(xhr.responseText) });
            } catch {
              reject(new Error(`The server answered with an error (${xhr.status}). Try again.`));
            }
          };
          xhr.onerror = () => reject(new Error("The upload didn't reach the server. Check your connection and try again."));
          xhr.send(body);
        },
      );
      if (result.status === 401) return fail("You were signed out. Sign in again, then upload the file.");
      if (!result.json.summary) return fail(result.json.error?.message ?? "The import failed. Try again.");
      setSummary(result.json.summary);
      setPhase("done");
    } catch (e) {
      fail((e as Error).message);
    }
  }

  const maxCat = preview?.categories[0]?.[1] ?? 1;

  return (
    <div className="mt-7 space-y-4">
      {/* The three steps of an upload */}
      <ol className="flex items-center gap-2 text-[13px]">
        {STEPS.map((label, i) => {
          const done = phase === "done" || i < step;
          const current = i === step && phase !== "done";
          return (
            <li key={label} className="flex items-center gap-2">
              {i > 0 ? <span aria-hidden className={cn("h-px w-6 sm:w-10", done || current ? "bg-accent" : "bg-line-strong")} /> : null}
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                  done ? "bg-accent text-accent-ink" : current ? "bg-accent-soft text-accent ring-1 ring-accent/40" : "bg-raised text-faint ring-1 ring-line",
                )}
              >
                {done ? <CheckCircle2 className="size-3.5" /> : i + 1}
              </span>
              <span className={cn(current ? "font-medium text-ink" : done ? "text-ink" : "text-faint")}>{label}</span>
            </li>
          );
        })}
      </ol>

      {!file || phase === "error" && !preview ? (
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!busy) choose(e.dataTransfer.files?.[0]);
          }}
          onClick={() => !busy && inputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors",
            dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-surface hover:border-accent/60",
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-ink">
            <UploadCloud className="size-7" />
          </span>
          <p className="mt-5 text-[17px] font-semibold">Drop the BHW export here</p>
          <p className="mt-1 text-[13px] text-muted">or click to choose a .json file, up to 50 MB</p>
        </div>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {phase === "checking" ? (
        <Card className="flex flex-col items-center px-6 py-14 text-center" role="status" aria-live="polite">
          <Loader2 className="size-9 animate-spin text-accent motion-reduce:animate-none" />
          <p className="mt-4 text-[17px] font-semibold">Reading {file?.name ?? "the file"}…</p>
          <p className="mt-1 text-[13px] text-muted">{"Checking it's a BHW export and counting what's inside. Large files take a few seconds."}</p>
        </Card>
      ) : null}

      {phase === "error" && message ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl bg-danger-soft px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{message}</span>
          {preview ? <Button variant="ghost" size="sm" onClick={upload}>Try again</Button> : null}
        </div>
      ) : null}

      {file && preview && phase !== "done" ? (
        <Card>
          <div className="flex items-center gap-3.5 border-b border-line px-6 py-5">
            <IconTile icon={FileJson} color="teal" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{file.name}</div>
              <div className="text-xs text-faint">
                {formatBytes(file.size)}
                {preview.exportedAt ? `, exported ${formatDate(preview.exportedAt)}` : ""}
              </div>
            </div>
            {!busy ? (
              <button onClick={reset} className="rounded-md p-1.5 text-faint hover:bg-raised hover:text-ink" aria-label="Choose a different file">
                <X className="size-4" />
              </button>
            ) : null}
          </div>

          <div className="px-6 py-5">
            <Figures
              items={[
                { label: "Threads", value: formatNumber(preview.threads) },
                { label: "Posts", value: formatNumber(preview.posts) },
                { label: "Marketplace, left out", value: formatNumber(preview.marketplace) },
              ]}
            />
            <p className="mt-3 text-[13px] text-muted">
              Thread activity from {formatDate(preview.from)} to {formatDate(preview.to)}
            </p>

            <div className="mt-4 space-y-1.5">
              {preview.categories.map(([name, n]) => (
                <div key={name} className="grid grid-cols-[minmax(0,180px)_1fr_40px] items-center gap-3 text-[13px]">
                  <span className="truncate text-muted">{name}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${(n / maxCat) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{formatNumber(n)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-line px-6 py-5">
            {phase === "uploading" || phase === "importing" ? (
              <ImportProgress phase={phase} progress={progress} seconds={seconds} />
            ) : (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <label htmlFor="file-day" className="text-[13px] font-medium">This file is from</label>
                  <input
                    id="file-day"
                    type="date"
                    value={day}
                    max={today}
                    min="2020-01-01"
                    required
                    onChange={(e) => setDay(e.target.value)}
                    className={cn(fieldClass, "mt-1.5 block w-48 rounded-full px-4 [color-scheme:light] dark:[color-scheme:dark]")}
                  />
                  <p className="mt-1.5 max-w-md text-xs text-muted">
                    {day && day < today
                      ? `An older file: its new threads and replies count for ${longDay(day)}, and it won't replace anything newer.`
                      : "Picked from the file. Change it if you're uploading an older file late."}
                  </p>
                </div>
                <Button onClick={upload} disabled={phase !== "ready" || !day || day > today}>Import file</Button>
              </div>
            )}
          </div>
        </Card>
      ) : null}

      {phase === "done" && summary ? (
        <div className="space-y-4">
          <Card className="px-6 py-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-6 text-fresh" />
              <h2 className="text-[17px] font-semibold">
                {summary.duplicate ? "This file was already imported, so nothing changed" : `Imported in ${(summary.durationMs / 1000).toFixed(1)} seconds`}
              </h2>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/threads?fresh=1" className={buttonClass("primary")}>See what&apos;s new</Link>
              <Link href={`/uploads/${summary.uploadId}`} className={buttonClass("secondary")}>Upload report</Link>
              <Button variant="ghost" onClick={reset}>Upload another file</Button>
            </div>
          </Card>
          {!summary.duplicate ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <StatCard label="New threads" value={formatNumber(summary.threadsNew)} hint="Saved for the first time" />
              <StatCard label="New replies" value={formatNumber(summary.postsNew)} hint="Added to threads" />
              <StatCard label="Threads updated" value={formatNumber(summary.threadsUpdated)} hint="Already saved, with changes" />
              <StatCard
                label="Left out"
                value={formatNumber(summary.threadsSkipped)}
                hint={summary.marketplaceLeftOut ? `${summary.marketplaceLeftOut} from the marketplace` : "Listed in the upload report"}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
