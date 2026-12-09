// Groq writes the challenge of a mission the catalogue does not know (Speedway 01): why the title
// alone is not enough, four target profiles taken from the roles of the base, and what the person
// will do. The profiles come in the order of the slots of the generic flow (core, senior,
// alternative, plan B), so that the next answers re-rank them like the local ones, and every other
// exchange stays local. Everything Groq sends is checked here, on the server (server/scoping.ts)
// and again in the browser: anything doubtful and the local challenge stays.
// Pure: no browser API, no Node API.

import { BASE_ROLES, baseRole } from "./roles";
import { cap, clean, norm } from "./text";

export const GROQ_KINDS = ["projet", "renfort", "encadrer"] as const;
export type GroqKind = (typeof GROQ_KINDS)[number];

export interface GroqTarget {
  title: string;
  pitch: string;
  /** « Risque : … ». */
  risk: string;
  /** Roles of the base (BASE_ROLES), written as there: the profile is counted in the base by them. */
  roles: string[];
  minYears: number;
  card?: { experience: string; mustKnow: string; caveat: string };
}

export interface GroqChallenge {
  /** One sentence, starting in lowercase: why the title alone is not enough, what the mission demands. */
  why: string;
  /** Exactly four, in the order core, senior, alternative, plan B. */
  targets: GroqTarget[];
  /** What the person will do (2 or 3). */
  tasks?: string[];
}

/** What the browser sends: the kind of mission, the recruiter's words, the lines of the sheet. */
export interface GroqChallengeRequest {
  mode: "need";
  kind: GroqKind;
  /** The recruiter's messages, as typed, the new one last. */
  said: string[];
  /** Lines of the sheet: « Objet : … ». */
  lines: string[];
}

const MAX_SAID = 8;
const MAX_MESSAGE = 3000;
const MAX_LINES = 24;
const MAX_LINE = 240;

/** The request, bounded (a job posting can be long). Used by the browser and by the server. */
export function challengeRequest(kind: GroqKind, said: string[], lines: string[]): GroqChallengeRequest {
  return {
    mode: "need",
    kind,
    said: said
      .filter((s) => s.trim())
      .slice(-MAX_SAID)
      .map((s) => s.trim().slice(0, MAX_MESSAGE)),
    lines: lines
      .filter((l) => l.trim())
      .slice(0, MAX_LINES)
      .map((l) => l.trim().slice(0, MAX_LINE)),
  };
}

/** The body of POST /api/scoping in need mode, or undefined. */
export function parseChallengeRequest(raw: unknown): GroqChallengeRequest | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  if (o.mode !== "need" || !GROQ_KINDS.includes(o.kind as GroqKind)) return undefined;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);
  const req = challengeRequest(o.kind as GroqKind, strings(o.said), strings(o.lines));
  return req.said.length ? req : undefined;
}

/** Schools and diplomas are never a criterion (product rule); « scrum master », « master data » are trades. */
const SCHOOL = /(ecole|diplom|bac ?\+|grandes? ecoles?|(?<!scrum )\bmasters?\b(?! data)|\bmba\b|polytechnique|\bhec\b|essec)/;
/** Neither gender nor age is ever inferred or asked. */
const GENDER_OR_AGE = /\b(homme|femme|madame|monsieur|jeune|age|ans maximum|moins de \d+ ans)\b/;

function text(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = clean(v.replace(/\*+/g, "")).replace(/\s+/g, " ");
  if (!t || t.length > max) return undefined;
  const n = norm(t);
  if (SCHOOL.test(n) || GENDER_OR_AGE.test(n)) return undefined;
  return t;
}

const sentence = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);

const STOP = new Set(["de", "du", "des", "la", "le", "les", "d", "l", "en", "et", "a", "un", "une", "pour", "avec"]);

