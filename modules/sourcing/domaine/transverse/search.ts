import { FIELD_BY_KEY, missingRequired, type FieldKey, type FieldValues } from "../../../../packages/socle/domaine/data/fields";
import type { PoolProfile } from "../data/pool";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import type { BaseInfo } from "../base/types";
import { profileOf } from "../../../../packages/socle/domaine/profiles";
import { extractFields } from "../../../scoping/domaine/scoping/mockTransport";
import { containsWord, fold, joinFr, wordIndex } from "../../../../packages/socle/domaine/transverse/text";

// 15 · Base de profils: natural-language search over every profile known to Speedway.
// The understanding reuses the scoping extractors (verbatim substrings, REC-212); the matching
// is a simple relevance score. Diplôme sensible: the degree and the school are never read,
// filtered, sorted nor shown here.

// ---------- Skills vocabulary ----------
const SKILLS = [
  "Consolidation IFRS", "Machine learning", "Méthodes agiles", "Management d’équipe", "Gouvernance des données", "Excel avancé",
  "Power BI", "US GAAP", "Node.js", "Python", "SQL", "dbt", "Snowflake", "Databricks", "Airflow", "Spark", "AWS", "GCP", "Azure",
  "Kafka", "Terraform", "Tableau", "Looker", "SAP", "IFRS", "TypeScript", "React", "Java", "Kubernetes", "Docker", "Scrum", "Jira",
  "PostgreSQL", "Git", "Excel", "Salesforce",
];
const ALIASES: Record<string, string> = {
  agile: "Méthodes agiles",
  agiles: "Méthodes agiles",
  ml: "Machine learning",
  powerbi: "Power BI",
  postgres: "PostgreSQL",
  k8s: "Kubernetes",
  node: "Node.js",
  "management d'equipe": "Management d’équipe",
};
let VOCAB: { term: string; skill: string }[] = [
  ...SKILLS.map((s) => ({ term: fold(s), skill: s })),
  ...Object.entries(ALIASES).map(([term, skill]) => ({ term: fold(term), skill })),
].sort((a, b) => b.term.length - a.term.length);

let vocabularyVersion = 0;

/**
 * Adds the skills of the base (/api/base) to the vocabulary, so that « Splunk » or « SAP FI » are
 * understood as skills. Returns the version of the vocabulary, to recompute what depends on it.
 */
export function extendSkills(skills: string[]): number {
  const known = new Set(VOCAB.map((v) => v.term));
  const added = skills.filter((s) => s.length > 1 && !known.has(fold(s)));
  if (!added.length) return vocabularyVersion;
  VOCAB = [...VOCAB, ...added.map((s) => ({ term: fold(s), skill: s }))].sort((a, b) => b.term.length - a.term.length);
  SKILLS_IN_TEXT.clear();
  return ++vocabularyVersion;
}

interface Found {
  skill: string;
  start: number;
  end: number;
}

