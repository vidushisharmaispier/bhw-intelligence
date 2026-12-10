"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { Prisma } from "@/generated/prisma/client";
import { parseKeywords, sortAllThreads } from "./match";

/** What a form shows after it is sent: a short confirmation or what to fix. */
export type FormState = { ok?: string; error?: string } | null;

const name = z.string().trim().min(1, "Give it a name.").max(80, "Keep the name under 80 characters.");

function isDuplicate(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** Every change to accounts, services or topics re-sorts all threads so the lists stay right. */
async function afterChange(action: string, detail: Prisma.InputJsonValue) {
  await db.activity.create({ data: { action, detail } });
  const sorted = await sortAllThreads();
  for (const path of ["/accounts", "/topics", "/settings", "/threads"]) revalidatePath(path);
  return sorted;
}

const sortedNote = (n: number) => (n ? ` ${n} threads sorted again.` : "");

// ---------- Accounts ----------

export async function saveAccount(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const parsed = name.safeParse(form.get("name"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const id = String(form.get("id") ?? "");
  const replyStyle = String(form.get("replyStyle") ?? "").trim().slice(0, 2000) || null;
  try {
    if (id) {
      await db.account.update({ where: { id }, data: { name: parsed.data, ...(form.has("replyStyle") ? { replyStyle } : {}) } });
    } else {
      const last = await db.account.aggregate({ _max: { sortOrder: true } });
      await db.account.create({ data: { name: parsed.data, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    }
  } catch (err) {
    if (isDuplicate(err)) return { error: `There is already an account called ${parsed.data}.` };
    throw err;
  }
  const n = await afterChange(id ? "account_renamed" : "account_added", { name: parsed.data });
  return { ok: (id ? "Saved." : `${parsed.data} added. Now add its services.`) + sortedNote(n) };
}

export async function toggleAccount(form: FormData) {
  await requireSession();
  const id = String(form.get("id") ?? "");
  const account = await db.account.findUnique({ where: { id }, select: { isActive: true, name: true } });
  if (!account) return;
  await db.account.update({ where: { id }, data: { isActive: !account.isActive } });
  await afterChange(account.isActive ? "account_switched_off" : "account_switched_on", { name: account.name });
}

export async function deleteAccount(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  if (form.get("confirm") !== "yes") return { error: "Tick the box to confirm." };
  const id = String(form.get("id") ?? "");
  const account = await db.account.findUnique({ where: { id }, select: { name: true } });
  if (!account) return { error: "That account no longer exists." };
  await db.account.delete({ where: { id } });
  await afterChange("account_removed", { name: account.name });
  return { ok: `${account.name} removed.` };
}

// ---------- Services ----------

export async function saveService(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const parsed = name.safeParse(form.get("name"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const keywords = parseKeywords(String(form.get("keywords") ?? ""));
  const id = String(form.get("id") ?? "");
  const accountId = String(form.get("accountId") ?? "");
  const isActive = form.get("isActive") !== null || !id; // new services start switched on
  try {
    if (id) {
      await db.service.update({ where: { id }, data: { name: parsed.data, keywords, isActive } });
    } else {
      const last = await db.service.aggregate({ where: { accountId }, _max: { sortOrder: true } });
      await db.service.create({ data: { accountId, name: parsed.data, keywords, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    }
  } catch (err) {
    if (isDuplicate(err)) return { error: `This account already has a service called ${parsed.data}.` };
    throw err;
  }
  const n = await afterChange(id ? "service_saved" : "service_added", { name: parsed.data, keywords });
  const warn = keywords.length === 0 ? " It has no keywords, so no thread will match it." : "";
  return { ok: "Saved." + warn + sortedNote(n) };
}

export async function deleteService(form: FormData) {
  await requireSession();
  const id = String(form.get("id") ?? "");
  const service = await db.service.findUnique({ where: { id }, select: { name: true } });
  if (!service) return;
  await db.service.delete({ where: { id } });
  await afterChange("service_removed", { name: service.name });
}

// ---------- Topics ----------

export async function saveTopic(_prev: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const topicName = name.safeParse(form.get("name"));
  if (!topicName.success) return { error: topicName.error.issues[0].message };
  const category = name.safeParse(form.get("category"));
  if (!category.success) return { error: "Give the topic a category." };
  const keywords = parseKeywords(String(form.get("keywords") ?? ""));
  if (keywords.length === 0) return { error: "Add at least one keyword, or no thread can land in this topic." };
  const id = String(form.get("id") ?? "");
  try {
    if (id) {
      await db.topic.update({ where: { id }, data: { name: topicName.data, category: category.data, keywords } });
    } else {
      // A new topic goes at the end of its category.
      const inCategory = await db.topic.aggregate({ where: { category: category.data }, _max: { sortOrder: true } });
      const overall = await db.topic.aggregate({ _max: { sortOrder: true } });
      const sortOrder = (inCategory._max.sortOrder ?? overall._max.sortOrder ?? 0) + 1;
      if (inCategory._max.sortOrder !== null) {
        await db.topic.updateMany({ where: { sortOrder: { gte: sortOrder } }, data: { sortOrder: { increment: 1 } } });
      }
      await db.topic.create({ data: { name: topicName.data, category: category.data, keywords, sortOrder } });
    }
  } catch (err) {
    if (isDuplicate(err)) return { error: `${category.data} already has a topic called ${topicName.data}.` };
    throw err;
  }
  const n = await afterChange(id ? "topic_saved" : "topic_added", { category: category.data, name: topicName.data, keywords });
  return { ok: "Saved." + sortedNote(n) };
}

export async function deleteTopic(form: FormData) {
  await requireSession();
  const id = String(form.get("id") ?? "");
  const topic = await db.topic.findUnique({ where: { id }, select: { name: true, category: true } });
  if (!topic) return;
  await db.topic.delete({ where: { id } });
  await afterChange("topic_removed", { category: topic.category, name: topic.name });
}

export async function resortThreads(): Promise<FormState> {
  await requireSession();
  const n = await afterChange("threads_resorted", {});
  return { ok: `${n} threads sorted again.` };
}
