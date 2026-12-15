import { FIELD_BY_KEY, FIELDS, missingRequired, type FieldKey, type FieldValues } from "../../../../packages/socle/domaine/data/fields";
import { loadOwnQuestions } from "../data/myQuestions";
import { planExchange } from "./need/engine";
import type { MessageReading } from "./need/converse";
import type { GroqChallenge } from "./need/groqChallenge";
import { playPlan, sleep as pause } from "./need/stream";
import type { Plan } from "./need/types";
import type { ProbeQuestion } from "../data/need";
import type { ScopingEvent, ScopingRequest, ScopingTransport } from "./protocol";

// Local stand-in for the LLM, so the UI can be built and tuned before the real model is
// plugged in. It extracts verbatim substrings of the recruiter's message (REC-212) with
// simple patterns, then streams the same events a real model would.
//
// Speedway 01 (« Je challenge le besoin »): a request that carries the need is answered by the
// need assistant (src/lib/scoping/need/), which fills the need and challenges it. The 11-field
// mock below stays for the fiche after launch and for the questions asked from the launch screen.

const L = "\\p{L}";
const APOS = "[’']";

type Extractor = (text: string) => string | undefined;

function first(re: RegExp): Extractor {
  return (text) => {
    const m = text.match(re);
    return m ? (m[1] ?? m[0]).trim() : undefined;
  };
}

const SKILL_WORDS = [
  "python", "sql", "dbt", "java", "javascript", "typescript", "react", "node", "spark", "scala", "aws", "azure", "gcp",
  "kubernetes", "docker", "databricks", "snowflake", "airflow", "power ?bi", "tableau", "looker", "excel", "sap", "salesforce", "ifrs", "consolidation",
  "comptabilité", "contrôle de gestion", "agile", "agiles", "scrum", "devops", "machine learning",
];

const EXTRACTORS: Record<FieldKey, Extractor> = {
  seniority: first(
    new RegExp(
      `(\\d+\\s*(?:à|-|et)\\s*\\d+\\s*ans(?:\\s+d${APOS}exp${L}*)?|\\d+\\s*ans\\s+(?:et plus|minimum|au moins)|(?:au moins|minimum|plus de)\\s+\\d+\\s*ans(?:\\s+d${APOS}exp${L}*)?|\\d+\\s*ans\\s+d${APOS}exp${L}*|\\bjunior\\b|\\bsenior\\b|\\bconfirmée?\\b)`,
      "iu",
    ),
  ),
  location: first(
    new RegExp(
      `(?:basée?|située?|localisée?|poste)?\\s*(?:à|sur)\\s+(\\p{Lu}[\\p{L}'’-]+(?:[\\s-]\\p{Lu}[\\p{L}'’-]+)*(?:\\s+ou\\s+(?:en\\s+)?(?:\\p{Lu}[\\p{L}'’-]+|télétravail|remote))?)`,
      "u",
    ),
  ),
  skills: (text) => {
    const re = new RegExp(`\\b(?:${SKILL_WORDS.join("|")})\\b`, "iu");
    for (const sentence of text.split(/(?<=[.!?;])\s+|\n+/)) {
      const m = sentence.match(re);
      if (m && m.index !== undefined) return sentence.slice(m.index).replace(/[.!?;\s]+$/u, "");
    }
    return undefined;
  },
  languages: first(
    /((?:anglais|allemand|espagnol|italien|néerlandais|portugais|chinois|arabe|bilingue|trilingue)[^,.;]*?)(?=\s*[,.;]|\s+et\s+pas\b|\s+mais\b|$)/iu,
  ),
  degree: first(
    new RegExp(
      `((?:bac\\s*\\+\\s*\\d+|master|mba|doctorat|licence|école d${APOS}ingénieurs?|école de commerce|diplôme d${APOS}ingénieur|grande école|peu importe le diplôme|pas de diplôme[^,.;]*)[^,.;]*)`,
      "iu",
    ),
  ),
  contract: first(/\b(CDI|CDD(?:\s+de\s+\d+\s+mois)?|freelance|indépendant|alternance|stage|portage salarial|intérim)\b/iu),
  currentCompanies: first(new RegExp(`(?:actuellement|aujourd${APOS}hui|idéalement)\\s+chez\\s+([^,.;]+)`, "iu")),
  excludedCompanies: first(
    /(?:pas de (?:candidats?|profils?|gens|personnes)\s+(?:de chez|venant de chez|de|issus? de)|jamais chez|pas chez|exclure|éviter)\s+(?:chez\s+)?([^,.;]+?)(?=\s*(?:[,.;]|$))/iu,
  ),
  sectors: (text) =>
    first(/\b(?:pour|dans|chez)\s+une?\s+(banque|assurance|mutuelle|startup|start-up|fintech|industriel|énergéticien)\b/iu)(text) ??
    first(new RegExp(`\\bsecteur\\s+(?:de\\s+la\\s+|du\\s+|de\\s+l${APOS}|des\\s+|de\\s+)?([^,.;]+)`, "iu"))(text),
  companyTypes: first(/\b((?:start-?ups?|scale-?ups?|PME|ETI|grands?\s+groupes?|groupe coté|cabinet de conseil)[^,.;]*?)(?=\s*[,.;]|$)/iu),
  careerProgression: first(
    /((?:progression|évolution|montée en responsabilités?|a déjà (?:managé|encadré)|déjà manager)[^,.;]*)/iu,
  ),
};

