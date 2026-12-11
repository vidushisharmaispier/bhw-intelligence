import { gunzipSync } from "node:zlib";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { dayString, isDayString } from "@/lib/dates";
import { ImportError, importExport } from "@/modules/import/run";

// A daily file imports in a few seconds; this leaves plenty of room.
export const maxDuration = 60;

const MAX_JSON_BYTES = 50 * 1024 * 1024;

function error(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Upload one BHW export. The browser gzips the file first, so a 3 MB export travels as about 0.5 MB. */
export async function POST(request: NextRequest) {
  if (!(await getSession())) return error(401, "unauthorized", "Please log in.");

  const fileName = decodeURIComponent(request.headers.get("x-file-name") ?? "upload.json").slice(0, 200);
  if (!fileName.toLowerCase().endsWith(".json")) return error(400, "invalid_file", "Only .json files can be uploaded.");

  // The day the file is from, when an older file is uploaded late. Empty means today.
  const forDay = (request.headers.get("x-file-day") ?? "").trim() || undefined;
  if (forDay && (!isDayString(forDay) || forDay > dayString(new Date()) || forDay < "2020-01-01")) {
    return error(400, "invalid_date", "Pick a day that isn't in the future.");
  }

  let body: Buffer;
  try {
    const raw = Buffer.from(await request.arrayBuffer());
    body = request.headers.get("x-gzip") === "1" ? gunzipSync(raw, { maxOutputLength: MAX_JSON_BYTES }) : raw;
  } catch {
    return error(400, "invalid_file", "The file could not be read, or it is larger than 50 MB.");
  }
  if (body.length === 0) return error(400, "invalid_file", "The file is empty.");
  if (body.length > MAX_JSON_BYTES) return error(413, "too_large", "The file is larger than 50 MB.");

  try {
    const summary = await importExport({ fileName, jsonText: body.toString("utf8"), forDay });
    return NextResponse.json({ summary });
  } catch (err) {
    if (err instanceof ImportError) return error(400, "invalid_file", err.message);
    console.error(JSON.stringify({ level: "error", msg: "import failed", fileName, err: String(err) }));
    return error(500, "import_failed", "The import stopped part-way. Upload the same file again to finish it; nothing will be duplicated.");
  }
}

/** Upload history, newest first. */
export async function GET() {
  if (!(await getSession())) return error(401, "unauthorized", "Please log in.");
  const uploads = await db.upload.findMany({
    orderBy: [{ dataDate: "desc" }, { createdAt: "desc" }],
    take: 100,
    omit: { rawGzip: true, skipped: true, summary: true },
  });
  return NextResponse.json({ uploads });
}
