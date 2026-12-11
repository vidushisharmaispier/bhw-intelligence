import "server-only";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { db } from "@/lib/db";
import { fileMoment } from "@/lib/dates";
import { sortPendingThreads } from "@/modules/matching/match";
import { Prisma } from "@/generated/prisma/client";
import {
  ExportSchema,
  MARKETPLACE_REASON,
  isSkipped,
  normalizeThread,
  type NormalizedThread,
  type Skipped,
} from "./normalize";

export class ImportError extends Error {}

export type ImportSummary = {
  uploadId: string;
  duplicate: boolean;
  fileName: string;
  threadsTotal: number;
  threadsNew: number;
  threadsUpdated: number;
  threadsUnchanged: number;
  threadsSkipped: number;
  marketplaceLeftOut: number;
  postsNew: number;
  postsInFile: number;
  categories: Record<string, number>;
  dateFrom: string | null;
  dateTo: string | null;
  durationMs: number;
};

function chunk<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/**
 * Imports one BHW export. Safe to run any number of times on any file:
 * - threads are matched on BHW's thread number, posts on BHW's post number;
 * - nothing is deleted because it is missing from a file;
 * - an older file never overwrites newer thread details.
 */
export async function importExport(input: {
  fileName: string;
  jsonText: string;
  /** The day the file is from ("2026-12-08"), when it is uploaded late. Leave out for today's file. */
  forDay?: string;
}): Promise<ImportSummary> {
  const started = Date.now();
  const fileHash = createHash("sha256").update(input.jsonText).digest("hex");

  const existingUpload = await db.upload.findUnique({ where: { fileHash } });
  if (existingUpload && existingUpload.status !== "failed") {
    const s = (existingUpload.summary ?? {}) as Partial<ImportSummary>;
    return {
      ...(s as ImportSummary),
      uploadId: existingUpload.id,
      duplicate: true,
      fileName: existingUpload.fileName,
    };
  }
  // A failed earlier attempt of the same file is cleared and imported again.
  if (existingUpload) await db.upload.delete({ where: { id: existingUpload.id } });

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(input.jsonText);
  } catch {
    throw new ImportError("This file is not valid JSON.");
  }
  const parsed = ExportSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new ImportError('This doesn\'t look like a BHW export: it needs a "threads" list.');
  }
  const exportData = parsed.data;
  const exportedAt = exportData.exported_at ? new Date(exportData.exported_at) : null;
  const dataDate = fileMoment(input.forDay, exportedAt && !Number.isNaN(exportedAt.getTime()) ? exportedAt : null);

  const upload = await db.upload.create({
    data: {
      fileName: input.fileName,
      fileHash,
      sizeBytes: Buffer.byteLength(input.jsonText),
      exportedAt: exportData.exported_at ? new Date(exportData.exported_at) : null,
      dataDate,
      windowHours: exportData.window_hours ?? null,
      threadsTotal: exportData.threads.length,
      rawGzip: new Uint8Array(gzipSync(input.jsonText)),
    },
  });

  try {
    // ---------- 1. Check and clean every thread ----------
    const skipped: Skipped[] = [];
    const byBhwId = new Map<string, NormalizedThread>();
    exportData.threads.forEach((raw, position) => {
      const result = normalizeThread(raw, position);
      if (isSkipped(result)) {
        skipped.push(result);
        return;
      }
      const prev = byBhwId.get(result.bhwId);
      if (prev) {
        // The same thread twice in one file: keep the most recent copy.
        const keepNew = (result.lastActivityAt?.getTime() ?? 0) >= (prev.lastActivityAt?.getTime() ?? 0);
        skipped.push({ position: keepNew ? prev.position : position, reason: "Same thread appears twice in this file" });
        if (keepNew) byBhwId.set(result.bhwId, result);
        return;
      }
      byBhwId.set(result.bhwId, result);
    });
    const threads = [...byBhwId.values()];

    // ---------- 2. What do we already have? ----------
    const existing = new Map<
      string,
      { id: string; lastActivityAt: Date | null; textDownloaded: boolean; title: string; bhwReplyCount: number }
    >();
    for (const ids of chunk(threads.map((t) => t.bhwId), 1000)) {
      const rows = await db.thread.findMany({
        where: { bhwId: { in: ids } },
        select: { id: true, bhwId: true, lastActivityAt: true, textDownloaded: true, title: true, bhwReplyCount: true },
      });
      for (const r of rows) existing.set(r.bhwId, r);
    }

    // ---------- 3. Create new threads ----------
    const threadIdByBhwId = new Map<string, string>();
    for (const [bhwId, row] of existing) threadIdByBhwId.set(bhwId, row.id);
    const newThreads = threads.filter((t) => !existing.has(t.bhwId));
    for (const part of chunk(newThreads, 500)) {
      const created = await db.thread.createManyAndReturn({
        data: part.map((t) => ({
          bhwId: t.bhwId,
          sourceId: t.sourceId,
          url: t.url,
          title: t.title,
          author: t.author,
          forumCategory: t.forumCategory,
          forumSection: t.forumSection,
          isMarketplace: t.isMarketplace,
          startedAt: t.startedAt,
          lastActivityAt: t.lastActivityAt,
          bhwReplyCount: t.bhwReplyCount,
          repliesTruncated: t.repliesTruncated,
          textDownloaded: t.hasText,
          firstSeenAt: dataDate,
        })),
        select: { id: true, bhwId: true },
        skipDuplicates: true,
      });
      for (const c of created) threadIdByBhwId.set(c.bhwId, c.id);
    }
    // A thread that a later file brought in first, but that is already in this older file, was first seen on this file's day.
    const knownIds = threads.filter((t) => existing.has(t.bhwId)).map((t) => existing.get(t.bhwId)!.id);
    for (const ids of chunk(knownIds, 1000)) {
      await db.thread.updateMany({ where: { id: { in: ids }, firstSeenAt: { gt: dataDate } }, data: { firstSeenAt: dataDate } });
    }

    // ---------- 4. Posts: add new ones, update edited ones ----------
    const allPostIds = threads.flatMap((t) => t.posts.map((p) => p.bhwId));
    const knownPosts = new Map<string, { contentHash: string; threadId: string }>();
    for (const ids of chunk(allPostIds, 2000)) {
      const rows = await db.post.findMany({
        where: { bhwId: { in: ids } },
        select: { bhwId: true, contentHash: true, threadId: true },
      });
      for (const r of rows) knownPosts.set(r.bhwId, r);
    }

    // A file is "newer" for a thread when its last-activity date is the same or later than what we hold.
    const isNewerFile = (t: NormalizedThread) => {
      const old = existing.get(t.bhwId);
      return !old || !old.lastActivityAt || !t.lastActivityAt || t.lastActivityAt >= old.lastActivityAt;
    };

    const postsToCreate: Prisma.PostCreateManyInput[] = [];
    const postsToEdit: { bhwId: string; content: string; contentHash: string; mentions: string[] }[] = [];
    const newPostsByThread = new Map<string, number>();
    const editedByThread = new Map<string, number>();
    const openingEdited = new Set<string>(); // threads whose first post text changed
    for (const t of threads) {
      const threadId = threadIdByBhwId.get(t.bhwId);
      if (!threadId) continue;
      for (const p of t.posts) {
        const known = knownPosts.get(p.bhwId);
        if (!known) {
          postsToCreate.push({
            bhwId: p.bhwId,
            threadId,
            author: p.author,
            content: p.content,
            postedAt: p.postedAt,
            isOpeningPost: p.isOpeningPost,
            mentions: p.mentions,
            contentHash: p.contentHash,
          });
          newPostsByThread.set(t.bhwId, (newPostsByThread.get(t.bhwId) ?? 0) + 1);
        } else if (
          known.threadId === threadId &&
          known.contentHash !== p.contentHash &&
          p.content.trim() &&
          isNewerFile(t) // an older file never puts back old text
        ) {
          postsToEdit.push({ bhwId: p.bhwId, content: p.content, contentHash: p.contentHash, mentions: p.mentions });
          editedByThread.set(t.bhwId, (editedByThread.get(t.bhwId) ?? 0) + 1);
          if (p.isOpeningPost) openingEdited.add(t.bhwId);
        }
      }
    }
    let postsNew = 0;
    for (const part of chunk(postsToCreate, 1000)) {
      const res = await db.post.createMany({ data: part, skipDuplicates: true });
      postsNew += res.count;
    }
    for (const p of postsToEdit) {
      await db.post.update({
        where: { bhwId: p.bhwId },
        data: { content: p.content, contentHash: p.contentHash, mentions: p.mentions },
      });
    }

    // ---------- 5. Update threads we already had (one query) ----------
    let threadsUpdated = 0;
    let threadsUnchanged = 0;
    const updateRows = [];
    for (const t of threads) {
      const old = existing.get(t.bhwId);
      if (!old) continue;
      const newer = isNewerFile(t);
      const addText = !old.textDownloaded && t.hasText;
      const newPosts = newPostsByThread.get(t.bhwId) ?? 0;
      const edited = editedByThread.get(t.bhwId) ?? 0;
      const detailsChanged =
        newer &&
        (t.title !== old.title ||
          t.bhwReplyCount !== old.bhwReplyCount ||
          (t.lastActivityAt?.getTime() ?? 0) !== (old.lastActivityAt?.getTime() ?? 0));
      if (newPosts || edited || addText || detailsChanged) threadsUpdated++;
      else threadsUnchanged++;
      updateRows.push({
        id: old.id,
        newer,
        title: t.title,
        url: t.url,
        author: t.author,
        forumCategory: t.forumCategory,
        forumSection: t.forumSection,
        isMarketplace: t.isMarketplace,
        sourceId: t.sourceId,
        bhwReplyCount: t.bhwReplyCount,
        repliesTruncated: t.repliesTruncated,
        lastActivityAt: iso(t.lastActivityAt),
        addText,
        startedAt: iso(t.startedAt),
        needsAnalysis: newPosts > 0 || edited > 0 || addText,
        // Sort into a topic and account again when the title or the first post changed.
        rematch: addText || (newer && t.title !== old.title) || openingEdited.has(t.bhwId),
      });
    }
    for (const part of chunk(updateRows, 500)) {
      await db.$executeRaw`
        UPDATE "Thread" AS t SET
          "title"            = CASE WHEN r.newer THEN r.title ELSE t."title" END,
          "url"              = CASE WHEN r.newer THEN r.url ELSE t."url" END,
          "author"           = CASE WHEN r.newer THEN r.author ELSE t."author" END,
          "forumCategory"    = CASE WHEN r.newer THEN r."forumCategory" ELSE t."forumCategory" END,
          "forumSection"     = CASE WHEN r.newer THEN r."forumSection" ELSE t."forumSection" END,
          "isMarketplace"    = CASE WHEN r.newer THEN r."isMarketplace" ELSE t."isMarketplace" END,
          "sourceId"         = CASE WHEN r.newer THEN COALESCE(r."sourceId", t."sourceId") ELSE t."sourceId" END,
          "bhwReplyCount"    = CASE WHEN r.newer THEN r."bhwReplyCount" ELSE t."bhwReplyCount" END,
          "repliesTruncated" = CASE WHEN r.newer THEN r."repliesTruncated" ELSE t."repliesTruncated" END,
          "lastActivityAt"   = CASE WHEN r.newer THEN COALESCE(r."lastActivityAt" AT TIME ZONE 'UTC', t."lastActivityAt") ELSE t."lastActivityAt" END,
          "textDownloaded"   = t."textDownloaded" OR r."addText",
          "startedAt"        = CASE WHEN r."addText" THEN COALESCE(r."startedAt" AT TIME ZONE 'UTC', t."startedAt") ELSE t."startedAt" END,
          "needsAnalysis"    = t."needsAnalysis" OR r."needsAnalysis",
          "matchedAt"        = CASE WHEN r.rematch THEN NULL ELSE t."matchedAt" END,
          "updatedAt"        = now() AT TIME ZONE 'UTC'
        FROM jsonb_to_recordset(${JSON.stringify(part)}::jsonb) AS r(
          id text, newer boolean, title text, url text, author text, "forumCategory" text, "forumSection" text,
          "isMarketplace" boolean, "sourceId" text, "bhwReplyCount" int, "repliesTruncated" boolean,
          "lastActivityAt" timestamptz, "addText" boolean, "startedAt" timestamptz, "needsAnalysis" boolean,
          rematch boolean
        )
        WHERE t.id = r.id`;
    }

    // ---------- 6. Recount posts held per thread ----------
    const touchedIds = threads.map((t) => threadIdByBhwId.get(t.bhwId)).filter((x): x is string => Boolean(x));
    for (const ids of chunk(touchedIds, 1000)) {
      await db.$executeRaw`
        UPDATE "Thread" AS t SET "postCount" = c.n
        FROM (SELECT "threadId", count(*)::int AS n FROM "Post" WHERE "threadId" = ANY(${ids}::text[]) GROUP BY 1) AS c
        WHERE t.id = c."threadId"`;
    }

    // ---------- 7. Daily history: what this file said about each thread ----------
    for (const part of chunk(threads, 1000)) {
      await db.threadDaily.createMany({
        data: part
          .filter((t) => threadIdByBhwId.has(t.bhwId))
          .map((t) => ({
            threadId: threadIdByBhwId.get(t.bhwId)!,
            uploadId: upload.id,
            bhwReplyCount: t.bhwReplyCount,
            postsInFile: t.posts.length,
            newPosts: newPostsByThread.get(t.bhwId) ?? 0,
            lastActivityAt: t.lastActivityAt,
            syncStatus: t.syncStatus,
          })),
        skipDuplicates: true,
      });
    }

    // ---------- 8. Totals ----------
    const categories: Record<string, number> = {};
    let dateFrom: Date | null = null;
    let dateTo: Date | null = null;
    for (const t of threads) {
      categories[t.forumCategory] = (categories[t.forumCategory] ?? 0) + 1;
      if (t.lastActivityAt) {
        if (!dateFrom || t.lastActivityAt < dateFrom) dateFrom = t.lastActivityAt;
        if (!dateTo || t.lastActivityAt > dateTo) dateTo = t.lastActivityAt;
      }
    }
    const marketplaceLeftOut = skipped.filter((s) => s.reason === MARKETPLACE_REASON).length;
    const summary: ImportSummary = {
      uploadId: upload.id,
      duplicate: false,
      fileName: input.fileName,
      threadsTotal: exportData.threads.length,
      threadsNew: newThreads.length,
      threadsUpdated,
      threadsUnchanged,
      threadsSkipped: skipped.length,
      marketplaceLeftOut,
      postsNew,
      postsInFile: allPostIds.length,
      categories,
      dateFrom: iso(dateFrom),
      dateTo: iso(dateTo),
      durationMs: Date.now() - started,
    };

    await db.upload.update({
      where: { id: upload.id },
      data: {
        status: "done",
        threadsNew: summary.threadsNew,
        threadsUpdated,
        threadsUnchanged,
        threadsSkipped: skipped.length,
        postsNew,
        skipped: skipped.sort((a, b) => a.position - b.position),
        summary,
        finishedAt: new Date(),
      },
    });
    await db.activity.create({ data: { action: "upload_imported", detail: { uploadId: upload.id, fileName: input.fileName } } });

    // Step 2: put new and changed threads into topics and match them to your accounts.
    // A problem here never undoes the import; the threads are sorted the next time a page opens.
    try {
      await sortPendingThreads();
    } catch (err) {
      console.error("Sorting threads after import failed", err);
    }
    return summary;
  } catch (err) {
    await db.upload.update({
      where: { id: upload.id },
      data: { status: "failed", error: err instanceof Error ? err.message : String(err), finishedAt: new Date() },
    });
    throw err;
  }
}
