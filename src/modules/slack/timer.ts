import { importFromSlack } from "./auto-import";
import { slackConfigured } from "./client";

// The app's own Slack timer. While the app is running (npm run dev, npm start, or on a server),
// it looks in the Slack channel for the daily export and imports it, so nobody has to press
// "Check Slack now". BHW Bot posts the file at 11:00 India time, so it looks often around then:
//   10:55 to 11:35  every 2 minutes
//   11:35 to 14:00  every 15 minutes
//   the rest of the day  every hour (catches a late file, or a day the app was off at 11)
// Each look is one small Slack request; a file already imported is skipped.
// Not used on Vercel, where nothing keeps running: there the scheduled job calls /api/cron/slack-import.
// Turn it off with SLACK_AUTO_CHECK=off.

const TICK_MS = 60_000;
const FIRST_LOOK_MS = 20_000;

/** Minutes since midnight, India time. */
function indiaMinutes(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** How long to wait between looks at this time of day. */
export function gapFor(now: Date) {
  const m = indiaMinutes(now);
  if (m >= 10 * 60 + 55 && m < 11 * 60 + 35) return 2 * 60_000;
  if (m >= 11 * 60 + 35 && m < 14 * 60) return 15 * 60_000;
  return 60 * 60_000;
}

const state = globalThis as unknown as { __bhwSlackTimer?: { started: boolean; last: number } };

async function look() {
  const s = state.__bhwSlackTimer!;
  s.last = Date.now();
  try {
    const { results } = await importFromSlack({ notify: true, quiet: true });
    for (const r of results) {
      if (r.outcome !== "already") console.log(JSON.stringify({ level: "info", msg: "slack timer", file: r.fileName, day: r.day, outcome: r.outcome, detail: r.message }));
    }
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "slack timer check failed", err: String(err) }));
  }
}

export function startSlackTimer() {
  if (process.env.VERCEL || process.env.SLACK_AUTO_CHECK === "off") return;
  if (!slackConfigured()) {
    console.log("Slack timer: off (add SLACK_BOT_TOKEN and SLACK_CHANNEL_ID to turn it on).");
    return;
  }
  // Once per server, also when the code reloads during development.
  if (state.__bhwSlackTimer?.started) return;
  state.__bhwSlackTimer = { started: true, last: 0 };
  console.log("Slack timer: on. Looking for the daily file every 2 minutes from 10:55 to 11:35 India time.");

  setTimeout(() => void look(), FIRST_LOOK_MS).unref?.();
  setInterval(() => {
    const s = state.__bhwSlackTimer!;
    if (Date.now() - s.last >= gapFor(new Date())) void look();
  }, TICK_MS).unref?.();
}
