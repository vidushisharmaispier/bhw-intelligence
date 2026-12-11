"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { importFromSlack, type SlackFileResult } from "./auto-import";
import { SlackError } from "./client";

export type SlackCheckState = { ok: boolean; message: string; results?: SlackFileResult[] } | null;

/** The "Check Slack now" button: the same as the daily check, started by hand. */
export async function checkSlackNow(): Promise<SlackCheckState> {
  await requireSession();
  try {
    const { checked, results } = await importFromSlack({ notify: true });
    revalidatePath("/", "layout");
    const imported = results.filter((r) => r.outcome === "imported").length;
    const failed = results.filter((r) => r.outcome === "failed").length;
    if (checked === 0) return { ok: true, message: "No JSON files in the Slack channel from the last 3 days.", results };
    if (imported === 0 && failed === 0) return { ok: true, message: "Nothing new: every file in Slack is already imported.", results };
    return { ok: failed === 0, message: `${imported} imported${failed ? `, ${failed} failed` : ""}.`, results };
  } catch (err) {
    return { ok: false, message: err instanceof SlackError ? err.message : "The Slack check failed. Try again in a minute." };
  }
}
