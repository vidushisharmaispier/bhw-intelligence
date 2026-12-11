import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { TZ, dayString } from "@/lib/dates";
import { PRIORITY, STATUS } from "@/components/ui/badge";
import { LISTED_PRIORITIES, PRIORITY_ORDER, priorityWhere, readPriorityFilter } from "@/modules/workflow/priority-filter";

export const maxDuration = 60;

// Far more than a day's work; keeps one export from running away.
const MAX_ROWS = 5000;

const INTENTS: Record<string, string> = {
  hiring: "Wants to hire or buy",
  potential_client: "Could become a client",
  question: "Question",
  discussion: "Discussion",
  selling: "Selling their own service",
  none: "None",
};

const dateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
function when(d: Date | null) {
  return d ? dateTime.format(d).replace(",", "") : "";
}

/** One CSV cell. Text that a spreadsheet would run as a formula gets a leading apostrophe. */
function cell(value: string | number | null | undefined) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  let text = value.replace(/\r\n?/g, "\n");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The Priority page's threads, with the same filters, as a CSV file. */
export async function GET(request: NextRequest) {
  if (!(await getSession())) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Please log in." } }, { status: 401 });
  }

  const filter = readPriorityFilter(request.nextUrl.searchParams);
  const threads = await db.thread.findMany({
    where: priorityWhere(filter, LISTED_PRIORITIES),
    orderBy: PRIORITY_ORDER,
    take: MAX_ROWS,
    select: {
      title: true, url: true, author: true, forumCategory: true, forumSection: true, bhwReplyCount: true, startedAt: true, lastActivityAt: true,
      status: true, repliedWith: true, replyUrl: true, notes: true, followUpAt: true,
      topic: { select: { category: true, name: true } },
      analysis: {
        select: {
          priority: true, intent: true, isPotentialClient: true, isConfirmedClient: true, reason: true, budget: true, timeline: true,
          confidence: true, nextAction: true, analyzedAt: true,
          account: { select: { name: true } },
          service: { select: { name: true } },
        },
      },
      suggestedReplies: { orderBy: { createdAt: "desc" }, take: 1, select: { content: true, account: { select: { name: true } } } },
    },
  });

  // High first, then Medium, then Low; newest activity first inside each.
  const rank = (p: string | undefined) => LISTED_PRIORITIES.indexOf((p ?? "low") as (typeof LISTED_PRIORITIES)[number]);
  threads.sort((a, b) => rank(a.analysis?.priority) - rank(b.analysis?.priority));

  const header = [
    "Priority", "Client", "What they want", "Title", "BHW link", "Author", "Category", "Topic", "BHW sub-forum", "Replies on BHW",
    "Started", "Last activity", "Reply as", "Service", "Why", "Budget", "Timeline", "Next step", "AI sure (%)", "Ranked",
    "Your status", "Replied with", "Your reply link", "Follow up on", "Notes", "Latest draft reply", "Draft written as",
  ];

  const rows = threads.map((t) => {
    const a = t.analysis;
    const draft = t.suggestedReplies[0];
    return [
      PRIORITY[a?.priority ?? ""]?.label ?? a?.priority,
      a?.isConfirmedClient ? "Confirmed client" : a?.isPotentialClient ? "Potential client" : "",
      INTENTS[a?.intent ?? ""] ?? a?.intent,
      t.title,
      t.url,
      t.author,
      t.topic?.category ?? t.forumCategory,
      t.topic?.name,
      t.forumSection,
      t.bhwReplyCount,
      when(t.startedAt),
      when(t.lastActivityAt),
      a?.account?.name ?? "No account fits",
      a?.service?.name,
      a?.reason,
      a?.budget,
      a?.timeline,
      a?.nextAction,
      a?.confidence == null ? null : Math.round(a.confidence * 100),
      when(a?.analyzedAt ?? null),
      STATUS[t.status]?.label ?? t.status,
      t.repliedWith,
      t.replyUrl,
      t.followUpAt ? t.followUpAt.toISOString().slice(0, 10) : "",
      t.notes,
      draft?.content,
      draft?.account?.name,
    ];
  });

  // The BOM makes Excel read the file as UTF-8; CRLF line ends are what spreadsheets expect.
  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  const stamp = `${dayString(new Date())}-${when(new Date()).slice(11).replace(":", "")}`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bhw-priority-threads-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
