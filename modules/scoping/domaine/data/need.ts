// Speedway · « Le besoin » of a campaign: the mission first, then who can hold it.
// Shared by 01·0 (arrivée), 01 (le besoin challengé, écrit ou vocal), 01b (le besoin qualifié),
// 01c/01d/01e (réunion de cadrage), 00 (accueil) and 00b (campagnes).
// Reference: .reference/speedway/dc/01…13-*.dc.html.
//
// The 11 fields of the former fiche (data/fields.ts) remain the contract of the screens after
// launch (03 candidats, 03b affiner, 06 paramètres, approach drafts). `fieldsFromNeed` derives
// them from the need when the campaign is launched.

import { FIELDS, type FieldKey, type FieldValues } from "../../../../packages/socle/domaine/data/fields";
import type { OwnQuestion } from "./myQuestions";

/** Where a line of the need comes from (01: « dit par vous · déduit à confirmer · à éclaircir »). */
export type Provenance = "said" | "deduced" | "unclear" | "asking";

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  said: "dit",
  deduced: "déduit",
  unclear: "à éclaircir",
  asking: "question en cours",
};

/** Legend of the provenance pills, in the order of the mockup. */
export const PROVENANCE_LEGEND: { provenance: Provenance; text: string }[] = [
  { provenance: "said", text: "par vous" },
  { provenance: "deduced", text: "à confirmer" },
  { provenance: "unclear", text: "" },
];

/** How a campaign was started (01·0). */
export type NeedOrigin = "written" | "voice" | "meeting" | "jobPosting" | "reuse";

/** Who said the « dit » lines: the recruiter, and before them the meeting or the job posting the need started from. */
export function saidBy(origin: NeedOrigin | undefined): string {
  if (origin === "meeting") return "en réunion ou par vous";
  if (origin === "jobPosting") return "dans la fiche de poste ou par vous";
  return "par vous";
}

/** « points »: the points the recruiter raised at the end of the brief, and their own questions. */
export type NeedSection = "mission" | "conditions" | "points";

export interface NeedLine {
  /** Stable key: objet, client, equipe, manque, nonNegociable, demarrage, duree, rythme, budget, dureeLieu, or tech:<name>. */
  key: string;
  /** Label as displayed (« Objet », « Équipe en place », « Snowflake »…). */
  label: string;
  /** Stored and displayed as understood or as said (REC-212 for what the recruiter typed). */
  value: string;
  provenance: Provenance;
  section: NeedSection;
  /** Second of the meeting recording where it was said (01e « Réécouter à 04:12 »). */
  at?: number;
  /** Set when the line was written during the latest exchange (highlight « à l’instant »). */
  freshAt?: number;
}

/** 4 = Très adapté … 1 = Peu adapté (four bars in 01). */
export type Fit = 1 | 2 | 3 | 4;

export const FIT_LABEL: Record<Fit, string> = {
  4: "Très adapté",
  3: "Adapté",
  2: "Possible",
  1: "Peu adapté",
};

export type TargetTag = "raised" | "planB" | "discouraged";

/**
 * What a target profile looks for in the Speedway base (POST /api/base/compter). A profile of the
 * base matches when its current role or headline contains one of `roles` (accent- and case-blind)
 * and, if `skills` is given, it has at least one of them.
 */
export interface TargetQuery {
  roles: string[];
  skills?: string[];
}

