"use client";

import { Fragment, useMemo, useState } from "react";
import { Copy, Check, Search } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { cn, formatDate, timeAgo } from "@/lib/utils";

export type PostItem = {
  id: string;
  author: string;
  content: string;
  postedAt: string | null;
  isOpeningPost: boolean;
  mentions: string[];
};

const LONG = 650;

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === term.toLowerCase() ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>,
      )}
    </>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      title={copied ? "Copied" : "Copy text"}
      aria-label="Copy this post"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="rounded-md p-1.5 text-faint opacity-0 group-hover:opacity-100 hover:bg-raised hover:text-ink focus:opacity-100"
    >
      {copied ? <Check className="size-3.5 text-fresh" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function Body({ post, term }: { post: PostItem; term: string }) {
  const [open, setOpen] = useState(false);
  const long = post.content.length > LONG && !term;
  const shown = long && !open ? post.content.slice(0, LONG).trimEnd() + "…" : post.content;
  return (
    <>
      <div className="max-w-[72ch] text-[14px] leading-[1.65] break-words whitespace-pre-wrap text-ink/90">
        {post.content ? <Highlight text={shown} term={term} /> : <span className="text-faint">(empty post)</span>}
      </div>
      {long ? (
        <button onClick={() => setOpen(!open)} className="mt-1.5 text-[13px] font-medium text-accent hover:underline">
          {open ? "Show less" : "Show full post"}
        </button>
      ) : null}
    </>
  );
}

function OpeningPost({ post, term }: { post: PostItem; term: string }) {
  return (
    <article className="group rounded-2xl border border-line bg-surface p-6 shadow-panel">
      <header className="flex items-center gap-3">
        <Avatar name={post.author} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold"><Highlight text={post.author} term={term} /></span>
            <Badge tone="accent">Opening post</Badge>
          </div>
          <div className="text-xs text-faint" title={formatDate(post.postedAt)}>{formatDate(post.postedAt)}</div>
        </div>
        <CopyButton text={post.content} />
      </header>
      <div className="mt-4">
        <Body post={post} term={term} />
      </div>
    </article>
  );
}

function Reply({ post, term, now }: { post: PostItem; term: string; now: number }) {
  return (
    <li className="group relative flex gap-3 pb-6 last:pb-0">
      {/* the line that joins the replies into one conversation */}
      <span aria-hidden className="absolute top-9 bottom-0 left-[15px] w-px bg-line group-last:hidden" />
      <Avatar name={post.author} size={32} className="relative" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-semibold"><Highlight text={post.author} term={term} /></span>
          <span className="text-xs text-faint" title={formatDate(post.postedAt)}>{timeAgo(post.postedAt, now)}</span>
          {post.mentions.length > 0 ? (
            <span className="truncate text-xs text-faint" title="Worked out from @mentions in the text">
              to {post.mentions.map((m) => `@${m}`).join(", ")}
            </span>
          ) : null}
          <span className="ml-auto">
            <CopyButton text={post.content} />
          </span>
        </div>
        <div className="mt-1">
          <Body post={post} term={term} />
        </div>
      </div>
    </li>
  );
}

export function PostsView({ posts }: { posts: PostItem[] }) {
  const [term, setTerm] = useState("");
  const [author, setAuthor] = useState("");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [now] = useState(() => Date.now());

  const authors = useMemo(() => [...new Set(posts.map((p) => p.author))].sort((a, b) => a.localeCompare(b)), [posts]);
  const opening = posts.find((p) => p.isOpeningPost);
  const t = term.trim();
  const replies = useMemo(() => {
    const lower = t.toLowerCase();
    const list = posts.filter(
      (p) =>
        !p.isOpeningPost &&
        (!author || p.author === author) &&
        (!lower || p.content.toLowerCase().includes(lower) || p.author.toLowerCase().includes(lower)),
    );
    return order === "asc" ? list : [...list].reverse();
  }, [posts, t, author, order]);
  const totalReplies = posts.filter((p) => !p.isOpeningPost).length;
  const filtering = Boolean(t || author);

  return (
    <div>
      {opening ? <OpeningPost post={opening} term={t} /> : null}

      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-panel sm:p-6">
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-[17px] font-semibold">
          {filtering ? `${replies.length} of ${totalReplies} replies` : `${totalReplies} ${totalReplies === 1 ? "reply" : "replies"}`}
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <div className="col-span-2 sm:w-52">
            <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search replies" icon={<Search className="size-4" />} aria-label="Search replies" />
          </div>
          <Select value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="Filter by author" className="sm:w-44">
            <option value="">All authors ({authors.length})</option>
            {authors.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
          <Select value={order} onChange={(e) => setOrder(e.target.value as "asc" | "desc")} aria-label="Order" className="sm:w-36">
            <option value="asc">Oldest first</option>
            <option value="desc">Newest first</option>
          </Select>
        </div>
      </div>

      {replies.length === 0 ? (
        <p className={cn("py-10 text-center text-sm text-muted")}>
          {totalReplies === 0 ? "No replies saved for this thread yet." : "No replies match your search."}
        </p>
      ) : (
        <ol className="mt-5">
          {replies.map((p) => <Reply key={p.id} post={p} term={t} now={now} />)}
        </ol>
      )}
      </div>
    </div>
  );
}
