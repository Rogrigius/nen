import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { sql } from "./db";

export const COOKIE = "diary_session";
const SESSION_DAYS = 400;
const MAX_FAILS = 8;
const FAIL_WINDOW_MIN = 15;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function configuredPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? "";
}

// Отпечаток текущего пароля в сессии: смена пароля выкидывает все устройства
function passwordFingerprint(password: string): string {
  return sha256("diary-session-fp:" + password);
}

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return fwd.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

// Изменяющие запросы принимаются только со страниц самого приложения
export function sameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin" || site === "none";
  const origin = req.headers.get("origin");
  return origin !== null && origin !== "null";
}

export async function tooManyFailures(ip: string): Promise<boolean> {
  const rows = await sql<{ n: number }>(
    `select count(*)::int as n from login_attempts where ip = $1 and at > now() - ($2 || ' minutes')::interval`,
    [ip, String(FAIL_WINDOW_MIN)],
  );
  return (rows[0]?.n ?? 0) >= MAX_FAILS;
}

export async function recordFailure(ip: string): Promise<void> {
  await sql("insert into login_attempts (ip) values ($1)", [ip]);
  await sql("delete from login_attempts where at < now() - interval '1 day'");
}

export function passwordMatches(candidate: string): "ok" | "wrong" | "unset" {
  const real = configuredPassword();
  if (real === "") return "unset";
  const a = Buffer.from(sha256(candidate), "hex");
  const b = Buffer.from(sha256(real), "hex");
  return timingSafeEqual(a, b) ? "ok" : "wrong";
}

export async function createSession(res: NextResponse): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await sql("insert into sessions (token_hash, password_fp) values ($1, $2)", [
    sha256(token),
    passwordFingerprint(configuredPassword()),
  ]);
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function hasSession(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(COOKIE)?.value;
  const real = configuredPassword();
  if (!token || real === "") return false;
  const rows = await sql<{ ok: boolean }>(
    `update sessions set last_seen = now()
       where token_hash = $1 and password_fp = $2 and created_at > now() - ($3 || ' days')::interval
       returning true as ok`,
    [sha256(token), passwordFingerprint(real), String(SESSION_DAYS)],
  );
  return rows.length > 0;
}

export async function destroySession(req: NextRequest, res: NextResponse): Promise<void> {
  const token = req.cookies.get(COOKIE)?.value;
  if (token) await sql("delete from sessions where token_hash = $1", [sha256(token)]);
  res.cookies.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
