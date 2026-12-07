import type { FilterKey, FilterLine, FilterRelax, FiltersRequest, FiltersResponse } from "../../domaine/base/types";
import { fold, joinFr, wordIndex } from "../../../../packages/socle/domaine/transverse/text";
import { BadRequest, perSnapshot, withDb, type Snapshot } from "./shared";

// POST /filtres — Speedway 03b « Affiner la recherche » : what each filter of a launched campaign
// removes in the base, so that the assistant can say which one is the most restrictive and how to
// open the search (« sans la localisation, 312 profils au lieu de 47 »).
//
// A profile passes when it holds one of the checked target roles (role or headline, whole words, as
// POST /compter) with one of that target's skills when it has some, the years asked, and what the
// base can read in the fields as typed: a city (its area), an area or a region; languages, with a
// level when one is said (« courant ») ; sectors ; freelance. Anything the base does not know (type
// of contract other than freelance, a place it cannot find) is listed but filters nothing.

interface FilterProfile {
  role: string;
  headline: string;
  skills: string[];
  years: number;
  area: string | null;
  region: string | null;
  sector: string;
  /** Folded language → rank of its level (see LEVELS). */
  languages: Map<string, number>;
  freelance: boolean;
}

interface Place {
  /** Folded name looked for in the text. */
  needle: string;
  /** What it means in the base. */
  level: "area" | "region";
  value: string;
  /** Region of the area (the wider version of the filter). */
  region?: string;
}

interface FilterIndex {
  profiles: FilterProfile[];
  byRole: Map<string, Int32Array>;
  /** Cities, areas and regions of the base, longest first (« Saint-Étienne » before « Étienne »). */
  places: Place[];
  /** Languages of the base: folded → as written. */
  languageNames: Map<string, string>;
  sectors: { needle: string; value: string }[];
}

/** Levels of the base, from the weakest. */
const LEVELS: Record<string, number> = {
  notions: 1,
  professionnel: 2,
  "capacite professionnelle complete": 3,
  courant: 4,
  bilingue: 5,
  "langue maternelle": 6,
};

const LEVEL_LABEL: Record<number, string> = { 2: "professionnel", 4: "courant", 5: "bilingue" };

const indexOf = perSnapshot<FilterIndex>(() =>
  withDb((db) => {
    const rows = db.prepare(`SELECT role, headline, skills, years, city, area, region, sector, languages, freelance FROM profiles`).all() as unknown as {
      role: string;
      headline: string;
      skills: string;
      years: number;
      city: string | null;
      area: string | null;
      region: string | null;
      sector: string;
      languages: string;
      freelance: number;
    }[];
    const places = new Map<string, Place>();
    const languageNames = new Map<string, string>();
    const sectors = new Map<string, string>();
    const profiles = rows.map((r) => {
      if (r.city && r.area && r.region && r.region !== "Étranger") {
        places.set(fold(r.city), { needle: fold(r.city), level: "area", value: r.area, region: r.region });
        places.set(fold(r.area), { needle: fold(r.area), level: "area", value: r.area, region: r.region });
        if (!places.has(fold(r.region))) places.set(fold(r.region), { needle: fold(r.region), level: "region", value: r.region });
      }
      sectors.set(fold(r.sector), r.sector);
      const languages = new Map<string, number>();
      for (const [name, level] of JSON.parse(r.languages) as [string, string][]) {
        languageNames.set(fold(name), name);
        languages.set(fold(name), LEVELS[fold(level)] ?? 1);
      }
      return {
        role: fold(r.role),
        headline: fold(r.headline),
        skills: (JSON.parse(r.skills) as string[]).map(fold),
        years: r.years,
        area: r.area,
        region: r.region,
        sector: r.sector,
        languages,
        freelance: r.freelance === 1,
      };
    });
    // « Lyon et environs » and the city « Lyon »: the area wins (same meaning, longest first).
    return {
      profiles,
      byRole: new Map(),
      places: [...places.values()].sort((a, b) => b.needle.length - a.needle.length),
      languageNames,
      sectors: [...sectors].map(([needle, value]) => ({ needle, value })),
    };
  }),
);

