// The Priority page's filters, shared by the page and its CSV export so both always pick the same threads.

import type { Prisma } from "@/generated/prisma/client";

export const RANGES: Record<string, { label: string; days: number }> = {
  "1": { label: "Last 24 hours", days: 1 },
  "7": { label: "Last 7 days", days: 7 },
  "30": { label: "Last 30 days", days: 30 },
};

/** The priorities the page lists, in the order it lists them. */
export const LISTED_PRIORITIES = ["high", "medium", "low"] as const;

export type PriorityFilter = { account: string; category: string; range: string; show: "open" | "all" };

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function one(params: Params, key: string) {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
}

/** Reads the filters from the page's query string. Unknown values fall back to "everything". */
export function readPriorityFilter(params: Params): PriorityFilter {
  const range = one(params, "range");
  return {
    account: one(params, "account"),
    category: one(params, "category"),
    range: range in RANGES ? range : "",
    show: one(params, "show") === "all" ? "all" : "open",
  };
}

export function isFiltered(f: PriorityFilter) {
  return Boolean(f.account || f.category || f.range || f.show === "all");
}

/** The same filters as a query string, for links such as the export. */
export function priorityQuery(f: PriorityFilter) {
  const q = new URLSearchParams();
  if (f.account) q.set("account", f.account);
  if (f.category) q.set("category", f.category);
  if (f.range) q.set("range", f.range);
  if (f.show === "all") q.set("show", "all");
  return q.toString();
}

/** Threads with the given priorities that pass the filters. */
export function priorityWhere(f: PriorityFilter, priorities: readonly string[]): Prisma.ThreadWhereInput {
  return {
    ...(f.show === "open" ? { status: { notIn: ["replied", "dismissed"] } } : {}),
    ...(f.category ? { topic: { category: f.category } } : {}),
    ...(f.range ? { lastActivityAt: { gte: new Date(Date.now() - RANGES[f.range].days * 86_400_000) } } : {}),
    analysis: {
      priority: priorities.length === 1 ? priorities[0] : { in: [...priorities] },
      ...(f.account === "none" ? { accountId: null } : f.account ? { accountId: f.account } : {}),
    },
  };
}

export const PRIORITY_ORDER: Prisma.ThreadOrderByWithRelationInput[] = [{ lastActivityAt: { sort: "desc", nulls: "last" } }];
