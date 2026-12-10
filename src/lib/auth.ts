import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "@/lib/session-token";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

function sameText(a: string, b: string) {
  // Compare hashes so the check takes the same time whatever the input.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

/** Use at the top of every protected page and API route. */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export type LoginResult = { ok: true } | { ok: false; message: string };

export async function login(email: string, password: string): Promise<LoginResult> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    return { ok: false, message: "Login is not set up: ADMIN_EMAIL and ADMIN_PASSWORD are missing on the server." };
  }

  const ip = await clientIp();
  const since = new Date(Date.now() - LOCK_MINUTES * 60_000);
  const failures = await db.activity.count({ where: { action: "login_failed", ip, createdAt: { gte: since } } });
  if (failures >= MAX_FAILURES) {
    return { ok: false, message: `Too many wrong attempts. Try again in ${LOCK_MINUTES} minutes.` };
  }

  const emailOk = sameText(email.trim().toLowerCase(), adminEmail.trim().toLowerCase());
  const passwordOk = sameText(password, adminPassword);
  if (!emailOk || !passwordOk) {
    await db.activity.create({ data: { action: "login_failed", ip } });
    return { ok: false, message: "Wrong email or password." };
  }

  await db.activity.create({ data: { action: "login", ip } });
  const token = await signSession(adminEmail);
  // Secure (HTTPS-only) cookie on Vercel; plain HTTP is allowed only for local testing.
  const h = await headers();
  const https = h.get("x-forwarded-proto") === "https" || (h.get("origin") ?? "").startsWith("https://");
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: https || process.env.VERCEL === "1",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return { ok: true };
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
}