export interface TargetProfile {
  id: string;
  /** « PO Data », « Architecte cloud data »… */
  title: string;
  /** What this profile brings to the mission. */
  pitch: string;
  /** The muted end of the description (« Risque : … » or a plain sentence for a discouraged profile). */
  risk: string;
  fit: Fit;
  /** Matching profiles in the Diametral base for the default experience range. */
  inBase: number;
  /** Rough total on the market (« ~180 au total »). */
  total: number;
  checked: boolean;
  /** Pill next to the title: « remonté · … », « plan B », « déconseillé ». */
  tag?: { kind: TargetTag; text: string };
  /** Minimum years this profile needs: marker on the experience bar (« Le minimum de l’architecte cloud data : 8 ans »). */
  minYears?: number;
  /** Typical years of experience of the profiles of this kind in the base (drives the counter of 01). */
  typicalYears?: [number, number];
  /** How to count this profile in the base (src/lib/base/needCounts.ts); without it, `inBase` is shown as is. */
  query?: TargetQuery;
  /** 01b card. */
  card?: {
    experience: string;
    mustKnow: string;
    /** « Ne cherche pas » or « Point de vigilance ». */
    caveat: { label: "Ne cherche pas" | "Point de vigilance"; text: string };
    /** « 1er choix · très adapté ». */
    rankLabel: string;
  };
  /** 01e: « dans le budget », « au-dessus du budget », « rare ». */
  budgetNote?: string;
}

export interface ExperienceRange {
  min: number;
  /** 20 = « 20 ans et plus ». */
  max: number;
  /** « proposé par l’assistant · modifiable » until the recruiter moves a handle. */
  byAssistant: boolean;
  note?: string;
}

export interface CommonPoint {
  text: string;
  /** « apprécié » (a plus) or « à préciser » (dashed). Absent = required. */
  kind?: "appreciated" | "toClarify";
}

export interface InternalConsultant {
  id: string;
  /** Name shortened as in the mockup (« Julien R. »). */
  name: string;
  initials: string;
  role: string;
  availability: string;
}

export interface MarketRange {
  label: string;
  min: number;
  max: number;
}

/**
 * The search criteria (the 11 fields of data/fields.ts) as the assistant qualifies them after the
 * mission: « dit » by the recruiter (or confirmed), « déduit » from the need and to confirm, « à
 * vérifier » with the client, « peu importe ».
 */
export type CriterionState = "said" | "deduced" | "toCheck" | "any";

export const CRITERION_STATE_LABEL: Record<CriterionState, string> = {
  said: "dit",
  deduced: "déduit · à confirmer",
  toCheck: "à vérifier",
  any: "peu importe",
};

export interface Criterion {
  key: FieldKey;
  /** As said (REC-212) or as deduced; « Peu importe » / « À vérifier avec le client » for those states. */
  value: string;
  state: CriterionState;
  /** Set when the latest exchange wrote it (highlight « à l’instant »). */
  freshAt?: number;
}

export interface Criteria {
  items: Criterion[];
  /** What the latest reply asked: one field, or the deductions it asked to confirm. */
  pending: FieldKey[];
  /** The optional group the latest reply asked (« entreprises », « parcours »), when it was one. */
  pendingGroup?: "companies" | "profile";
  /** Every field and group asked so far, with repeats: never more than twice. */
  asked: string[];
  /** Exchanges of the qualification (6 to 8 at most). */
  exchanges: number;
  /** The end of the brief: the recruiter’s own questions, then « autre chose ? » (criteria.ts). */
  closing?: Closing;
  done?: boolean;
}

export interface Closing {
  /** What the latest reply asked: one of the recruiter’s own questions, « autre chose ? », « lequel ? », « je l’ajoute ? ». */
  step: "own" | "more" | "which" | "keep";
  /** Own questions asked (or kept) in this brief: never asked twice. */
  asked: string[];
  /** The own question the latest reply asked. */
  own?: OwnQuestion;
  /** The point just raised, as a question to keep for the next briefs. */
  point?: OwnQuestion;
  /** Points raised in this brief (three at most). */
  points: number;
}

/** A question on the mission (need/probe.ts), written by a model for this mission or by the planner. */
export interface ProbeQuestion {
  /** Key of its line in the sheet (« mission:<key> »). */
  key: string;
  /** Name of that line (« Recensement · existant »). */
  label: string;
  ask: string;
  /** Two likely answers at most (« Je ne sais pas » and « Passer aux critères » are always offered). */
  choices: string[];
}