const TITLE_RE = new RegExp(
  `(?:cherche|recherche|recrute|recrutons|besoin d${APOS})\\s*(?:une?\\s+|d${APOS})?([^,.;]+?)(?=\\s+(?:pour|basée?|avec|à|en|qui|sur|dans)\\b|\\s*[,.;]|$)`,
  "iu",
);

const ARTICLE: Record<FieldKey, string> = {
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

function joinFr(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

/** Next field to ask about: never one already filled (REC-214). */
function nextField(fields: FieldValues, focus: FieldKey[]): FieldKey | undefined {
  return focus.find((k) => !fields[k]) ?? missingRequired(fields)[0]?.key;
}

function composeReply(understood: FieldKey[], fields: FieldValues, focus: FieldKey[], isQuestion: boolean, firstExchange: boolean): string {
  const next = nextField(fields, focus);
  const missing = missingRequired(fields);

  if (understood.length === 0) {
    // REC-217: answer questions outside the brief, then come back to the current field by name.
    const lead = isQuestion
      ? "Je ne peux pas encore répondre à cette question dans cette version de démonstration."
      : "Je n’ai rien relevé de nouveau pour le portrait.";
    if (!next) return `${lead} L’essentiel du portrait est là : vous pouvez lancer la recherche quand vous voulez.`;
    return `${lead} Revenons à ${ARTICLE[next]} : ${FIELD_BY_KEY[next].question}`;
  }

  if (!next) {
    const emptyOptional = FIELDS.filter((f) => !f.required && !fields[f.key]).map((f) => ARTICLE[f.key]);
    return emptyOptional.length
      ? `C’est noté. Tout l’essentiel est là : vous pouvez lancer la recherche, ou préciser ${joinFr(emptyOptional.slice(0, 3))}.`
      : "C’est noté. Le portrait est complet : vous pouvez lancer la recherche.";
  }

  const question = FIELD_BY_KEY[next].question;
  if (firstExchange && missing.length > 1) {
    const n = NUMBER_WORDS[missing.length] ?? String(missing.length);
    return `Il me manque encore ${n} essentiels : ${joinFr(missing.map((f) => ARTICLE[f.key]))}. ${question}`;
  }
  return `C’est noté, j’ai ajouté ${joinFr(understood.map((k) => ARTICLE[k]))}. ${question}`;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

export function extractFields(text: string): Partial<Record<FieldKey, string>> {
  const found: Partial<Record<FieldKey, string>> = {};
  for (const f of FIELDS) {
    const value = EXTRACTORS[f.key](text);
    if (value) found[f.key] = value;
  }
  return found;
}

const failedOnce = new Set<string>();

export interface MockRequest extends ScopingRequest {
  focus?: FieldKey[];
}

/** The demo trigger is not part of what the assistant reads. */
function withoutTrigger(text: string): string {
  return text.replace(/\s*#erreur\b/giu, "").trim();
}

/** The next exchange of the need (Speedway 01), planned locally; with the challenge Groq wrote, when there is one. */
export function planNeed(request: ScopingRequest, groq?: GroqChallenge, reading?: MessageReading, probes?: ProbeQuestion[]): Plan {
  return planExchange({
    text: withoutTrigger(request.text),
    history: request.history.map((m) => (m.role === "user" ? { ...m, text: withoutTrigger(m.text) } : m)),
    need: request.need,
    ...(groq ? { groq } : {}),
    ...(reading ? { reading } : {}),
    ...(probes ? { probes } : {}),
    own: loadOwnQuestions(),
  });
}

/**
 * The need assistant, local: « Je lis votre message » for 0.6 s, then the need lines one by one,
 * the reply word by word and the one-click answers (need/stream.ts). `plan` when already planned.
 */
export async function* needReply(request: ScopingRequest, signal: AbortSignal, plan?: Plan): AsyncGenerator<ScopingEvent> {
  await pause(600, signal);
  // Demo of the error state: "#erreur" in a message fails its first attempt only.
  if (/#erreur/i.test(request.text) && !failedOnce.has(request.text)) {
    failedOnce.add(request.text);
    yield { type: "error", message: "Je n’ai pas pu lire ce message." };
    return;
  }
  yield* playPlan(plan ?? planNeed(request), signal);
}

export const mockTransport: ScopingTransport & {
  send(request: MockRequest, signal: AbortSignal): AsyncIterable<ScopingEvent>;
} = {
  async *send(request: MockRequest, signal: AbortSignal) {
    if (request.need && request.text.trim()) {
      yield* needReply(request, signal);
      return;
    }

    const focus = request.focus ?? [];

    // "Ask the checked fields" from the launch screen (02): no user text to read.
    if (!request.text) {
      await sleep(500, signal);
      const keys = focus.filter((k) => !request.fields[k]);
      const intro = keys.length > 1 ? `Complétons ${joinFr(keys.map((k) => ARTICLE[k]))}.` : "Complétons ce point.";
      yield* streamText(`${intro} ${keys[0] ? FIELD_BY_KEY[keys[0]].question : ""}`.trim(), signal);
      yield { type: "done" };
      return;
    }

    await sleep(650, signal);

    const title = request.title ? undefined : request.text.match(TITLE_RE)?.[1]?.trim();
    if (title) yield { type: "title", value: title };

    const found = extractFields(request.text);
    const keys = (Object.keys(found) as FieldKey[]).filter((k) => found[k] !== request.fields[k]);

    for (const key of keys) {
      yield { type: "field.extracting", key };
      await sleep(90, signal);
    }
    await sleep(500, signal);

    // Demo of the error state: "#erreur" in a message fails its first attempt only.
    if (/#erreur/i.test(request.text) && !failedOnce.has(request.text)) {
      failedOnce.add(request.text);
      yield { type: "error", message: "Je n’ai pas pu lire ce message." };
      return;
    }

    const fields = { ...request.fields };
    for (const key of keys) {
      fields[key] = found[key];
      yield { type: "field.understood", key, value: found[key]! };
      await sleep(260, signal);
    }

    const firstExchange = Object.keys(request.fields).length === 0;
    const reply = composeReply(keys, fields, focus, request.text.trim().endsWith("?"), firstExchange);
    yield* streamText(reply, signal);
    yield { type: "done" };
  },
};

async function* streamText(text: string, signal: AbortSignal): AsyncGenerator<ScopingEvent> {
  const tokens = text.match(/\S+\s*/g) ?? [];
  for (const token of tokens) {
    yield { type: "text.delta", text: token };
    await sleep(28 + Math.random() * 40, signal);
  }
}
