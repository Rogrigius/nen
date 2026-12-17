import { NextRequest, NextResponse } from "next/server";

// Дневник на GitHub Pages обращается к этому серверу с другого адреса
function allowed(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? "https://rogrigius.github.io")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  const ok = origin !== null && allowed().includes(origin);
  const cors: Record<string, string> = ok
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Max-Age": "86400",
        Vary: "Origin",
      }
    : { Vary: "Origin" };
  if (req.method === "OPTIONS") return new NextResponse(null, { status: ok ? 204 : 403, headers: cors });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}

export const config = { matcher: "/api/:path*" };
