import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { BaseFacets, BaseStatus } from "../../src/lib/base/types";
import type { BaseEntry } from "../../src/lib/transverse/search";

// What every route of /api/base shares: the file, the dates moved to today, the snapshot of the
// profiles kept in memory, and the caches rebuilt with it.

export const DAY = 86_400_000;
export const MIN = 60_000;
export const DB_PATH = resolve(process.cwd(), "data/speedway.db");

// ---------- Dates ----------
export function dayNumber(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}

export function moveDays(ms: number, days: number): number {
  if (!days) return ms;
  const d = new Date(ms);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** A nullable date of the base, moved to today's calendar. */
export function moveMaybe(ms: number | null | undefined, days: number): number | undefined {
  return ms === null || ms === undefined ? undefined : moveDays(ms, days);
}

// ---------- Snapshot (profiles in memory) ----------
export interface Snapshot {
  key: string;
  shiftDays: number;
  status: BaseStatus;
  entries: BaseEntry[];
  byId: Map<string, BaseEntry>;
  facets: BaseFacets;
}

/**
 * A value computed from the base once per snapshot (the file changed, or the server runs on a new
 * day and every date moves): the consultants, the campaigns, the index of the counter.
 */
export function perSnapshot<T>(build: (snap: Snapshot) => T): (snap: Snapshot) => T {
  let key: string | undefined;
  let value: T | undefined;
  return (snap) => {
    if (value === undefined || key !== snap.key) {
      value = build(snap);
      key = snap.key;
    }
    return value;
  };
}

// ---------- Database ----------
export function withDb<T>(fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

export function placeholders(n: number): string {
  return Array.from({ length: n }, () => "?").join(", ");
}

export function hash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- Errors ----------
/** Thrown by a route for an id the base does not know: answered with a 404. */
export class NotFound extends Error {}

/** Thrown by a route for a request it cannot read: answered with a 400. */
export class BadRequest extends Error {}

// ---------- Query strings ----------
/** « a,b , c » → ["a", "b", "c"]. */
export function listParam(value: string | null): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** A whole number of the query string, kept within [min, max]; `fallback` when absent or unreadable. */
export function intParam(value: string | null, fallback: number, min: number, max: number): number {
  const n = value === null || value.trim() === "" ? NaN : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
}