function findSkills(text: string): Found[] {
  const hay = fold(text);
  const found: Found[] = [];
  for (const { term, skill } of VOCAB) {
    let i = wordIndex(hay, term);
    while (i >= 0) {
      const end = i + term.length;
      if (!found.some((f) => i < f.end && end > f.start)) found.push({ skill, start: i, end });
      i = wordIndex(hay, term, end);
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

const SKILLS_IN_TEXT = new Map<string, string[]>();

/** Known skills mentioned in a text, in reading order (canonical spelling). Do not mutate the result. */
export function skillsInText(text: string): string[] {
  // The same criterion is read against every profile of the base: remember it.
  const known = SKILLS_IN_TEXT.get(text);
  if (known) return known;
  const skills = [...new Set(findSkills(text).map((f) => f.skill))];
  if (text.length <= 200) {
    if (SKILLS_IN_TEXT.size > 5_000) SKILLS_IN_TEXT.clear();
    SKILLS_IN_TEXT.set(text, skills);
  }
  return skills;
}

// ---------- Sectors, cities, languages ----------
const COMPANY_SECTOR: Record<string, string> = {
  "Banque Saône": "Banque",
  "Crédit des Alpes": "Banque",
  "Néobanque Ilot": "Banque",
  "Banque des Flandres": "Banque",
  "Fintech Arpège": "Fintech",
  "Assurances Lumière": "Assurance",
  "Mutuelle du Rhône": "Assurance",
  "Mutuelle Atlantique": "Assurance",
  "Groupe Hexa": "Industrie",
  "Groupe Rhodanien": "Industrie",
  "Biscuiterie des Monts": "Industrie",
  "Énergies du Rhône": "Énergie",
  "Atelier Numérique": "Numérique",
  "Studio Pixel": "Numérique",
  "Lyonnaise de Services": "Services",
  "Transports Confluence": "Transport et logistique",
  "Logistique Garonne": "Transport et logistique",
  "Cabinet Vauban Conseil": "Conseil",
};
const SECTOR_STEMS: Record<string, string[]> = {
  Banque: ["banq", "bancaire"],
  Fintech: ["fintech"],
  Assurance: ["assur", "mutuelle"],
  Industrie: ["industri"],
  Énergie: ["energ"],
  Numérique: ["numerique", "digital", "tech"],
  Services: ["service"],
  "Transport et logistique": ["transport", "logisti"],
  Conseil: ["conseil", "esn"],
  // Sectors of the base (/api/base).
  Distribution: ["distribution", "retail", "commerce"],
  Santé: ["sante", "pharma", "medical", "hopital"],
  "Secteur public": ["public", "administration", "collectivite"],
  Télécoms: ["telecom"],
  Agroalimentaire: ["agroalimentaire", "agro"],
  "BTP et immobilier": ["btp", "immobili", "construction"],
};

export function sectorOf(company: string): string {
  return COMPANY_SECTOR[company] ?? "Autre";
}

const METRO: string[][] = [
  ["lyon", "villeurbanne", "ecully", "caluire", "bron", "venissieux"],
  ["paris", "boulogne-billancourt", "levallois", "la defense", "neuilly", "issy-les-moulineaux"],
  ["nantes", "saint-herblain", "reze"],
  ["bordeaux", "merignac", "pessac"],
  ["lille", "roubaix", "villeneuve-d'ascq"],
];
const CITY_RE = /\b(lyon|paris|nantes|bordeaux|lille|grenoble|toulouse|marseille|rennes|strasbourg|villeurbanne|montpellier|nice)\b/iu;

const LANGS = ["anglais", "allemand", "espagnol", "italien", "neerlandais", "portugais", "chinois", "arabe"];

// ---------- Seniority ----------
export const SENIORITY_BUCKETS: { id: string; label: string; test: (years: number) => boolean }[] = [
  { id: "lt3", label: "Moins de 3 ans", test: (y) => y < 3 },
  { id: "3-7", label: "3 à 7 ans", test: (y) => y >= 3 && y <= 7 },
  { id: "8-12", label: "8 à 12 ans", test: (y) => y >= 8 && y <= 12 },
  { id: "13-20", label: "13 à 20 ans", test: (y) => y >= 13 && y <= 20 },
  { id: "gt20", label: "Plus de 20 ans", test: (y) => y > 20 },
];

function yearsWanted(value: string): [number, number] | undefined {
  const v = fold(value);
  const nums = v.match(/\d+/g)?.map(Number) ?? [];
  if (nums.length >= 2) return [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
  if (nums.length === 1) {
    if (/au moins|minimum|plus de|et plus/.test(v)) return [nums[0], 99];
    return [nums[0] - 2, nums[0] + 2];
  }
  if (/senior/.test(v)) return [8, 99];
  if (/junior/.test(v)) return [0, 3];
  if (/confirme/.test(v)) return [4, 9];
  return undefined;
}

// ---------- Understanding the search ----------
export type CriterionKey = "title" | "location" | "skills" | "seniority" | "languages" | "sectors" | "currentCompanies" | "excludedCompanies";

export interface Criterion {
  key: CriterionKey;
  label: string;
  /** The recruiter's words, as typed (REC-212). */
  value: string;
}

const ORDER: CriterionKey[] = ["title", "location", "skills", "seniority", "languages", "sectors", "currentCompanies", "excludedCompanies"];

const TITLE_LEAD = /^\s*(?:je\s+)?(?:cherche|recherche|recrute|trouver?|il me faut|besoin d['’]|qui est)\s*(?:une?\s+|des\s+|les?\s+|la\s+|d['’]\s*|l['’])?/iu;
const TITLE_STOP =
  /\s+(?:à|a|au|aux|sur|qui|avec|en|basée?s?|située?s?|localisée?s?|dans|pour|chez|ayant|connaissant|maîtrisant|parlant|bilingue|senior|junior|confirmée?|expérimentée?|minimum|d['’]au\s+moins|plus\s+de)(?=[\s,.;]|$)|\s+\d|\s*[,.;(]/iu;
const ROLE_HINT =
  /\b(data|head|lead|chief|chef|responsable|directeur|directrice|director|manager|engineer|ingénieure?|développeur|développeuse|developer|dev|product|owner|scrum|analyst|analyste|scientist|architecte?|consultante?|contrôleur|contrôleuse|controller|daf|cfo|cto|trésorier|trésorière|comptable|tech|devops|bi|analytics|designer|juriste|marketing|commerciale?)\b/iu;

/** « head of data » in « head of data à Lyon qui connaît Snowflake ». */
function titleOf(query: string): string | undefined {
  const rest = query.replace(TITLE_LEAD, "");
  const stop = rest.search(TITLE_STOP);
  let title = (stop >= 0 ? rest.slice(0, stop) : rest).trim();
  const skill = findSkills(title)[0];
  if (skill) {
    if (skill.start === 0) return undefined;
    title = title.slice(0, skill.start).trim();
  }
  if (!title || title.length > 60 || !ROLE_HINT.test(title)) return undefined;
  return title;
}

/** Cuts what follows the skills in the same clause (« Snowflake et dbt, à Lyon » → « Snowflake et dbt »,
 *  « java junior » → « java »: the seniority is a criterion of its own). */
function trimSkills(value: string): string {
  const cut = value.search(
    /\s+(?:à|au|sur|basée?|dans|chez|pour|qui)\s|,\s*(?:à|basée?|dans|chez|en)\s|\s+(?:junior|senior|confirmée?|expérimentée?)(?=[\s,.;]|$)|\s+\d+\s*ans(?=[\s,.;]|$)/iu,
  );
  return (cut > 0 ? value.slice(0, cut) : value).trim();
}

export function understand(query: string): Criterion[] {
  const q = query.trim();
  if (!q) return [];
  const found = extractFields(q);
  const values: Partial<Record<CriterionKey, string>> = {};

  values.title = titleOf(q);
  values.location = found.location ?? q.match(CITY_RE)?.[1];
  if (found.skills) values.skills = trimSkills(found.skills);
  else {
    const f = findSkills(q);
    if (f.length) values.skills = q.slice(f[0].start, f[f.length - 1].end);
  }
  values.seniority = found.seniority;
  values.languages = found.languages;
  values.currentCompanies = found.currentCompanies ?? q.match(/\bchez\s+(\p{Lu}[\p{L}'’-]*(?:\s+(?:de|des|du)?\s*\p{Lu}[\p{L}'’-]*)*)/u)?.[1];
  values.excludedCompanies = found.excludedCompanies;
  values.sectors = found.sectors;
  if (!values.sectors) {
    // Lower case only, so that « Banque Saône » stays a company.
    const m = q.match(
      /(?:^|[\s,])(bancaire|banques?|assurances?|mutuelles?|industrie(?:lle|l)?s?|fintechs?|énergie|conseil|distribution|numérique|santé|pharma|secteur public|télécoms?|agroalimentaire|btp|immobilier)(?=$|[\s,.;])/u,
    );
    if (m) values.sectors = m[1];
  }

  return ORDER.filter((k) => values[k]).map((key) => ({
    key,
    label: key === "title" ? "Poste" : FIELD_BY_KEY[key].label,
    value: values[key]!,
  }));
}

// ---------- Entries of the base ----------
export interface Membership {
  campaign: Campaign;
  candidate: Candidate;
}

export interface BaseEntry {
  /** One person: name and current company. */
  key: string;
  candidate: Candidate;
  memberships: Membership[];
  pool?: PoolProfile;
  /** A profile of the Speedway base (data/speedway.db, served by /api/base). */
  base?: BaseInfo;
  readOn: number;
  skills: string[];
  languages: { name: string; level: string }[];
  sector: string;
  experiences: { title: string; company: string; period: string }[];
}

export type Situation = "campaign" | "contacted" | "aside" | "never";

export const SITUATION_LABEL: Record<Situation, string> = {
  campaign: "Dans un projet",
  contacted: "Déjà contacté·e",
  aside: "Mis·e de côté",
  never: "Jamais contacté·e",
};

export function situationOf(e: BaseEntry): Situation {
  if (e.memberships.length) return "campaign";
  if (e.base) return e.base.situation;
  return e.pool?.situation === "aside" ? "aside" : "never";
}

export function situationText(e: BaseEntry): string {
  const n = e.memberships.length + (e.base?.live ?? 0);
  if (n) return `${n} projet${n > 1 ? "s" : ""}`;
  return SITUATION_LABEL[situationOf(e)];
}

/** One person across the campaigns, the pool and the base: name and current company. */
export function entryKey(name: string, company: string): string {
  return `${fold(name)}|${fold(company)}`;
}

const DATA_ROLE = /data|\bbi\b|analytics|analyst|scien|machine learning|platform/i;

/** « janv. 2021 – aujourd’hui · 5 ans » → « depuis 2021 »; « janv. 2019 – déc. 2020 · 2 ans » → « 2019 – 2020 ». */
function shortPeriod(period: string): string {
  const span = period.split(" · ")[0].replace(/\p{L}+\.\s+/gu, "");
  return /aujourd/.test(span) ? `depuis ${span.replace(/\s*–\s*aujourd.*$/u, "")}` : span;
}

function identity(x: Candidate): string {
  return entryKey(x.name, x.company);
}

function makeEntry(x: Candidate, memberships: Membership[], pool: PoolProfile | undefined, readOn: number): BaseEntry {
  const ref = pool?.candidate ?? x;
  const p = profileOf(ref);
  let skills = skillsInText(ref.why);
  if (DATA_ROLE.test(ref.role)) {
    skills = [...skills, ...(p.experiences[0]?.roles[0]?.tags ?? []), ...p.skills.tech, ...p.skills.know];
  } else if (/équipe de/.test(ref.why)) {
    skills = [...skills, "Management d’équipe"];
  }
  const experiences = p.experiences
    .flatMap((exp, i) =>
      exp.roles.map((r, j) => ({
        title: r.title,
        company: exp.company,
        period: `${shortPeriod(r.period)}${i === 0 && j === 0 && ref.location ? ` · ${ref.location}` : ""}`,
      })),
    )
    .slice(0, 3);
  return {
    key: identity(x),
    candidate: x,
    memberships,
    pool,
    readOn,
    skills: [...new Set(skills)].slice(0, 8),
    languages: p.languages,
    sector: sectorOf(ref.company),
    experiences,
  };
}

/** Every person known to Speedway: candidates of every campaign, then the pool. */
export function buildEntries(campaigns: Campaign[], pool: PoolProfile[]): BaseEntry[] {
  const byKey = new Map<string, { x: Candidate; memberships: Membership[]; readOn: number; pool?: PoolProfile }>();
  for (const c of campaigns) {
    for (const x of c.candidates) {
      const key = identity(x);
      const e = byKey.get(key);
      if (e) e.memberships.push({ campaign: c, candidate: x });
      else byKey.set(key, { x, memberships: [{ campaign: c, candidate: x }], readOn: c.launchedAt ?? c.createdAt });
    }
  }
  for (const p of pool) {
    const key = identity(p.candidate);
    const e = byKey.get(key);
    if (e) e.pool = p;
    else byKey.set(key, { x: p.candidate, memberships: [], readOn: p.readOn, pool: p });
  }
  return [...byKey.values()].map((e) => makeEntry(e.x, e.memberships, e.pool, e.readOn));
}

// ---------- Matching ----------
export interface Hits {
  role: string[];
  company: boolean;
  location: boolean;
  years: boolean;
  skills: string[];
}

export interface Result {
  entry: BaseEntry;
  score: number;
  hits: Hits;
}

const STOPWORDS = new Set(["of", "de", "du", "des", "la", "le", "les", "the", "and", "et", "en", "&", "d", "l", "un", "une", "a"]);

function cityParts(value: string): string[] {
  return value
    .split(/\s+ou\s+|,|\s+et\s+/iu)
    .map((s) => fold(s.replace(/^(?:en|à|sur)\s+/iu, "").trim()))
    .filter((s) => s && !/teletravail|remote|distance/.test(s));
}

function skillMatches(entrySkills: string[], value: string): string[] {
  const wanted = skillsInText(value);
  if (wanted.length) return entrySkills.filter((s) => wanted.some((w) => fold(s) === fold(w) || containsWord(s, w)));
  // Skills outside the vocabulary: compare the words as typed.
  const words = value.split(/,|\s+et\s+|\s+ou\s+|\//iu).map((w) => w.trim()).filter((w) => w.length > 1);
  return entrySkills.filter((s) => words.some((w) => containsWord(s, w)));
}

/** Relevance of an entry; null when an excluded company rules it out. */
export function matchEntry(e: BaseEntry, criteria: Criterion[]): Result | null {
  const x = e.candidate;
  const hits: Hits = { role: [], company: false, location: false, years: false, skills: [] };
  let score = 0;
  for (const c of criteria) {
    switch (c.key) {
      case "title": {
        const phrase = fold(c.value).replace(/\s+/g, " ").trim();
        if (wordIndex(fold(x.role), phrase) >= 0) {
          score += 3;
          hits.role.push(c.value);
        } else {
          const tokens = phrase.split(/[\s/-]+/).filter((t) => t.length > 1 && !STOPWORDS.has(t));
          const matched = tokens.filter((t) => wordIndex(fold(x.role), t) >= 0);
          score += Math.min(matched.length, 2);
          hits.role.push(...matched);
        }
        break;
      }
      case "location": {
        const loc = fold(x.location ?? "");
        if (!loc) break;
        for (const city of cityParts(c.value)) {
          if (loc === city || wordIndex(loc, city) >= 0) {
            score += 2;
            hits.location = true;
            break;
          }
          if (METRO.some((m) => m.includes(city) && m.includes(loc))) {
            score += 1.5;
            break;
          }
        }
        break;
      }
      case "skills": {
        const matched = skillMatches(e.skills, c.value);
        score += 2 * Math.min(matched.length, 3);
        hits.skills.push(...matched);
        break;
      }
      case "seniority": {
        const range = yearsWanted(c.value);
        if (range && x.years >= range[0] && x.years <= range[1]) {
          score += 1;
          hits.years = true;
        }
        break;
      }
      case "languages": {
        const v = fold(c.value);
        const wanted = LANGS.filter((l) => v.includes(l));
        if (!wanted.length && /bilingue/.test(v)) wanted.push("anglais");
        const spoken = e.languages.map((l) => fold(l.name));
        if (wanted.length && wanted.every((l) => spoken.includes(l))) score += 1;
        break;
      }
      case "sectors": {
        const v = fold(c.value);
        if ((SECTOR_STEMS[e.sector] ?? []).some((stem) => v.includes(stem))) score += 1;
        break;
      }
      case "currentCompanies":
        if (fold(c.value).includes(fold(x.company))) {
          score += 2;
          hits.company = true;
        }
        break;
      case "excludedCompanies":
        if (fold(c.value).includes(fold(x.company))) return null;
        break;
    }
  }
  return { entry: e, score, hits };
}

// ---------- Filters (fields of the brief only, never the school) ----------
export interface Filters {
  seniority: string[];
  languages: string[];
  sectors: string[];
  companies: string[];
  situation: Situation[];
}

export const NO_FILTERS: Filters = { seniority: [], languages: [], sectors: [], companies: [], situation: [] };

export function passesFilters(e: BaseEntry, f: Filters): boolean {
  if (f.seniority.length && !SENIORITY_BUCKETS.some((b) => f.seniority.includes(b.id) && b.test(e.candidate.years))) return false;
  if (f.languages.length && !f.languages.every((l) => e.languages.some((x) => x.name === l))) return false;
  if (f.sectors.length && !f.sectors.includes(e.sector)) return false;
  if (f.companies.length && !f.companies.includes(e.candidate.company)) return false;
  if (f.situation.length && !f.situation.includes(situationOf(e))) return false;
  return true;
}

/** Nothing understood (a name, a company…): the words as typed, looked for in the profile. */
function matchWords(e: BaseEntry, query: string): Result {
  const x = e.candidate;
  const words = fold(query)
    .split(/[\s,;.]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  const hay = fold([x.name, x.role, x.company, x.location ?? "", ...e.skills].join(" "));
  const found = words.filter((w) => wordIndex(hay, w) >= 0);
  const role = fold(x.role);
  return {
    entry: e,
    score: found.length,
    hits: {
      role: found.filter((w) => wordIndex(role, w) >= 0),
      company: found.some((w) => wordIndex(fold(x.company), w) >= 0),
      location: found.some((w) => wordIndex(fold(x.location ?? ""), w) >= 0),
      years: false,
      skills: e.skills.filter((s) => found.some((w) => wordIndex(fold(s), w) >= 0)),
    },
  };
}

export function search(entries: BaseEntry[], criteria: Criterion[], filters: Filters, freeText = ""): Result[] {
  const out: Result[] = [];
  const words = !criteria.length && freeText.trim() ? freeText : "";
  for (const e of entries) {
    if (!passesFilters(e, filters)) continue;
    const r = words ? matchWords(e, words) : matchEntry(e, criteria);
    if (!r) continue;
    if ((words || criteria.some((c) => c.key !== "excludedCompanies")) && r.score <= 0) continue;
    out.push(r);
  }
  // By relevance; without a search, the most recently read first.
  return out.sort((a, b) => b.score - a.score || b.entry.readOn - a.entry.readOn || a.entry.candidate.name.localeCompare(b.entry.candidate.name, "fr"));
}

// ---------- « Créer une campagne à partir de cette recherche » ----------
const ARTICLE: Record<FieldKey | "title", string> = {
  title: "le poste",
  seniority: "la séniorité",
  location: "la localisation",
  skills: "les compétences",
  languages: "les langues",
  degree: "le diplôme",
  contract: "le type de contrat",
  currentCompanies: "les entreprises actuelles",
  excludedCompanies: "les entreprises à éviter",
  sectors: "le secteur",
  companyTypes: "le type d’entreprise",
  careerProgression: "la progression de carrière",
};
const NUMBER_WORDS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six"];

export function campaignFromSearch(criteria: Criterion[]): { title?: string; fields: FieldValues; intro: string } {
  const fields: FieldValues = {};
  for (const c of criteria) if (c.key !== "title") fields[c.key] = c.value;
  const title = criteria.find((c) => c.key === "title")?.value;
  const understood = criteria.map((c) => `${ARTICLE[c.key]} « ${c.value} »`);
  const missing = missingRequired(fields);
  let intro = `Je pars de votre recherche : ${joinFr(understood)}.`;
  if (missing.length) {
    const n = NUMBER_WORDS[missing.length] ?? String(missing.length);
    intro += ` Il me manque encore ${n} essentiel${missing.length > 1 ? "s" : ""} : ${joinFr(missing.map((f) => ARTICLE[f.key]))}. ${FIELD_BY_KEY[missing[0].key].question}`;
  } else {
    intro += " L’essentiel du portrait est là : vous pouvez lancer la recherche quand vous voulez.";
  }
  return { title, fields, intro };
}
