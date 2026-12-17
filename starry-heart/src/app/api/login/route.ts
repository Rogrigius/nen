import { NextRequest } from "next/server";
import { clientIp, createSession, json, passwordMatches, recordFailure, sameOrigin, tooManyFailures } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const ip = clientIp(req);
  if (await tooManyFailures(ip)) return json({ error: "too_many" }, 429);
  let password = "";
  try {
    const body = await req.json();
    password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const result = passwordMatches(password);
  if (result === "unset") return json({ error: "unset" }, 503);
  if (result === "wrong") {
    await recordFailure(ip);
    return json({ error: "wrong" }, 401);
  }
  const res = json({ ok: true });
  await createSession(res);
  return res;
}