function withRole(index: FilterIndex, role: string): Int32Array {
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

// ---------- Reading the fields as typed ----------

const ANYWHERE = /t[ée]l[ée]travail|remote|[àa] distance|toute la france|france enti[èe]re|indiff[ée]rent|peu importe/i;

function readPlaces(index: FilterIndex, text: string): Place[] {
  let hay = fold(text);
  const found: Place[] = [];
  for (const p of index.places) {
    const at = wordIndex(hay, p.needle);
    if (at < 0) continue;
    if (!found.some((f) => f.level === p.level && f.value === p.value)) found.push(p);
    // A place found is taken out, so that « Lyon et environs » is not read again as « Lyon ».
    hay = hay.slice(0, at) + " ".repeat(p.needle.length) + hay.slice(at + p.needle.length);
  }
  return found;
}

function askedLevel(text: string): number {
  const t = fold(text);
  if (/bilingue|natif|native|maternelle|\bc2\b/.test(t)) return 5;
  if (/courant|fluent|fluide|\bc1\b/.test(t)) return 4;
  if (/professionnel|operationnel|bon niveau|\bb2\b/.test(t)) return 2;
  return 0;
}

function readLanguages(index: FilterIndex, text: string): string[] {
  const hay = fold(text);
  return [...index.languageNames.keys()].filter((l) => wordIndex(hay, l) >= 0);
}

function readSectors(index: FilterIndex, text: string): string[] {
  const hay = fold(text);
  // « banques », « assurances »: the start of the word is enough.
  return index.sectors.filter((s) => hay.includes(s.needle)).map((s) => s.value);
}

const FREELANCE = /free-?lance|ind[ée]pendant|portage/i;

function yearsLabel(min: number, max: number): string {
  return max >= 20 ? `${min} à 20 ans et plus` : `${min} à ${max} ans`;
}

// ---------- Counting ----------

type Check = (p: FilterProfile) => boolean;

interface Filter {
  key: Exclude<FilterKey, "profile" | "skills">;
  ok: Check;
  relaxed?: { check: Check; label: string; value: string; kind: FilterRelax["kind"] };
}

interface Target {
  id: string;
  title: string;
  members: Set<number>;
  skills: string[];
  checked: boolean;
}

/** Same word, one inside the other as whole words (« AWS » in « AWS Lambda », « Excel » in « Excel avancé »). */
function hasSkill(p: FilterProfile, wanted: string[]): boolean {
  return p.skills.some((s) => wanted.some((w) => s === w || wordIndex(s, w) >= 0 || (s.length >= 3 && wordIndex(w, s) >= 0)));
}

function isStrings(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((s) => typeof s === "string");
}

function read(body: Partial<FiltersRequest>): FiltersRequest {
  if (!Array.isArray(body.targets)) throw new BadRequest("Profils cibles attendus (targets).");
  for (const t of body.targets) {
    if (!t || typeof t.id !== "string" || typeof t.title !== "string" || !isStrings(t.roles) || (t.skills !== undefined && !isStrings(t.skills)))
      throw new BadRequest("Chaque profil cible attend { id, title, roles, skills?, checked }.");
  }
  const e = body.experience;
  if (e !== undefined && (typeof e?.min !== "number" || typeof e?.max !== "number")) throw new BadRequest("Expérience attendue : { min, max }.");
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : undefined);
  return {
    targets: body.targets.slice(0, 12),
    ...(e ? { experience: e } : {}),
    location: text(body.location),
    languages: text(body.languages),
    sectors: text(body.sectors),
    contract: text(body.contract),
  };
}

