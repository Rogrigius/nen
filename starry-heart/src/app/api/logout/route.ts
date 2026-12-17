import { NextRequest } from "next/server";
import { destroySession, json, trustedOrigin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!trustedOrigin(req)) return json({ error: "forbidden" }, 403);
  await destroySession(req);
  return json({ ok: true });
}
