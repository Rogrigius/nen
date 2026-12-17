import { NextRequest } from "next/server";
import { hasSession, json, trustedOrigin } from "@/lib/auth";
import { cleanEntries, cleanNotes, cleanReminders, loadAll, saveAll } from "@/lib/diary";

export const dynamic = "force-dynamic";

const MAX_BODY = 3 * 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!trustedOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!(await hasSession(req))) return json({ error: "unauthorized" }, 401);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413);
  let body: { entries?: unknown; notes?: unknown; reminders?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  await saveAll(cleanEntries(body.entries), cleanNotes(body.notes), cleanReminders(body.reminders));
  return json(await loadAll());
}
