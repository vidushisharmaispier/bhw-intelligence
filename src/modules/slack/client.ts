import "server-only";

// The few Slack Web API calls the daily import needs. The bot token stays on the server.
//   SLACK_BOT_TOKEN   xoxb-… token of your Slack app (scopes: groups:history, channels:history, files:read, chat:write)
//   SLACK_CHANNEL_ID  the channel BHW Bot posts the daily file in, e.g. C0CQWRLMBE0

export class SlackError extends Error {}

const API = () => (process.env.SLACK_API_URL || "https://slack.com/api").replace(/\/$/, "");
const token = () => (process.env.SLACK_BOT_TOKEN ?? "").trim();
export const slackChannel = () => (process.env.SLACK_CHANNEL_ID ?? "").trim();
export const slackConfigured = () => Boolean(token() && slackChannel());

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API()}/${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token()}`, "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string } & T;
  if (!res.ok || !json.ok) {
    const code = json.error ?? `HTTP ${res.status}`;
    const hint: Record<string, string> = {
      not_in_channel: "Invite the app to the channel first: type /invite @your-app-name in the channel.",
      channel_not_found: "SLACK_CHANNEL_ID is wrong, or the app isn't in that channel.",
      invalid_auth: "SLACK_BOT_TOKEN is wrong.",
      not_authed: "SLACK_BOT_TOKEN is missing.",
      missing_scope: "The Slack app is missing a permission (scope). Add it, then reinstall the app.",
    };
    throw new SlackError(`Slack ${method} failed: ${code}.${hint[code] ? ` ${hint[code]}` : ""}`);
  }
  return json;
}

export type SlackFile = { id: string; name: string; filetype?: string; size?: number; url_private_download?: string; url_private?: string };
export type SlackMessage = { ts: string; user?: string; bot_id?: string; text?: string; files?: SlackFile[] };

/** Messages in the channel since `oldest` (seconds), oldest first. */
export async function channelMessages(oldest: number): Promise<SlackMessage[]> {
  const out: SlackMessage[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await call<{ messages: SlackMessage[]; response_metadata?: { next_cursor?: string } }>("conversations.history", {
      channel: slackChannel(),
      oldest: String(oldest),
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...res.messages);
    cursor = res.response_metadata?.next_cursor || undefined;
    if (!cursor) break;
  }
  return out.sort((a, b) => Number(a.ts) - Number(b.ts));
}

/** Downloads a file shared in Slack, as text. */
export async function downloadText(file: SlackFile, maxBytes: number): Promise<string> {
  const url = file.url_private_download || file.url_private;
  if (!url) throw new SlackError(`Slack gave no download link for ${file.name}.`);
  if (file.size && file.size > maxBytes) throw new SlackError(`${file.name} is larger than ${Math.round(maxBytes / 1048576)} MB.`);
  const res = await fetch(url, { headers: { authorization: `Bearer ${token()}` }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new SlackError(`Couldn't download ${file.name} from Slack (HTTP ${res.status}). Check the app has the files:read permission.`);
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("text/html")) throw new SlackError(`Slack sent a web page instead of ${file.name}. Check the app has the files:read permission.`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new SlackError(`${file.name} is larger than ${Math.round(maxBytes / 1048576)} MB.`);
  return buf.toString("utf8");
}

/** Posts a message, as a reply under `threadTs` when given. */
export async function postMessage(text: string, threadTs?: string) {
  await call("chat.postMessage", { channel: slackChannel(), text, unfurl_links: false, ...(threadTs ? { thread_ts: threadTs } : {}) });
}
