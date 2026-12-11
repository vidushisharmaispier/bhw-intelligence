// Calendar days in the app's time zone (India unless APP_TIMEZONE says otherwise).
export const TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";

/** "2026-12-10" for the given moment, in the app's time zone. */
export function dayString(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** How far the app's time zone is ahead of UTC at a given moment, in milliseconds. */
function offsetMs(at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The moment a calendar day ("2026-12-10") starts in the app's time zone. */
export function dayStart(day: string) {
  const utcMidnight = new Date(`${day}T00:00:00Z`);
  return new Date(utcMidnight.getTime() - offsetMs(utcMidnight));
}

/** Every calendar day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string) {
  const out: string[] = [];
  const end = new Date(`${to}T00:00:00Z`).getTime();
  for (let t = new Date(`${from}T00:00:00Z`).getTime(); t <= end && out.length < 400; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/** "10 Dec" for a calendar day string. */
export function shortDay(day: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${day}T00:00:00Z`));
}

/** "Thu 10 Dec 2026" for a calendar day string. */
export function longDay(day: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })
      .formatToParts(new Date(`${day}T00:00:00Z`))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.weekday} ${parts.day} ${parts.month} ${parts.year}`;
}

/** True for a real calendar day written as "2026-12-08". */
export function isDayString(s: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}

/**
 * The moment an uploaded file's data is from.
 * - No day picked, or today: the export time if the file has one, otherwise now.
 * - An earlier day: the export time if it falls on that day, otherwise the end of that day,
 *   so the file sorts after anything else from that day and before the next day.
 */
export function fileMoment(day: string | undefined, exportedAt: Date | null, now = new Date()) {
  const today = dayString(now);
  if (!day || day === today) return exportedAt && dayString(exportedAt) === today ? exportedAt : now;
  if (exportedAt && dayString(exportedAt) === day) return exportedAt;
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return new Date(dayStart(next.toISOString().slice(0, 10)).getTime() - 1000);
}
