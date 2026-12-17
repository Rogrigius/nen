import { sql } from "./db";

const CATS = new Set(["lyrica", "weed", "alcohol"]);
const REPEATS = new Set(["none", "daily", "weekly"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
export const MAX_ITEMS = 5000;

type Entry = {
  id: string; date: string; time: string; cat: string; kind: string; amount: number;
  unit: string; note: string; created: number; updated: number; deleted?: boolean;
};
type Note = { text: string; updated: number };
type Reminder = {
  id: string; date: string; time: string; text: string; repeat: string;
  created: number; updated: number; deleted?: boolean;
};

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function cleanEntries(list: unknown): Entry[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_ITEMS).flatMap((e) => {
    if (!e || typeof e.id !== "string" || e.id.length > 80 || !DATE.test(e.date) || !CATS.has(e.cat)) return [];
    return [{
      id: e.id, date: e.date, time: TIME.test(e.time) ? e.time : "", cat: e.cat,
      kind: str(e.kind, 40), amount: Math.max(0, Math.min(1e6, num(e.amount))), unit: str(e.unit, 20),
      note: str(e.note, 2000), created: num(e.created), updated: num(e.updated), deleted: !!e.deleted,
    }];
  });
}

export function cleanNotes(obj: unknown): [string, Note][] {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  return Object.entries(obj as Record<string, { text?: unknown; updated?: unknown }>)
    .slice(0, MAX_ITEMS)
    .flatMap(([date, n]) => (DATE.test(date) && n ? [[date, { text: str(n.text, 10000), updated: num(n.updated) }] as [string, Note]] : []));
}

export function cleanReminders(list: unknown): Reminder[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_ITEMS).flatMap((r) => {
    if (!r || typeof r.id !== "string" || r.id.length > 80 || !DATE.test(r.date) || !TIME.test(r.time)) return [];
    return [{
      id: r.id, date: r.date, time: r.time, text: str(r.text, 2000),
      repeat: REPEATS.has(r.repeat) ? r.repeat : "none",
      created: num(r.created), updated: num(r.updated), deleted: !!r.deleted,
    }];
  });
}

// Побеждает более поздняя правка, поэтому два телефона могут писать одновременно
export async function saveAll(entries: Entry[], notes: [string, Note][], reminders: Reminder[]) {
  for (const e of entries) {
    await sql(
      `insert into entries (id, date, time, cat, kind, amount, unit, note, created, updated, deleted)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (id) do update set date = excluded.date, time = excluded.time, cat = excluded.cat,
         kind = excluded.kind, amount = excluded.amount, unit = excluded.unit, note = excluded.note,
         updated = excluded.updated, deleted = excluded.deleted
       where entries.updated < excluded.updated`,
      [e.id, e.date, e.time, e.cat, e.kind, e.amount, e.unit, e.note, e.created, e.updated, e.deleted],
    );
  }
  for (const [date, n] of notes) {
    await sql(
      `insert into notes (date, text, updated) values ($1, $2, $3)
       on conflict (date) do update set text = excluded.text, updated = excluded.updated
       where notes.updated < excluded.updated`,
      [date, n.text, n.updated],
    );
  }
  for (const r of reminders) {
    await sql(
      `insert into reminders (id, date, time, text, repeat, created, updated, deleted)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do update set date = excluded.date, time = excluded.time, text = excluded.text,
         repeat = excluded.repeat, updated = excluded.updated, deleted = excluded.deleted
       where reminders.updated < excluded.updated`,
      [r.id, r.date, r.time, r.text, r.repeat, r.created, r.updated, r.deleted],
    );
  }
}

export async function loadAll() {
  const entries = (await sql<Record<string, unknown>>("select * from entries")).map((e) => ({
    id: e.id, date: e.date, time: e.time, cat: e.cat, kind: e.kind, amount: Number(e.amount),
    unit: e.unit, note: e.note, created: Number(e.created), updated: Number(e.updated),
    ...(e.deleted ? { deleted: true } : {}),
  }));
  const notes: Record<string, Note> = {};
  for (const n of await sql<Record<string, unknown>>("select * from notes")) {
    notes[String(n.date)] = { text: String(n.text), updated: Number(n.updated) };
  }
  const reminders = (await sql<Record<string, unknown>>("select * from reminders")).map((r) => ({
    id: r.id, date: r.date, time: r.time, text: r.text, repeat: r.repeat,
    created: Number(r.created), updated: Number(r.updated),
    ...(r.deleted ? { deleted: true } : {}),
  }));
  return { version: 1, entries, notes, reminders };
}