/** The qualification of the mission, between the profiles and the criteria (need/probe.ts). */
export interface Probe {
  /** The questions to come, in order. */
  queue: ProbeQuestion[];
  /** The question the latest reply asked. */
  pending?: ProbeQuestion;
  asked: { key: string; ask: string; answer: string }[];
  /** The pending question was asked again once (the recruiter asked why). */
  reasked?: boolean;
  /** Who wrote the questions: a model, or the planner alone. */
  source: "model" | "local";
  done?: boolean;
}

export interface Need {
  origin: NeedOrigin;
  /** The questions on the mission, asked before the criteria. */
  probe?: Probe;
  /** The search criteria qualified after the mission (Speedway 01, option B). */
  criteria?: Criteria;
  /** Short campaign name (« Mission migration cloud », « Mission data · Caisse Rhodanienne »). */
  name?: string;
  client?: string;
  /** « Le besoin, tel que je le comprends » (01). */
  headline?: string;
  /** One-sentence mission (01b subtitle, 01e intro). */
  summary?: string;
  lines: NeedLine[];
  experience?: ExperienceRange;
  targets: TargetProfile[];
  /** « Ce que la personne devra faire » (01b). */
  tasks: string[];
  /** « Comment le besoin a évolué » (01b). */
  evolution: { from: string; to: string }[];
  /** « Commun aux N profils » (01b). */
  common: CommonPoint[];
  /** « À quoi ressemble une réussite à 6 mois » (01e). */
  success?: { quote: string; by?: string; at?: number };
  /** « À clarifier avec le client » (01e). */
  toClarify: { text: string; at?: number[] }[];
  budget?: { min: number; max: number; market: MarketRange[]; note?: string };
  /** « D’abord chez Diametral » (01e). */
  internal: InternalConsultant[];
  /** Profiles already in contact with Diametral and profiles in « À reprendre », among those matching. */
  inContact?: number;
  toResume?: number;
  /** « Puis environ 315 profils à analyser sur LinkedIn ». */
  linkedin?: number;
  /** Scoping meeting this need was filled from (01c → 01e). */
  meetingId?: string;
}

export function emptyNeed(origin: NeedOrigin = "written"): Need {
  return { origin, lines: [], targets: [], tasks: [], evolution: [], common: [], toClarify: [], internal: [] };
}

export function needLine(need: Need, key: string): NeedLine | undefined {
  return need.lines.find((l) => l.key === key);
}

export function checkedTargets(need: Need): TargetProfile[] {
  return need.targets.filter((t) => t.checked);
}

/** Share of a target's profiles that fall within an experience range (0–1), with a soft edge. */
function coverage(typical: [number, number], min: number, max: number): number {
  const [lo, hi] = typical;
  const span = Math.max(1, hi - lo);
  const top = max >= 20 ? Infinity : max;
  const overlap = Math.max(0, Math.min(hi, top) - Math.max(lo, min));
  return Math.min(1, overlap / span);
}

/**
 * Profiles of the base matching a target for the current experience range. The mockup's numbers
 * (22, 17, 8…) hold for the range proposed by the assistant; moving a handle scales them.
 */
export function inBaseFor(target: TargetProfile, need: Need): number {
  const range = need.experience;
  if (!range || !target.typicalYears) return target.inBase;
  const proposed = DEFAULT_RANGE;
  const ref = coverage(target.typicalYears, proposed.min, proposed.max) || 1;
  const now = coverage(target.typicalYears, range.min, range.max);
  return Math.max(0, Math.round((target.inBase * now) / ref));
}

const DEFAULT_RANGE = { min: 5, max: 12 };

/** « 47 profils de votre base correspondent aux 3 profils cochés ». */
export function matchingInBase(need: Need): number {
  return checkedTargets(need).reduce((n, t) => n + inBaseFor(t, need), 0);
}

