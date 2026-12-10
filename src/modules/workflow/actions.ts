"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { AiError, aiUsageToday } from "@/modules/ai/client";
import { rankNext, rankThread } from "@/modules/ai/rank";
import { draftReply, REPLY_CHANGES, type ReplyChange } from "@/modules/ai/reply";
import type { FormState } from "@/modules/matching/actions";
import { STATUSES } from "./statuses";

function refresh(threadId?: string) {
  for (const path of ["/priority", "/replies", "/threads"]) revalidatePath(path);
  if (threadId) revalidatePath(`/threads/${threadId}`);
}

function aiMessage(err: unknown) {
  if (err instanceof AiError) return err.message;
  console.error(err);
  return "Something went wrong while talking to OpenAI. Try again.";
}

// ---------- Ranking ----------

export type RankBatch = { done: number; failed: { title: string; error: string }[]; waiting: number; left: number; error?: string };

/** Ranks the next few waiting threads. The Priority page calls this again until none are left. */
export async function rankBatchAction(): Promise<RankBatch> {
  await requireSession();
  try {
    const result = await rankNext(4);
    const { left } = await aiUsageToday();
    return { ...result, left };
  } catch (err) {
    const { left } = await aiUsageToday();
    return { done: 0, failed: [], waiting: -1, left, error: aiMessage(err) };
  }
}

export async function rankOneAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const threadId = String(form.get("threadId") ?? "");
  try {
    const r = await rankThread(threadId);
    refresh(threadId);
    return { ok: `Ranked ${r.priority === "none" ? "not relevant" : r.priority}.` };
  } catch (err) {
    return { error: aiMessage(err) };
  }
}

// ---------- Suggested replies ----------

export type DraftState = { id: string; content: string; error?: string; saved?: boolean } | null;

export async function draftReplyAction(_prev: DraftState, form: FormData): Promise<DraftState> {
  await requireSession();
  const threadId = String(form.get("threadId") ?? "");
  const accountId = String(form.get("accountId") ?? "") || null;
  const change = String(form.get("change") ?? "generate");
  const current = String(form.get("current") ?? "");
  const id = String(Date.now());

  if (change === "save") {
    if (!current.trim()) return { id, content: current, error: "There's nothing to save yet." };
    await db.suggestedReply.create({ data: { threadId, accountId, instruction: "manual_edit", content: current.trim() } });
    revalidatePath(`/threads/${threadId}`);
    return { id, content: current.trim(), saved: true };
  }
  if (!(change in REPLY_CHANGES)) return { id, content: current, error: "Unknown request." };
  try {
    const saved = await draftReply({ threadId, accountId, change: change as ReplyChange, current });
    revalidatePath(`/threads/${threadId}`);
    return { id, content: saved.content };
  } catch (err) {
    return { id, content: current, error: aiMessage(err) };
  }
}

// ---------- Your progress on a thread ----------

const WorkflowSchema = z.object({
  threadId: z.string().min(1),
  status: z.enum(STATUSES),
  repliedWith: z.string().trim().max(80),
  replyUrl: z.union([z.literal(""), z.string().trim().url("The reply link must be a full web address, starting with https://")]),
  notes: z.string().trim().max(5000, "Notes are limited to 5,000 characters."),
  followUpAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a follow-up date from the calendar.")]),
});

export async function saveWorkflow(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const parsed = WorkflowSchema.safeParse({
    threadId: form.get("threadId"),
    status: form.get("status"),
    repliedWith: form.get("repliedWith") ?? "",
    replyUrl: String(form.get("replyUrl") ?? "").trim(),
    notes: form.get("notes") ?? "",
    followUpAt: form.get("followUpAt") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const confirmed = form.get("confirmedClient") === "yes";

  const before = await db.thread.findUnique({
    where: { id: v.threadId },
    select: { status: true, repliedWith: true, replyUrl: true, notes: true, followUpAt: true, analysis: { select: { isConfirmedClient: true } } },
  });
  if (!before) return { error: "That thread no longer exists." };

  const followUpAt = v.followUpAt ? new Date(`${v.followUpAt}T00:00:00Z`) : null;
  await db.thread.update({
    where: { id: v.threadId },
    data: { status: v.status, repliedWith: v.repliedWith || null, replyUrl: v.replyUrl || null, notes: v.notes || null, followUpAt },
  });
  if (confirmed !== (before.analysis?.isConfirmedClient ?? false)) {
    await db.analysis.upsert({
      where: { threadId: v.threadId },
      create: { threadId: v.threadId, priority: "none", intent: "none", isConfirmedClient: confirmed, reason: "Marked as a client by you." },
      update: { isConfirmedClient: confirmed },
    });
  }

  const changes: Record<string, unknown> = {};
  if (before.status !== v.status) changes.status = { from: before.status, to: v.status };
  if ((before.repliedWith ?? "") !== v.repliedWith) changes.repliedWith = v.repliedWith || null;
  if ((before.replyUrl ?? "") !== v.replyUrl) changes.replyUrl = v.replyUrl || null;
  if ((before.notes ?? "") !== v.notes) changes.notes = true;
  if ((before.followUpAt?.toISOString().slice(0, 10) ?? "") !== v.followUpAt) changes.followUpAt = v.followUpAt || null;
  if (confirmed !== (before.analysis?.isConfirmedClient ?? false)) changes.confirmedClient = confirmed;
  if (Object.keys(changes).length) {
    await db.activity.create({ data: { threadId: v.threadId, action: "progress_saved", detail: changes as object } });
  }
  refresh(v.threadId);
  return { ok: Object.keys(changes).length ? "Saved." : "Nothing changed." };
}

/** The one-click buttons on the Priority page: Save for later, Mark replied, Dismiss, Undo. */
export async function quickStatus(form: FormData) {
  await requireSession();
  const threadId = String(form.get("threadId") ?? "");
  const status = String(form.get("status") ?? "");
  if (!(STATUSES as readonly string[]).includes(status)) return;
  const repliedWith = String(form.get("repliedWith") ?? "") || undefined;
  const before = await db.thread.findUnique({ where: { id: threadId }, select: { status: true } });
  if (!before) return;
  await db.thread.update({ where: { id: threadId }, data: { status, ...(status === "replied" && repliedWith ? { repliedWith } : {}) } });
  await db.activity.create({ data: { threadId, action: "progress_saved", detail: { status: { from: before.status, to: status } } } });
  refresh(threadId);
}
