import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Panel } from "@/components/ui/card";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { formatBytes, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Upload history" };

export function UploadStatus({ status }: { status: string }) {
  if (status === "done") return <Badge tone="fresh">Imported</Badge>;
  if (status === "failed") return <Badge tone="danger">Failed</Badge>;
  return <Badge tone="warn">Importing</Badge>;
}

export default async function UploadHistoryPage() {
  const uploads = await db.upload.findMany({
    orderBy: [{ dataDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    omit: { rawGzip: true, skipped: true, summary: true },
  });

  return (
    <div className="mx-auto max-w-[1360px]">
      <PageHeader
        title="Upload history"
        description="Every file you uploaded, by the day it's from (newest first), and what it added."
        actions={<Link href="/upload" className={buttonClass("primary")}>Upload JSON</Link>}
      />

      <Panel icon={History} color="sky" title="All uploads" description={`${formatNumber(uploads.length)} ${uploads.length === 1 ? "file" : "files"}`} className="mt-6" bodyClassName="px-0 pb-0 sm:px-0">
      <div className="overflow-x-auto border-t border-line">
        {uploads.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-medium">No uploads yet</p>
            <p className="mt-1 text-sm text-muted">Each daily file you upload is listed here with what it added.</p>
            <Link href="/upload" className={buttonClass("primary", "mt-4")}>Upload JSON</Link>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-raised text-left text-[13px] text-muted">
                <th className="px-6 py-3 font-medium">File</th>
                <th className="px-3 py-3 font-medium">File from</th>
                <th className="px-3 py-3 font-medium">Uploaded</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 text-right font-medium">Threads</th>
                <th className="px-3 py-3 text-right font-medium">New threads</th>
                <th className="px-3 py-3 text-right font-medium">New replies</th>
                <th className="px-6 py-3 text-right font-medium">Left out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {uploads.map((u) => (
                <tr key={u.id} className="relative hover:bg-raised">
                  <td className="max-w-[320px] px-6 py-3.5">
                    <Link href={`/uploads/${u.id}`} className="block truncate font-medium after:absolute after:inset-0 hover:text-accent" title={u.fileName}>
                      {u.fileName}
                    </Link>
                    <div className="text-xs text-faint">
                      {formatBytes(u.sizeBytes)}
                      {u.exportedAt ? `, exported ${formatDate(u.exportedAt)}` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap font-medium">{formatDate(u.dataDate, false)}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted">{formatDate(u.createdAt)}</td>
                  <td className="px-3 py-3"><UploadStatus status={u.status} /></td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatNumber(u.threadsTotal)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{u.threadsNew ? <span className="font-medium text-fresh">+{formatNumber(u.threadsNew)}</span> : <span className="text-faint">0</span>}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{u.postsNew ? <span className="font-medium text-fresh">+{formatNumber(u.postsNew)}</span> : <span className="text-faint">0</span>}</td>
                  <td className="px-6 py-3.5 text-right tabular-nums text-muted">{formatNumber(u.threadsSkipped)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      </Panel>
    </div>
  );
}
