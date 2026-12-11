import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { importFromSlack } from "@/modules/slack/auto-import";
import { SlackError } from "@/modules/slack/client";

// Vercel calls this once a day (see vercel.json) with "Authorization: Bearer <CRON_SECRET>".
export const maxDuration = 300;
export const dynamic = "force-dynamic";

function allowed(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return secret.length >= 16 && given.length === want.length && timingSafeEqual(Buffer.from(given), Buffer.from(want));
}

export async function GET(request: NextRequest) {
  if (!allowed(request)) return NextResponse.json({ error: { code: "unauthorized", message: "Not allowed." } }, { status: 401 });
  try {
    const result = await importFromSlack({ notify: true });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof SlackError ? err.message : "The Slack check failed.";
    console.error(JSON.stringify({ level: "error", msg: "slack cron failed", err: String(err) }));
    return NextResponse.json({ error: { code: "slack_failed", message } }, { status: 500 });
  }
}
