import type { TargetQuery } from "../../../scoping/domaine/data/need";
import type { CountRequest, CountResponse } from "../../domaine/base/types";
import { fold, wordIndex } from "../../../../packages/socle/domaine/transverse/text";
import { BadRequest, perSnapshot, withDb, type Snapshot } from "./shared";

// POST /compter — « N profils de votre base correspondent » (01·0, 01, 01b, 01e).
//
// A profile matches a target when its current role or its headline contains one of the target's
// roles as whole words (accent- and case-blind), has at least one of its skills when skills are
// given (same word, or contained as whole words: « AWS » in « AWS Lambda »), and has the years
// asked (max 20 = « 20 ans et plus »: no upper bound). Every target is counted; the totals only
// cover the checked ones. Everything runs in memory: an index of the base built once per
// snapshot, then the profiles of each role, remembered.

/**
 * « Puis environ 315 profils à analyser sur LinkedIn »: the market outside the base is not known
 * to Speedway, so it is estimated from the base with the ratio of the mockup (47 profiles of the
 * base for about 315 on LinkedIn, the market totals of the three targets: 180 + 95 + 40).
 */
const LINKEDIN_PER_BASE_PROFILE = 315 / 47;

interface CountProfile {
  role: string;
  headline: string;
  skills: string[];
  years: number;
  inContact: boolean;
  toResume: boolean;
}

interface CountIndex {
  profiles: CountProfile[];
  /** Folded role → indexes of the profiles whose role or headline contains it. */
  byRole: Map<string, Int32Array>;
}

const indexOf = perSnapshot<CountIndex>(() =>
  withDb((db) => {
    const resuming = new Set(
      (db.prepare(`SELECT DISTINCT profile_id FROM relations WHERE status = 'active'`).all() as { profile_id: string }[]).map((r) => r.profile_id),
    );
    const rows = db.prepare(`SELECT id, role, headline, skills, years, situation FROM profiles`).all() as unknown as {
      id: string;
      role: string;
      headline: string;
      skills: string;
      years: number;
      situation: string;
    }[];
    return {
      profiles: rows.map((r) => ({
        role: fold(r.role),
        headline: fold(r.headline),
        skills: (JSON.parse(r.skills) as string[]).map(fold),
        years: r.years,
        inContact: r.situation === "contacted" || r.situation === "campaign",
        toResume: resuming.has(r.id),
      })),
      byRole: new Map(),
    };
  }),
);

function withRole(index: CountIndex, role: string): Int32Array {
  const needle = fold(role.trim());
  const known = index.byRole.get(needle);
  if (known) return known;
  const found: number[] = [];
  if (needle) {
    index.profiles.forEach((p, i) => {
      if (wordIndex(p.role, needle) >= 0 || wordIndex(p.headline, needle) >= 0) found.push(i);
    });
  }
  const list = Int32Array.from(found);
  if (index.byRole.size > 500) index.byRole.clear();
  index.byRole.set(needle, list);
  return list;
}

/** Profiles of the base whose role or headline names `role` (any experience). */
export function profilesWithRole(snap: Snapshot, role: string): number {
  return withRole(indexOf(snap), role).length;
}

function hasSkill(p: CountProfile, wanted: string[]): boolean {
  return p.skills.some((s) => wanted.some((w) => s === w || wordIndex(s, w) >= 0));
}

/** Indexes of the profiles matching one target. */
function matching(index: CountIndex, query: TargetQuery, min: number, max: number): Set<number> {
  const wanted = (query.skills ?? []).map((s) => fold(s.trim())).filter(Boolean);
  const out = new Set<number>();
  for (const role of query.roles) {
    for (const i of withRole(index, role)) {
      if (out.has(i)) continue;
      const p = index.profiles[i];
      if (p.years < min || p.years > max) continue;
      if (wanted.length && !hasSkill(p, wanted)) continue;
      out.add(i);
    }
  }
  return out;
}

function isStrings(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((s) => typeof s === "string");
}

function read(body: Partial<CountRequest>): CountRequest {
  if (!Array.isArray(body.targets)) throw new BadRequest("Profils cibles attendus (targets).");
  for (const t of body.targets) {
    if (!t || typeof t.id !== "string" || !t.query || !isStrings(t.query.roles) || (t.query.skills !== undefined && !isStrings(t.query.skills)))
      throw new BadRequest("Chaque profil cible attend un id et une requête { roles, skills? }.");
  }
  const e = body.experience;
  if (e !== undefined && (typeof e?.min !== "number" || typeof e?.max !== "number")) throw new BadRequest("Expérience attendue : { min, max }.");
  return { targets: body.targets, ...(e ? { experience: e } : {}) };
}

export function countBase(snap: Snapshot, body: Partial<CountRequest>): CountResponse {
  const started = performance.now();
  const request = read(body);
  const index = indexOf(snap);
  const min = request.experience?.min ?? 0;
  const max = !request.experience || request.experience.max >= 20 ? Infinity : request.experience.max;

  const perTarget: Record<string, number> = {};
  const union = new Set<number>();
  for (const t of request.targets) {
    const found = matching(index, t.query, min, max);
    perTarget[t.id] = found.size;
    if (t.checked) for (const i of found) union.add(i);
  }
  let inContact = 0;
  let toResume = 0;
  for (const i of union) {
    const p = index.profiles[i];
    if (p.inContact) inContact++;
    if (p.toResume) toResume++;
  }
  const total = union.size;
  return {
    perTarget,
    total,
    inContact,
    toResume,
    linkedin: Math.round((total * LINKEDIN_PER_BASE_PROFILE) / 5) * 5,
    ms: Math.round(performance.now() - started),
  };
}
