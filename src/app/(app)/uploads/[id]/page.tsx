import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, PieChart, Ban } from "lucide-react";
import { db } from "@/lib/db";
import { Panel, StatCard } from "@/components/ui/card";
import { formatBytes, formatDate, formatNumber } from "@/lib/utils";
import { UploadStatus } from "../page";

export const metadata: Metadata = { title: "Upload report" };

type Skipped = { position: number; reason: string };
type Summary = { categories?: Record<string, number>; dateFrom?: string | null; dateTo?: string | null; marketplaceLeftOut?: number; postsInFile?: number; durationMs?: number };

export default async function UploadReportPage({ params }: PageProps<"/uploads/[id]">) {
  const { id } = await params;
  const upload = await db.upload.findUnique({ where: { id }, omit: { rawGzip: true } });
  if (!upload) notFound();
  const summary = (upload.summary ?? {}) as Summary;
  const skipped = (upload.skipped ?? []) as Skipped[];
  const categories = Object.entries(summary.categories ?? {}).sort((a, b) => b[1] - a[1]);
  const maxCat = categories[0]?.[1] ?? 1;

  return (
    <div className="mx-auto max-w-[960px]">
      <Link href="/uploads" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ChevronLeft className="size-4" /> Upload history
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 text-[24px] leading-tight font-bold tracking-[-0.02em] break-all">{upload.fileName}</h1>
        <UploadStatus status={upload.status} />
      </div>
      <p className="mt-1 text-sm text-muted">
        Uploaded {formatDate(upload.createdAt)}, {formatBytes(upload.sizeBytes)}
        {upload.exportedAt ? `, exported ${formatDate(upload.exportedAt)}` : ""}
        {summary.durationMs ? `, imported in ${(summary.durationMs / 1000).toFixed(1)} seconds` : ""}.
      </p>
      {upload.error ? <div className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-[13px] text-danger">{upload.error}</div> : null}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard color="emerald" label="New threads" value={formatNumber(upload.threadsNew)} hint={`of ${formatNumber(upload.threadsTotal)} in the file`} />
        <StatCard color="amber" label="New replies" value={formatNumber(upload.postsNew)} hint={summary.postsInFile ? `of ${formatNumber(summary.postsInFile)} posts in the file` : undefined} />
        <StatCard color="sky" label="Threads updated" value={formatNumber(upload.threadsUpdated)} hint={`${formatNumber(upload.threadsUnchanged)} unchanged`} />
        <StatCard color="rose" label="Left out" value={formatNumber(upload.threadsSkipped)} hint={summary.marketplaceLeftOut ? `${summary.marketplaceLeftOut} from the marketplace` : "Bad or duplicate records"} />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Panel icon={PieChart} color="teal" title="Threads by category" description={`Activity from ${formatDate(summary.dateFrom)} to ${formatDate(summary.dateTo)}`}>
          <div className="space-y-2.5">
            {categories.map(([name, n]) => (
              <Link key={name} href={`/threads?category=${encodeURIComponent(name)}`} className="group grid grid-cols-[minmax(0,170px)_1fr_40px] items-center gap-3 text-[13px]">
                <span className="truncate text-muted group-hover:text-accent">{name}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-raised">
                  <span className="block h-full rounded-full bg-[linear-gradient(90deg,#34d399,#0d9488)]" style={{ width: `${(n / maxCat) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{formatNumber(n)}</span>
              </Link>
            ))}
          </div>
        </Panel>
        <Panel icon={Ban} color="rose" title="Left out of the import" description="Records the importer skipped, and why">
          {skipped.length === 0 ? (
            <p className="text-sm text-muted">Nothing. Every thread in the file was imported.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {skipped.map((s, i) => (
                <li key={i} className="py-2.5 text-[13px]">
                  <span className="text-faint">Thread {s.position + 1} in the file:</span> <span className="text-ink/90">{s.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
