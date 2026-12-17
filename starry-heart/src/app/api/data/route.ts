import { NextRequest } from "next/server";
import { hasSession, json } from "@/lib/auth";
import { loadAll } from "@/lib/diary";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await hasSession(req))) return json({ error: "unauthorized" }, 401);
  return json(await loadAll());
}
