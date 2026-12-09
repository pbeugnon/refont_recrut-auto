import type { BaseConsultant, ConsultantsResponse } from "../../domaine/base/types";
import { fold, wordIndex } from "../../../../packages/socle/domaine/transverse/text";
import { intParam, listParam, moveDays, moveMaybe, perSnapshot, withDb, type Snapshot } from "./shared";
import { initialsOf, isWorkingDay, onDay, shortNameOf, unique } from "./text";

// GET /consultants?competences=a,b&metiers=x,y&disponible_avant=<ms>&limite=n
// 01e « D’abord chez Diametral »: the agency's own consultants who could hold the mission.
//
// A consultant is kept when their role matches one of `metiers` or they have one of
// `competences` (either is enough), and when they are free on or before `disponible_avant`.
// Relevance: a role named as asked weighs 3, a role whose words all belong to an asked one
// (« Architecte data » for « Architecte cloud data ») weighs 2, each skill asked weighs 1. The most
// relevant first, then the soonest available.

interface ConsultantFacts extends BaseConsultant {
  roleFolded: string;
  roleWords: string[];
  skillsFolded: string[];
  missionEndAt?: number;
}

const STOPWORDS = new Set(["de", "du", "des", "la", "le", "les", "et", "en", "d", "l", "a", "au", "aux", "fe", "se", "e", "rice", "euse"]);

function words(folded: string): string[] {
  return folded.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOPWORDS.has(w));
}

const consultantsOf = perSnapshot<ConsultantFacts[]>((snap) =>
  withDb((db) => {
    const rows = db
      .prepare(
        `SELECT c.id, c.first_name, c.last_name, c.role, c.years, c.skills, c.city, c.status, c.mission_end_ms, c.available_ms, c.tjm, co.name AS client
         FROM consultants c LEFT JOIN companies co ON co.id = c.client_id`,
      )
      .all() as unknown as {
      id: string;
      first_name: string;
      last_name: string;
      role: string;
      years: number;
      skills: string;
      city: string;
      status: "mission" | "intercontrat";
      mission_end_ms: number | null;
      available_ms: number;
      tjm: number;
      client: string | null;
    }[];
    return rows.map((r) => {
      const skills = unique(JSON.parse(r.skills) as string[]);
      const roleFolded = fold(r.role);
      return {
        id: r.id,
        name: `${r.first_name} ${r.last_name}`,
        shortName: shortNameOf(r.first_name, r.last_name),
        initials: initialsOf(r.first_name, r.last_name),
        role: r.role,
        years: r.years,
        skills,
        city: r.city,
        status: r.status,
        availability: "",
        availableAt: moveDays(r.available_ms, snap.shiftDays),
        tjm: r.tjm,
        ...(r.status === "mission" && r.client ? { client: r.client } : {}),
        roleFolded,
        roleWords: words(roleFolded),
        skillsFolded: skills.map(fold),
        missionEndAt: moveMaybe(r.mission_end_ms, snap.shiftDays),
      };
    });
  }),
);

/**
 * « disponible », « libre le 5 janvier » when the first free day is a working day, else the end
 * of the mission (« fin de mission le 19 décembre », a Saturday).
 */
function availabilityOf(c: ConsultantFacts, now: number): string {
  if (c.status === "intercontrat" || c.availableAt <= now) return "disponible";
  if (isWorkingDay(c.availableAt) || c.missionEndAt === undefined) return `libre ${onDay(c.availableAt, now)}`;
  return `fin de mission ${onDay(c.missionEndAt, now)}`;
}

/** 3: the role asked, or a more precise one; 2: a broader role, all of whose words were asked. */
function roleScore(c: ConsultantFacts, asked: { folded: string; words: string[] }[]): number {
  let best = 0;
  for (const a of asked) {
    if (!a.folded) continue;
    if (wordIndex(c.roleFolded, a.folded) >= 0) return 3;
    if (c.roleWords.length && c.roleWords.every((w) => a.words.includes(w))) best = 2;
  }
  return best;
}

export function consultantsBase(snap: Snapshot, params: URLSearchParams): ConsultantsResponse & { ms: number } {
  const started = performance.now();
  const now = Date.now();
  const skills = listParam(params.get("competences")).map(fold);
  const roles = listParam(params.get("metiers")).map((r) => {
    const folded = fold(r);
    return { folded, words: words(folded) };
  });
  const before = intParam(params.get("disponible_avant"), Infinity, 0, Number.MAX_SAFE_INTEGER);
  const limit = intParam(params.get("limite"), 10, 1, 100);
  const filtered = skills.length > 0 || roles.length > 0;

  const scored: { c: ConsultantFacts; score: number; role: boolean; skills: string[] }[] = [];
  for (const c of consultantsOf(snap)) {
    if (c.availableAt > before) continue;
    const role = roles.length ? roleScore(c, roles) : 0;
    const matched = c.skills.filter((_, i) => skills.some((w) => c.skillsFolded[i] === w || wordIndex(c.skillsFolded[i], w) >= 0));
    if (filtered && role === 0 && matched.length === 0) continue;
    scored.push({ c, score: role + matched.length, role: role > 0, skills: matched });
  }
  scored.sort((a, b) => b.score - a.score || a.c.availableAt - b.c.availableAt || a.c.name.localeCompare(b.c.name, "fr"));

  const results: BaseConsultant[] = scored.slice(0, limit).map(({ c, role, skills: matched }) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    initials: c.initials,
    role: c.role,
    years: c.years,
    skills: c.skills,
    city: c.city,
    status: c.status,
    availability: availabilityOf(c, now),
    availableAt: c.availableAt,
    tjm: c.tjm,
    ...(c.client ? { client: c.client } : {}),
    ...(filtered ? { matched: { ...(role ? { role: c.role } : {}), skills: matched } } : {}),
  }));
  return { total: scored.length, results, ms: Math.round(performance.now() - started) };
}
