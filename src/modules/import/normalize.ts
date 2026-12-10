import { createHash } from "node:crypto";
import { z } from "zod";

// ---------- What a BHW export looks like (built from the real 9 Dec 2026 file) ----------
// Every field is optional or nullable: a missing field skips that record instead of failing the upload.

export const ExportSchema = z.object({
  exported_at: z.string().nullish(),
  window_hours: z.number().nullish(),
  query: z.unknown().optional(),
  total_threads: z.number().nullish(),
  threads: z.array(z.unknown()),
});

const PostSchema = z.object({
  id: z.union([z.string(), z.number()]).nullish(),
  author: z.string().nullish(),
  author_id: z.string().nullish(),
  content: z.string().nullish(),
  created_at: z.string().nullish(),
});

const ThreadSchema = z.object({
  id: z.union([z.string(), z.number()]).nullish(),
  title: z.string().trim().min(1, "Thread has no title"),
  url: z.string().trim().min(1, "Thread has no URL"),
  main_category: z.string().nullish(),
  sub_category: z.string().nullish(),
  category: z.string().nullish(),
  is_marketplace: z.boolean().nullish(),
  author: z.string().nullish(),
  updated_at: z.string().nullish(),
  reply_count: z.number().nullish(),
  replies_complete: z.boolean().nullish(),
  replies_truncated: z.boolean().nullish(),
  sync_status: z.string().nullish(),
  opening_post: PostSchema.nullish(),
  replies: z.array(z.unknown()).nullish(),
});

export type NormalizedPost = {
  bhwId: string;
  author: string;
  content: string;
  postedAt: Date | null;
  isOpeningPost: boolean;
  mentions: string[];
  contentHash: string;
};

export type NormalizedThread = {
  position: number;
  bhwId: string;
  sourceId: string | null;
  url: string;
  title: string;
  author: string;
  forumCategory: string;
  forumSection: string;
  isMarketplace: boolean;
  startedAt: Date | null;
  lastActivityAt: Date | null;
  bhwReplyCount: number;
  repliesTruncated: boolean;
  syncStatus: string | null;
  hasText: boolean;
  posts: NormalizedPost[];
  skippedPosts: number;
};

export type Skipped = { position: number; reason: string };

// ---------- Cleaning ----------

// Raw labels from the export that are misspelt or written two ways.
const LABEL_ALIASES: Record<string, string> = {
  "aking monmey": "Making Money",
  facebook: "Facebook",
};

export const MARKETPLACE_REASON = "Marketplace thread (left out on purpose)";

export function isMarketplaceThread(mainCategory: string | null | undefined, isMarketplace: boolean | null | undefined) {
  return isMarketplace === true || (mainCategory ?? "").trim().toLowerCase() === "the marketplace";
}

export function cleanLabel(raw: string | null | undefined, fallback = "Unknown") {
  const text = (raw ?? "").trim();
  if (!text) return fallback;
  return LABEL_ALIASES[text.toLowerCase()] ?? text;
}

/** BHW's own thread number: the digits after the last dot in the URL, e.g. ".../usa-parasite-seo-expert-wanted.1864143/". */
export function bhwIdFromUrl(url: string) {
  const match = url.match(/\.(\d+)\/?(?:[?#].*)?$/) ?? url.match(/\/threads\/(?:[^/]*\.)?(\d+)/);
  return match ? match[1] : null;
}

export function parseDate(value: string | null | undefined) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function findMentions(content: string) {
  const names = new Set<string>();
  for (const m of content.matchAll(/(?:^|\s)@([A-Za-z0-9_.-]{2,32})/g)) names.add(m[1].replace(/[.-]+$/, ""));
  return [...names];
}

export function hashText(text: string) {
  return createHash("sha1").update(text).digest("hex");
}

function toPost(raw: unknown, isOpeningPost: boolean): NormalizedPost | null {
  const parsed = PostSchema.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  const id = p.id === null || p.id === undefined ? "" : String(p.id).trim();
  if (!id) return null;
  const content = p.content ?? "";
  return {
    bhwId: id,
    author: p.author?.trim() || "Unknown",
    content,
    postedAt: parseDate(p.created_at),
    isOpeningPost,
    mentions: findMentions(content),
    contentHash: hashText(content),
  };
}

export function normalizeThread(raw: unknown, position: number): NormalizedThread | Skipped {
  const parsed = ThreadSchema.safeParse(raw);
  if (!parsed.success) {
    return { position, reason: parsed.error.issues.map((i) => `${i.path.join(".") || "thread"}: ${i.message}`).join("; ") };
  }
  const t = parsed.data;
  // Marketplace threads are sellers' own sales threads: they are left out on purpose.
  if (isMarketplaceThread(t.main_category, t.is_marketplace)) {
    return { position, reason: MARKETPLACE_REASON };
  }
  const bhwId = bhwIdFromUrl(t.url);
  if (!bhwId) return { position, reason: `No BHW thread number in URL: ${t.url}` };

  const posts: NormalizedPost[] = [];
  const seen = new Set<string>();
  let skippedPosts = 0;

  // The opening post also appears as replies[0] in the export: it is stored once.
  const op = t.opening_post ? toPost(t.opening_post, true) : null;
  const hasText = Boolean(op && op.content.trim());
  if (op && hasText) {
    posts.push(op);
    seen.add(op.bhwId);
  }
  for (const r of t.replies ?? []) {
    const post = toPost(r, false);
    if (!post) {
      skippedPosts++;
      continue;
    }
    if (seen.has(post.bhwId)) continue;
    seen.add(post.bhwId);
    posts.push(post);
  }

  return {
    position,
    bhwId,
    sourceId: t.id === null || t.id === undefined ? null : String(t.id),
    url: t.url,
    title: t.title,
    author: t.author?.trim() || op?.author || "Unknown",
    forumCategory: cleanLabel(t.main_category),
    forumSection: cleanLabel(t.sub_category ?? t.category),
    isMarketplace: t.is_marketplace ?? false,
    startedAt: hasText ? op!.postedAt : null,
    lastActivityAt: parseDate(t.updated_at),
    bhwReplyCount: t.reply_count ?? 0,
    repliesTruncated: t.replies_truncated ?? false,
    syncStatus: t.sync_status ?? null,
    hasText,
    posts,
    skippedPosts,
  };
}

export function isSkipped(x: NormalizedThread | Skipped): x is Skipped {
  return "reason" in x && !("bhwId" in x);
}
