import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { sql } from "./db";

const SESSION_DAYS = 400;
const MAX_FAILS_PER_IP = 8;
const MAX_FAILS_TOTAL = 30;
const FAIL_WINDOW_MIN = 15;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function configuredPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? "";
}

export function allowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? "https://rogrigius.github.io")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Отпечаток текущего пароля в сессии: смена пароля выкидывает все устройства
function passwordFingerprint(password: string): string {
  return sha256("diary-session-fp:" + password);
}

// Cloudflare сам выставляет CF-Connecting-IP, клиент подделать его не может.
// В X-Forwarded-For первый адрес пишет клиент, поэтому берётся последний — его добавил ближайший прокси.
export function clientIp(req: NextRequest): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const fwd = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return fwd[fwd.length - 1] || req.headers.get("x-real-ip") || "unknown";
}

// Запросы принимаются со страниц самого сервера и с сайта на GitHub Pages
export function trustedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (origin && allowedOrigins().includes(origin)) return true;
  const site = req.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin" || site === "none";
  return origin !== null && origin !== "null";
}

export async function tooManyFailures(ip: string): Promise<boolean> {
  const rows = await sql<{ mine: number; total: number }>(
    `select count(*) filter (where ip = $1)::int as mine, count(*)::int as total
       from login_attempts where at > now() - ($2 || ' minutes')::interval`,
    [ip, String(FAIL_WINDOW_MIN)],
  );
  const r = rows[0];
  return (r?.mine ?? 0) >= MAX_FAILS_PER_IP || (r?.total ?? 0) >= MAX_FAILS_TOTAL;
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

export async function createSession(): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await sql("insert into sessions (token_hash, password_fp) values ($1, $2)", [
    sha256(token),
    passwordFingerprint(configuredPassword()),
  ]);
  return token;
}

function bearer(req: NextRequest): string {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

export async function hasSession(req: NextRequest): Promise<boolean> {
  const token = bearer(req);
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

export async function destroySession(req: NextRequest): Promise<void> {
  const token = bearer(req);
  if (token) await sql("delete from sessions where token_hash = $1", [sha256(token)]);
}

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