/** « 5 à 12 ans », « 0 à 1 an », « 8 à 20 ans et plus ». */
export function experienceLabel(range: ExperienceRange | undefined): string | undefined {
  if (!range) return undefined;
  return `${range.min} à ${range.max >= 20 ? "20 ans et plus" : `${range.max} an${range.max > 1 ? "s" : ""}`}`;
}

/** Ordinal used on the 01b cards (« 1er choix », « 2ᵉ choix »). */
export function rankOrdinal(n: number): string {
  return n === 1 ? "1er" : `${n}ᵉ`;
}

/** Number of lines of the need understood so far (« 3 éléments compris »). */
export function understoodCount(need: Need | undefined): number {
  return need ? need.lines.filter((l) => l.provenance === "said" || l.provenance === "deduced").length : 0;
}

/**
 * The fiche of the screens after launch (03, 03b, 06, approach drafts) derived from the need.
 * Values keep the words of the need; nothing is invented when the need does not say.
 */
export function fieldsFromNeed(need: Need, previous: FieldValues = {}): FieldValues {
  const v = (key: string) => needLine(need, key)?.value;
  const said = (key: string) => {
    const line = needLine(need, key);
    return line && line.provenance !== "unclear" && line.provenance !== "asking" ? line.value : undefined;
  };
  const required = need.common.filter((c) => c.kind !== "toClarify" && c.kind !== "appreciated").map((c) => c.text);
  const tech = need.lines.filter((l) => l.key.startsWith("tech:") && l.provenance === "said").map((l) => l.label);
  const spoken = (t: string) => /anglais|allemand|espagnol|italien|français/i.test(t);
  // A language (« Anglais courant ») goes to the languages, not to the skills.
  const skills = [...new Set([...tech, ...required.filter((t) => t.length <= 24 && !spoken(t))])];
  const sector = need.common.find((c) => /secteur/i.test(c.text))?.text.replace(/^secteur\s+/i, "").replace(/\s*·.*$/, "");
  const language = need.common.find((c) => spoken(c.text))?.text;
  const place = said("rythme") ?? said("dureeLieu");
  // The place said (« Lieu · Lille ») wins over a city inside the rhythm of a reused need.
  const city = said("lieu") ?? said("location") ?? place?.match(/à ([A-ZÉ][\wÀ-ÿ-]+)/)?.[1];
  const duration = said("duree") ?? said("dureeLieu");
  const contract = said("contrat") ?? said("contract") ?? (duration ? `Mission, ${duration}` : undefined);
  // A reused fiche (needFromFields) keeps its fields as lines with the same keys: they are not lost at launch.
  const copied: FieldValues = {};
  for (const f of FIELDS) {
    const value = f.key === "degree" ? undefined : said(f.key);
    if (value) copied[f.key] = value;
  }
  // The criteria qualified with the recruiter win over what is derived from the mission.
  const qualified: FieldValues = {};
  for (const c of need.criteria?.items ?? []) if (c.state === "said" || c.state === "deduced") qualified[c.key] = c.value;
  return {
    ...derived(),
    ...qualified,
  };
  function derived(): FieldValues {
  return {
    ...previous,
    ...copied,
    ...(need.experience ? { seniority: experienceLabel(need.experience) } : {}),
    ...(city ? { location: city } : {}),
    // What the recruiter wrote (a reused fiche, languages said) wins over what is derived from the common points.
    ...(copied.skills ? {} : skills.length ? { skills: skills.join(", ") } : {}),
    ...(said("langues") ? { languages: said("langues") } : copied.languages ? {} : language ? { languages: language } : {}),
    ...(sector && !copied.sectors ? { sectors: sector } : {}),
    ...(contract ? { contract } : {}),
    ...(v("client") && !previous.sectors && !sector && !copied.sectors && /banque/i.test(v("client")!) ? { sectors: "banque" } : {}),
  };
  }
}