export function filtersBase(snap: Snapshot, body: Partial<FiltersRequest>): FiltersResponse {
  const started = performance.now();
  const request = read(body);
  const index = indexOf(snap);
  const { profiles } = index;

  const targets: Target[] = request.targets.map((t) => {
    const members = new Set<number>();
    for (const role of t.roles) for (const i of withRole(index, role)) members.add(i);
    return { id: t.id, title: t.title, members, skills: (t.skills ?? []).map((s) => fold(s.trim())).filter(Boolean), checked: t.checked };
  });
  const checked = targets.filter((t) => t.checked);
  const pool = new Set<number>();
  for (const t of targets) for (const i of t.members) pool.add(i);

  const lines: FilterLine[] = [];
  const filters: Filter[] = [];

  // Experience.
  const e = request.experience;
  if (e) {
    const min = e.min;
    const max = e.max >= 20 ? Infinity : e.max;
    const applied = min > 0 || max !== Infinity;
    const wideMin = Math.max(0, min - 2);
    const wideMax = e.max >= 20 ? 20 : Math.min(20, e.max + 3);
    if (applied) {
      filters.push({
        key: "experience",
        ok: (p) => p.years >= min && p.years <= max,
        relaxed: {
          check: (p) => p.years >= wideMin && (wideMax >= 20 || p.years <= wideMax),
          label: yearsLabel(wideMin, wideMax),
          value: yearsLabel(wideMin, wideMax),
          kind: "replace",
        },
      });
    }
    lines.push({
      key: "experience",
      label: "Expérience",
      value: yearsLabel(e.min, e.max),
      read: applied ? yearsLabel(e.min, e.max) : "toutes les expériences",
      applied,
    });
  }

  // Location.
  if (request.location) {
    const places = readPlaces(index, request.location);
    const anywhere = ANYWHERE.test(request.location) && places.length === 0;
    if (places.length && !anywhere) {
      const areas = new Set(places.filter((p) => p.level === "area").map((p) => p.value));
      const regions = new Set(places.filter((p) => p.level === "region").map((p) => p.value));
      const wider = new Set([...regions, ...places.filter((p) => p.level === "area").map((p) => p.region!)]);
      const onlyRegions = areas.size === 0;
      filters.push({
        key: "location",
        ok: (p) => (p.area !== null && areas.has(p.area)) || (p.region !== null && regions.has(p.region)),
        relaxed: onlyRegions
          ? { check: () => true, label: "Toute la France", value: request.location, kind: "remove" }
          : {
              check: (p) => p.region !== null && wider.has(p.region),
              label: `Toute la région ${joinFr([...wider])}`,
              value: joinFr([...wider]),
              kind: "replace",
            },
      });
      lines.push({ key: "location", label: "Localisation", value: request.location, read: joinFr([...areas, ...regions]), applied: true });
    } else {
      lines.push({
        key: "location",
        label: "Localisation",
        value: request.location,
        read: anywhere ? "à distance possible : tout le monde passe" : "lieu inconnu de la base : ne filtre pas",
        applied: false,
      });
    }
  }

  // Languages.
  if (request.languages) {
    const wanted = readLanguages(index, request.languages);
    const level = askedLevel(request.languages);
    if (wanted.length) {
      const names = wanted.map((l) => index.languageNames.get(l)!);
      const all =
        (min: number): Check =>
        (p) =>
          wanted.every((l) => (p.languages.get(l) ?? 0) >= Math.max(1, min));
      filters.push({
        key: "languages",
        ok: all(level),
        relaxed:
          level > 0
            ? { check: all(1), label: `${joinFr(names)}, tous niveaux`, value: joinFr(names), kind: "replace" }
            : { check: () => true, label: "Sans exiger de langue", value: request.languages, kind: "remove" },
      });
      lines.push({
        key: "languages",
        label: "Langues",
        value: request.languages,
        read: `${joinFr(names)}${level ? `, niveau ${LEVEL_LABEL[level]} au moins` : ""}`,
        applied: true,
      });
    } else {
      lines.push({ key: "languages", label: "Langues", value: request.languages, read: "langue inconnue de la base : ne filtre pas", applied: false });
    }
  }

  // Sectors.
  if (request.sectors) {
    const wanted = new Set(readSectors(index, request.sectors));
    if (wanted.size) {
      filters.push({
        key: "sectors",
        ok: (p) => wanted.has(p.sector),
        relaxed: { check: () => true, label: "Tous les secteurs", value: request.sectors, kind: "remove" },
      });
      lines.push({ key: "sectors", label: "Secteurs", value: request.sectors, read: joinFr([...wanted]), applied: true });
    } else {
      lines.push({ key: "sectors", label: "Secteurs", value: request.sectors, read: "secteur inconnu de la base : ne filtre pas", applied: false });
    }
  }

  // Contract: the base only knows who is freelance.
  if (request.contract) {
    if (FREELANCE.test(request.contract)) {
      filters.push({
        key: "contract",
        ok: (p) => p.freelance,
        relaxed: { check: () => true, label: "Salariés compris", value: request.contract, kind: "remove" },
      });
      lines.push({ key: "contract", label: "Type de contrat", value: request.contract, read: "indépendants seulement", applied: true });
    } else {
      lines.push({ key: "contract", label: "Type de contrat", value: request.contract, read: "la base ne filtre pas sur ce contrat", applied: false });
    }
  }

  /** Profiles passing with these targets, skills on or off, filters dropped or one relaxed. */
  const count = (among: Target[], o: { skills?: boolean; drop?: FilterKey[]; relax?: FilterKey } = {}): number => {
    const skillsOn = o.skills !== false;
    let n = 0;
    for (const i of pool) {
      const p = profiles[i];
      if (!among.some((t) => t.members.has(i) && (!skillsOn || t.skills.length === 0 || hasSkill(p, t.skills)))) continue;
      let ok = true;
      for (const f of filters) {
        if (o.drop?.includes(f.key)) continue;
        if (!(f.key === o.relax && f.relaxed ? f.relaxed.check(p) : f.ok(p))) {
          ok = false;
          break;
        }
      }
      if (ok) n++;
    }
    return n;
  };

  const total = count(checked);
  const rolesOnly = new Set<number>();
  for (const t of checked) for (const i of t.members) rolesOnly.add(i);

  // Skills (per target, as at launch).
  const withSkills = checked.filter((t) => t.skills.length);
  if (withSkills.length) {
    const asked = [...new Set(request.targets.filter((t) => t.checked).flatMap((t) => t.skills ?? []))];
    const without = count(checked, { skills: false });
    lines.push({
      key: "skills",
      label: "Compétences",
      value: asked.join(", "),
      read: `au moins une de : ${asked.join(", ")}`,
      applied: true,
      without,
      relax: { label: "Sans exiger ces compétences", value: asked.join(", "), kind: "remove", total: without },
    });
  }
  for (const line of lines) {
    if (!line.applied || line.key === "skills") continue;
    const f = filters.find((x) => x.key === line.key);
    line.without = count(checked, { drop: [line.key] });
    if (f?.relaxed) line.relax = { label: f.relaxed.label, value: f.relaxed.value, kind: f.relaxed.kind, total: count(checked, { relax: line.key }) };
  }

  const order: FilterKey[] = ["profile", "experience", "location", "skills", "languages", "sectors", "contract"];
  lines.unshift({
    key: "profile",
    label: checked.length > 1 ? "Profils cibles" : "Profil cible",
    value: checked.map((t) => t.title).join(", ") || "aucun profil coché",
    read: `${rolesOnly.size} profils de la base occupent ce poste`,
    applied: checked.length > 0,
  });
  lines.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

  const planB = targets.filter((t) => !t.checked).map((t) => ({ id: t.id, title: t.title, total: count([...checked, t]) }));

  // Two filters dropped together (« sans le contrat ni le secteur »): the assistant may weigh them as a pair.
  const dropped = lines.filter((l) => l.applied && l.without !== undefined).map((l) => l.key);
  const pairs: FiltersResponse["pairs"] = [];
  for (let a = 0; a < dropped.length; a++) {
    for (let b = a + 1; b < dropped.length; b++) {
      const keys: [FilterKey, FilterKey] = [dropped[a], dropped[b]];
      const skills = !keys.includes("skills");
      pairs.push({ keys, without: count(checked, { skills, drop: keys.filter((k) => k !== "skills") }) });
    }
  }
  pairs.sort((x, y) => y.without - x.without);
  return { total, roles: rolesOnly.size, lines, planB, pairs: pairs.slice(0, 6), ms: Math.round(performance.now() - started) };
}
