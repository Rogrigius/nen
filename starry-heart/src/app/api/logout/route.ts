import { NextRequest } from "next/server";
import { destroySession, json, sameOrigin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const res = json({ ok: true });
  await destroySession(req, res);
  return res;
}