/** The words of a title, inclusive endings aside (« Chef·fe de projet » → chef, projet). */
function plainWords(s: string): string[] {
  return norm(s)
    .replace(/·(?:e|fe|se|rice|ère|ere|le)\b/g, "")
    .split(/[^a-z0-9/+#.]+/)
    .filter((w) => w && !STOP.has(w));
}

/** The title shows one of the roles it is counted by (« PMO réglementaire » for PMO): the sheet never shows what the base does not hold. */
function showsRole(title: string, roles: string[]): boolean {
  const words = new Set(plainWords(title));
  return roles.some((r) => plainWords(r).every((w) => words.has(w)));
}

function target(v: unknown, i: number, problems: string[]): GroqTarget | undefined {
  if (!v || typeof v !== "object") return void problems.push(`profil ${i + 1} : absent`);
  const o = v as Record<string, unknown>;
  const title = text(o.title, 60);
  const pitch = text(o.pitch, 140);
  const said = text(o.risk, 150);
  if (!title || !pitch || !said) {
    const bad = [!title && "title", !pitch && "pitch", !said && "risk"].filter(Boolean).join(", ");
    return void problems.push(`profil ${i + 1} : ${bad} absent, trop long ou interdit`);
  }
  // « Risque : … » as written; « Risque de … » already says it (never « Risque : risque de … »); otherwise « Risque : » is added.
  const risk = /^risques?\s*:/i.test(said)
    ? said.replace(/^risques?\s*:\s*/i, "Risque : ")
    : /^risques?\s+(?:de\b|d['’]|du\b|des\b)/i.test(said)
      ? cap(said)
      : `Risque : ${said.charAt(0).toLocaleLowerCase("fr")}${said.slice(1)}`;
  const roles = [
    ...new Set(
      (Array.isArray(o.roles) ? o.roles : [])
        .map((r) => (typeof r === "string" ? baseRole(r) : undefined))
        .filter((r): r is string => !!r),
    ),
  ].slice(0, 3);
  if (!roles.length) return void problems.push(`« ${title} » : aucun métier de la base`);
  if (!showsRole(title, roles)) return void problems.push(`« ${title} » : le titre ne montre pas ${roles.join(" / ")}`);
  const years = Number(o.minYears);
  const usual = BASE_ROLES.find((r) => r[0] === roles[0]);
  const minYears = Number.isFinite(years) && years >= 0 ? Math.min(20, Math.round(years)) : (usual?.[1] ?? 3);
  const c = o.card && typeof o.card === "object" ? (o.card as Record<string, unknown>) : undefined;
  const experience = text(c?.experience, 90);
  const mustKnow = text(c?.mustKnow, 90);
  const caveat = text(c?.caveat, 110);
  return {
    title,
    pitch: sentence(cap(pitch)),
    risk: sentence(risk),
    roles,
    minYears,
    ...(experience && mustKnow && caveat ? { card: { experience: cap(experience), mustKnow: cap(mustKnow), caveat: cap(caveat).replace(/\.$/, "") } } : {}),
  };
}

/** The challenge Groq wrote, if every part of it holds; undefined otherwise (`problems` says why). */
export function validateChallenge(raw: unknown, problems: string[] = []): GroqChallenge | undefined {
  if (!raw || typeof raw !== "object") return void problems.push("pas un objet JSON");
  const o = raw as Record<string, unknown>;
  const why = text(o.why, 320);
  if (!why) problems.push("why absent, trop long ou interdit");
  const given = Array.isArray(o.targets) ? o.targets : [];
  if (given.length !== 4) problems.push(`${given.length} profils au lieu de 4`);
  const targets = given.map((t, i) => target(t, i, problems));
  if (!why || given.length !== 4 || targets.some((t) => !t)) return undefined;
  const list = targets as GroqTarget[];
  if (new Set(list.map((t) => norm(t.title))).size !== 4) return void problems.push("deux profils portent le même titre");
  const tasks = (Array.isArray(o.tasks) ? o.tasks : []).map((t) => text(t, 110)).filter((t): t is string => !!t);
  return {
    why: sentence(why),
    targets: list,
    ...(tasks.length >= 2 ? { tasks: tasks.slice(0, 3).map((t) => cap(t.replace(/[.;]$/, ""))) } : {}),
  };
}

const KIND_TEXT: Record<GroqKind, string> = {
  projet: "mener un projet",
  renfort: "renforcer une équipe en place",
  encadrer: "encadrer une équipe",
};

/** The system prompt (server side): the roles of the base with their usual years. */
export function challengePrompt(req: GroqChallengeRequest): string {
  const roles = BASE_ROLES.map((r) => `${r[0]} (${r[1]}-${r[2]} ans)`).join(" ; ");
  return `Tu es l’assistant de cadrage de Speedway, l’outil de recrutement d’une ESN. Tu challenges le besoin d’un·e recruteur·se : la mission d’abord, puis qui peut la tenir. Le titre demandé n’est qu’un point de départ.

Nature de la mission : ${KIND_TEXT[req.kind]}.
Ce que dit déjà la fiche : ${req.lines.length ? req.lines.join(" ; ") : "rien encore"}.

Propose exactement 4 profils cibles, dans cet ordre :
1. le profil le plus adapté à la mission ;
2. un profil plus senior, qui a déjà tenu des missions plus larges ;
3. une alternative crédible, sous un autre titre ;
4. un plan B, possible mais moins adapté.

Règles :
- "roles" : 1 à 3 métiers pris UNIQUEMENT dans cette liste, écrits à l’identique : ${roles}. Si le métier demandé n’y est pas, prends les métiers les plus proches de la mission.
- "title" : le profil tel qu’on l’affiche. Il COMMENCE par le premier de ses "roles", écrit à l’identique, éventuellement précisé (« Chef·fe de projet conformité », « PMO réglementaire ») : on n’affiche que ce que la base contient. 60 caractères au plus, sans jamais déduire un genre.
- "pitch" : ce que le profil apporte à cette mission, une phrase courte. "risk" : le risque principal, une phrase courte qui commence par « Risque : ».
- "minYears" : années d’expérience minimum, réalistes pour ce métier.
- "card" : "experience" (« 8 ans et plus, dont des projets comparables »), "mustKnow" (ce que le profil doit savoir faire), "caveat" (ce qu’il faut vérifier en entretien) ; 90 caractères au plus chacun.
- Uniquement des profils de très bon niveau : ne propose jamais de baisser l’exigence pour aller plus vite ou payer moins.
- Jamais de critère d’école, de diplôme, d’âge ou de genre.
- "why" : UNE phrase de 260 caractères au plus, qui commence par une minuscule et sans « je », qui dit ce que la mission demande vraiment et pourquoi le titre seul ne suffit pas. Si aucun métier de la liste ne fait vraiment ce travail, dis-le franchement.
- "tasks" : 3 tâches concrètes de la personne, 110 caractères au plus chacune, en commençant par un verbe à l’infinitif.
- Français, vouvoiement, pas de markdown. Reprends les mots du ou de la recruteur·se, n’invente ni client, ni outil, ni chiffre.

Réponds uniquement en JSON : {"why": string, "targets": [{"title": string, "pitch": string, "risk": string, "roles": [string], "minYears": number, "card": {"experience": string, "mustKnow": string, "caveat": string}}], "tasks": [string]}`;
}

/** The user message: the recruiter's words, as typed. */
export function challengeUser(req: GroqChallengeRequest): string {
  return `Ce que le ou la recruteur·se a écrit, dans l’ordre :\n${req.said.map((s) => `« ${s} »`).join("\n")}`;
}
