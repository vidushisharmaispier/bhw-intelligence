import "server-only";
import { db } from "@/lib/db";
import { dayString, longDay } from "@/lib/dates";
import { ImportError, importExport, type ImportSummary } from "@/modules/import/run";
import { SlackError, channelMessages, downloadText, postMessage, slackConfigured, type SlackFile, type SlackMessage } from "./client";

// Picks up the daily BHW export that BHW Bot posts in Slack, imports it for the day it was posted,
// and replies under the Slack message with what it added. Runs from the app's own timer (see timer.ts),
// the scheduled job on Vercel, and the "Check Slack now" button. Safe to run any number of times:
// a Slack file is imported once, and a failure is posted in Slack once.

const MAX_JSON_BYTES = 50 * 1024 * 1024;
const LOOK_BACK_DAYS = 3; // also catches a day the job didn't run
const TIME_BUDGET_MS = 230_000; // stop starting new files well before the 300-second limit

export type SlackFileResult = {
  fileName: string;
  day: string;
  outcome: "imported" | "already" | "failed";
  message: string;
  summary?: ImportSummary;
};

export type SlackRunResult = { checked: number; results: SlackFileResult[] };

const isJsonFile = (f: SlackFile) => f.filetype === "json" || f.name.toLowerCase().endsWith(".json");

/** The app's own address, for links in Slack messages. */
function appUrl() {
  const raw = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return raw.replace(/\/$/, "");
}

const n = (x: number) => new Intl.NumberFormat("en-IN").format(x);

function successText(s: ImportSummary, day: string) {
  const url = appUrl();
  const links = url ? `\n<${url}/threads?fresh=1|See what's new>   <${url}/priority|Rank on Priority>` : "";
  return (
    `:white_check_mark: Imported into BHW Intelligence for ${longDay(day)}: ` +
    `*${n(s.threadsTotal - s.threadsSkipped)} threads* (*${n(s.threadsNew)} new*), *${n(s.postsNew)} new replies*` +
    (s.marketplaceLeftOut ? `, ${n(s.marketplaceLeftOut)} Marketplace threads left out` : "") +
    "." +
    links
  );
}

function failureText(fileName: string, reason: string) {
  const url = appUrl();
  return `:warning: Couldn't import *${fileName}* into BHW Intelligence: ${reason}${url ? `\nUpload it by hand: <${url}/upload|Upload page>` : ""}`;
}

// One check at a time in this server, whoever starts it (the timer and the button share this).
const lock = globalThis as unknown as { __bhwSlackRun?: Promise<SlackRunResult> | null };

/** Checks Slack for new export files and imports them, oldest first.
 *  `quiet` (the timer) leaves no "Slack checked" line in history unless something was imported or failed. */
export async function importFromSlack(options: { notify?: boolean; quiet?: boolean } = {}): Promise<SlackRunResult> {
  if (lock.__bhwSlackRun) return lock.__bhwSlackRun;
  lock.__bhwSlackRun = runImport(options).finally(() => {
    lock.__bhwSlackRun = null;
  });
  return lock.__bhwSlackRun;
}

/** Whether a failure for this Slack file was already posted, so the timer doesn't repeat it. */
async function failureAlreadyPosted(fileId: string) {
  const since = new Date(Date.now() - (LOOK_BACK_DAYS + 1) * 86_400_000);
  const n = await db.activity.count({ where: { action: "slack_failed", createdAt: { gte: since }, detail: { path: ["fileId"], equals: fileId } } });
  return n > 0;
}

async function runImport(options: { notify?: boolean; quiet?: boolean }): Promise<SlackRunResult> {
  if (!slackConfigured()) throw new SlackError("Slack isn't set up: add SLACK_BOT_TOKEN and SLACK_CHANNEL_ID, then restart or redeploy.");
  const started = Date.now();
  const notify = options.notify ?? true;

  const since = Math.floor(Date.now() / 1000) - LOOK_BACK_DAYS * 86_400;
  const messages = await channelMessages(since);
  const files: { message: SlackMessage; file: SlackFile }[] = messages.flatMap((m) =>
    (m.files ?? []).filter(isJsonFile).map((file) => ({ message: m, file })),
  );

  const known = new Set(
    (await db.upload.findMany({ where: { slackFileId: { in: files.map((f) => f.file.id) }, status: "done" }, select: { slackFileId: true } })).map(
      (u) => u.slackFileId,
    ),
  );

  const results: SlackFileResult[] = [];
  for (const { message, file } of files) {
    const day = dayString(new Date(Number(message.ts) * 1000));
    if (known.has(file.id)) {
      results.push({ fileName: file.name, day, outcome: "already", message: "Imported earlier." });
      continue;
    }
    if (Date.now() - started > TIME_BUDGET_MS) {
      results.push({ fileName: file.name, day, outcome: "failed", message: "Not started: out of time. It's picked up on the next check." });
      continue;
    }
    try {
      const jsonText = await downloadText(file, MAX_JSON_BYTES);
      const summary = await importExport({ fileName: file.name, jsonText, forDay: day });
      // Remember the Slack file, also when the same file had already been uploaded by hand.
      await db.upload.updateMany({ where: { id: summary.uploadId, slackFileId: null }, data: { slackFileId: file.id } });
      if (summary.duplicate) {
        results.push({ fileName: file.name, day, outcome: "already", message: "This file was already uploaded by hand.", summary });
        continue;
      }
      results.push({ fileName: file.name, day, outcome: "imported", message: "Imported.", summary });
      if (notify) await postMessage(successText(summary, day), message.ts).catch((e) => console.error("Slack reply failed", e));
    } catch (err) {
      const reason = err instanceof ImportError || err instanceof SlackError ? err.message : "the import stopped part-way. Checking again picks it up.";
      console.error(JSON.stringify({ level: "error", msg: "slack import failed", file: file.name, err: String(err) }));
      results.push({ fileName: file.name, day, outcome: "failed", message: reason });
      if (notify && !(await failureAlreadyPosted(file.id))) {
        await postMessage(failureText(file.name, reason), message.ts).catch((e) => console.error("Slack reply failed", e));
        await db.activity.create({ data: { action: "slack_failed", detail: { fileId: file.id, fileName: file.name, reason } } });
      }
    }
  }

  const imported = results.filter((r) => r.outcome === "imported").length;
  const failed = results.filter((r) => r.outcome === "failed").length;
  if (!options.quiet || imported || failed) {
    await db.activity.create({ data: { action: "slack_checked", detail: { files: files.length, imported, failed } } });
  }
  return { checked: files.length, results };
}
