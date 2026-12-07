// Qualification of the search criteria (Speedway 01, option B). Once the mission is understood and
// the target profiles ranked (engine.ts, 4 exchanges), the assistant qualifies the 11 fields of the
// search (data/fields.ts) the same way in writing and aloud:
//   - the ORDER is decided here, in code: contract, place, seniority, skills, languages, degree (only
//     when the job requires one), then the companies to aim at or avoid, then the kind of company;
//   - what the need already says is DEDUCED and put to the recruiter to confirm, up to three at once,
//     rather than asked again;
//   - every message is read for every field (« CDI à Lyon, anglais courant » fills three);
//   - « Je ne sais pas » is an answer (« à vérifier avec le client »), « peu importe » too;
//   - a field is never asked more than twice; 8 exchanges at most, then the need can be validated.
// Pure (no React, no timer). Values are kept as said (REC-212). Groq may reword the question
// (groqCriteria.ts); it never decides what is asked.

import { experienceLabel, type Closing, type Criteria, type Criterion, type CriterionState, type Need, type Provenance } from "../../data/need";
import type { OwnQuestion } from "../../data/myQuestions";
import { FIELD_BY_KEY, REQUIRED_FIELDS, type FieldKey } from "../../../../../packages/socle/domaine/data/fields";
import { cityIn, conditionsOf, languagesOf, mergeWords, techOf, yearsOf } from "./extract";
import { cap, clean, isFiller, isQuestion, isUnknown, joinFr, norm, numberWord } from "./text";
import { UNKNOWN_ANSWER, type MessageReading, type PendingQuestion } from "./converse";
import type { LineDraft, Plan } from "./types";

/** The order of the required fields (« contrat d’abord », as a recruiter scopes). */
export const REQUIRED_ORDER: FieldKey[] = ["contract", "location", "seniority", "skills", "languages", "degree"];

/** Excluded by default: the agency itself and its usual competitor (the fiche shows them pre-filled). */
export const DEFAULT_EXCLUDED = "Diametral, Amaris Group";

const MAX_EXCHANGES = 8;
const MAX_CONFIRM = 3;

const ANY = "Peu importe";
const TO_CHECK = "À vérifier avec le client";
/** A common point that is a quality or a situation, not a skill to search on. */
const NOT_SKILL = /·|^(a déjà|avoir|être|opérationnel|disponible|savoir|présence|capable|autonome|connaît|connaissance du client)/iu;

/** A common point that is a language: it goes to « Langues », never to the skills (as in fieldsFromNeed). */
const LANGUAGE = /^(anglais|allemand|espagnol|italien|n[ée]erlandais|fran[çc]ais|portugais|chinois|arabe)\b/i;

// ---------- Reading answers ----------

const YES = /^(oui|ouais|ok|okay|d'accord|dac|c'est (bien )?(ca|cela)|c'est bon|exact(ement)?|parfait|tout a fait|absolument|valide|ca me va|ca va|correct|nickel|top|tres bien|bien sur|yes|go|je confirme|confirme|rien a (ajouter|changer|redire|corriger)|pas de changement|on garde|c'est parfait)\b/;
const NO = /^(non|pas vraiment|pas tout a fait|pas exactement|pas du tout|je corrige|a corriger|faux)\b/;
const WHATEVER = /\b(peu importe|n'importe|indifferent|pas d'exigence|aucune exigence|pas important|pas necessaire|pas obligatoire|on s'en fiche|pas de preference|aucune preference|ca m'est egal|egal|aucun|aucune|rien de particulier|pas de contrainte)\b/;

/** One field read in a message: the words that say it, as said. */
type Found = Partial<Record<FieldKey, string>>;

// Word ends are written (?![\p{L}]) rather than \b: \b does not see « é » as a letter.
const DEGREE = /(?<![\p{L}])(bac\s*\+\s*\d|master\s*\d?|licence|ing[ée]nieur(?:\s+dipl[ôo]m[ée])?|[ée]cole d['’]ing[ée]nieur|dscg|dcg|d\.?e\.?c\.?|dipl[ôo]me d['’]expertise comptable|expert[- ]comptable(?:\s+dipl[ôo]m[ée]e?)?|doctorat|phd|mba|cpa|cfa|acca)(?![\p{L}])[^,.;!?\n]*/iu;
const COMPANY = "([A-ZÀ-Ý][\\p{L}0-9&'’.-]*(?:\\s+(?:[A-ZÀ-Ý&][\\p{L}0-9&'’.-]*|de|du|des|la|le))*)";
const COMPANIES = `${COMPANY}(?:\\s*(?:,|\\bet\\b|\\bou\\b|\\bni\\b)\\s*${COMPANY})*`;
const EXCLUDE = new RegExp(`(?:pas (?:de candidats? |de profils? |de gens )?(?:de chez|chez|de)|[ée]viter|sauf|hors|exclure|exclus|jamais chez|surtout pas)\\s+(?:aussi\\s+)?(?:les\\s+|la\\s+|le\\s+)?(${COMPANIES})`, "u");
const AIM = new RegExp(`(?:venant de|qui viennent? de|issus? de|passés? par|id[ée]alement chez|plut[ôo]t chez|viser|cibler|chasser chez|aller chercher chez|de chez)\\s+(?:les\\s+|la\\s+|le\\s+)?(${COMPANIES})`, "u");
const KIND = /\b(start-?ups?|scale-?ups?|pme|eti|grands? groupes?|grandes? entreprises?|esn|cabinets?(?: de conseil)?|soci[ée]t[ée]s? de conseil|[ée]diteurs?(?: de logiciels?)?|secteur public|administrations?|cac ?40|big ?4|big ?four)\b/giu;
const PROGRESSION = /\b(d[ée]j[àa] (?:lead|manager|encadr[ée]|responsable)[^,.;!?\n]*|mont[ée]e en (?:responsabilit[ée]s?|comp[ée]tences)[^,.;!?\n]*|[ée]volution (?:vers|rapide)[^,.;!?\n]*|parcours (?:stable|ascendant)[^,.;!?\n]*|pas de job[- ]hopp\w*|stabilit[ée][^,.;!?\n]*|(?:au moins|minimum) \d+ ans? (?:par|dans chaque) (?:poste|entreprise))/iu;
const REMOTE = /\b((?:full|100\s*%)\s*(?:remote|t[ée]l[ée]travail)|t[ée]l[ée]travail(?:\s+(?:partiel|possible|complet|total|\d+\s*jours?[^,.;\n]*))?|hybride[^,.;\n]*|sur site[^,.;\n]*|en pr[ée]sentiel[^,.;\n]*|chez le client)\b/iu;
const SENIOR_WORD = /(?<![\p{L}-])(junior|confirm[ée]e?|senior|s[ée]nior|experte?(?![\s-]comptable)|tr[eè]s exp[ée]riment[ée]e?)(?![\p{L}-])/iu;

function companiesOf(match: RegExpMatchArray | null): string | undefined {
  if (!match) return undefined;
  const raw = clean(match[1]).replace(/\s+(?:et|ou|ni)\s+/g, ", ");
  return raw.length > 1 ? raw : undefined;
}

/** Everything a message says about the criteria, field by field (several at once). */
export function criteriaOf(text: string): Found {
  const found: Found = {};
  const conditions = conditionsOf(text);
  const contract = conditions.find((c) => c.key === "contrat")?.value;
  const duration = conditions.find((c) => c.key === "duree")?.value;
  if (contract) found.contract = duration && !/\d+\s+mois/i.test(contract) ? `${contract}, ${duration.toLocaleLowerCase("fr")}` : contract;
  else if (/\bmission\b/i.test(text) && duration) found.contract = `Mission, ${duration.toLocaleLowerCase("fr")}`;

  // « Paris, 3 jours sur site »: a city said first, without « à », is the place too.
  const bareCity = cityIn(text) ?? cityIn(`à ${text.trim()}`);
  const rhythm = conditions.find((c) => c.key === "rythme")?.value;
  const place = rhythm && bareCity && !rhythm.includes(bareCity) ? `${rhythm}, à ${bareCity}` : (rhythm ?? conditions.find((c) => c.key === "lieu")?.value);
  const remote = text.match(REMOTE)?.[1];
  if (place) found.location = place;
  else if (remote) found.location = cap(clean(remote));
  else if (bareCity) found.location = bareCity;

  const years = yearsOf(text);
  if (years) found.seniority = cap(years.said);
  else {
    const word = text.match(SENIOR_WORD)?.[1];
    if (word && !/\bprofils?\s+senior/i.test(text)) found.seniority = cap(word);
  }

  const tech = techOf(text);
  if (tech.length) found.skills = tech.join(", ");

  const languages = languagesOf(text);
  if (languages.length) found.languages = joinFr(languages);
  else if (/\b(fran[çc]ais (?:seulement|uniquement|suffit)|pas besoin d['’]anglais|que le fran[çc]ais)\b/iu.test(text)) found.languages = "Français seulement";

  const degree = text.match(DEGREE)?.[0];
  if (degree) found.degree = cap(clean(degree));

  // The company patterns need the capital of a name: only the first letter of the message is lowered.
  const lowered = text.charAt(0).toLocaleLowerCase("fr") + text.slice(1);
  const excluded = companiesOf(lowered.match(EXCLUDE));
  if (excluded) found.excludedCompanies = excluded;
  const aimed = companiesOf(lowered.match(AIM));
  if (aimed && aimed !== excluded) found.currentCompanies = aimed;

  const kinds = [...new Set([...text.matchAll(KIND)].map((m) => m[1].toLocaleLowerCase("fr")))];
  if (kinds.length) found.companyTypes = cap(joinFr(kinds, "ou"));
  const progression = text.match(PROGRESSION)?.[1];
  if (progression) found.careerProgression = cap(clean(progression));
  return found;
}

// ---------- Deducing from the need ----------

/** The job asks for a diploma by law or by usage: the question is asked; otherwise « Pas d’exigence » is deduced. */
const DEGREE_JOBS =
  /\b(expert[- ]comptable|commissaire aux comptes|cac\b|dscg|audit l[ée]gal|avocat|juriste|notaire|m[ée]decin|pharmacien|infirmi[eè]re?|sage-femme|actuaire|architecte dplg|g[ée]om[eè]tre|v[ée]t[ée]rinaire|kin[ée])/iu;

export function degreeRequired(need: Need, said: string[]): boolean {
  const words = [need.headline, need.summary, need.name, ...need.lines.map((l) => l.value), ...need.targets.filter((t) => t.checked).map((t) => t.title), ...said].join(" ");
  return DEGREE_JOBS.test(words);
}

function lineValue(need: Need, ...keys: string[]): { value: string; said: boolean } | undefined {
  for (const key of keys) {
    const l = need.lines.find((x) => x.key === key && x.provenance !== "asking" && x.provenance !== "unclear");
    if (l) return { value: l.value, said: l.provenance === "said" };
  }
  return undefined;
}

function item(key: FieldKey, value: string, state: CriterionState): Criterion {
  return { key, value, state };
}

/** The grid at the start of the qualification: what the need and the conversation already say. */
export function seedCriteria(need: Need, said: string[], readings: (MessageReading | undefined)[] = []): Criterion[] {
  const out: Criterion[] = [];
  const w = mergeWords(said);
  // What the conversation said about the required fields only: the first message names the client,
  // and « chez un client, une banque » is not a company to aim at. A model's reading of a message
  // (the place where the person works, not the client's city) wins over the patterns.
  const found = said.reduce<Found>((acc, t, i) => {
    const f: Found = { ...criteriaOf(t), ...(readings[i]?.criteria ?? {}) };
    return { ...acc, ...Object.fromEntries(REQUIRED_ORDER.filter((k) => f[k]).map((k) => [k, cap(k === "location" ? f[k]!.replace(/^à\s+/iu, "") : f[k]!)])) };
  }, {});
  const all = said.join(" ");

  // Contract: said, or a mission deduced from its duration / its name.
  const contract = lineValue(need, "contrat", "contract");
  const duration = lineValue(need, "duree", "dureeLieu");
  // A model read the contract in the words of the recruiter (« Freelance, 3 mois »): kept whole.
  const readContract = readings.some((r) => r?.criteria?.contract) ? found.contract : undefined;
  if (readContract) out.push(item("contract", readContract, "said"));
  else if (contract) out.push(item("contract", contract.value, contract.said ? "said" : "deduced"));
  else if (found.contract) out.push(item("contract", found.contract, "said"));
  else if (duration || /\bmission\b/i.test(`${need.name ?? ""} ${all}`))
    out.push(item("contract", duration ? `Mission en freelance ou portage, ${duration.value.toLocaleLowerCase("fr")}` : "Mission en freelance ou portage", "deduced"));

  const place = lineValue(need, "lieu", "location", "rythme", "dureeLieu");
  if (found.location) out.push(item("location", found.location, "said"));
  else if (place && (cityIn(`à ${place.value}`) || /remote|t[ée]l[ée]travail|site/i.test(place.value))) out.push(item("location", place.value, place.said ? "said" : "deduced"));

  if (found.seniority && (w.years || readings.some((r) => r?.criteria?.seniority))) out.push(item("seniority", found.seniority, "said"));
  else if (need.experience) out.push(item("seniority", cap(experienceLabel(need.experience)!), need.experience.byAssistant ? "deduced" : "said"));

  const tech = need.lines.filter((l) => l.key.startsWith("tech:") && l.provenance === "said").map((l) => l.label);
  const required = need.common.filter((c) => !c.kind).map((c) => c.text).filter((t) => t.length <= 40 && !/^secteur\s/i.test(t) && !LANGUAGE.test(t) && !NOT_SKILL.test(t));
  if (found.skills && readings.some((r) => r?.criteria?.skills)) out.push(item("skills", found.skills, "said"));
  else if (tech.length) out.push(item("skills", joinFr([...new Set([...tech, ...required.slice(0, 2)])]), tech.length >= 2 ? "said" : "deduced"));
  else if (required.length) out.push(item("skills", joinFr(required.slice(0, 4)), "deduced"));

  const languages = lineValue(need, "langues", "languages");
  const commonLanguage = need.common.find((c) => /^(anglais|allemand|espagnol|italien|n[ée]erlandais|fran[çc]ais)\b/i.test(c.text));
  if (languages) out.push(item("languages", languages.value, languages.said ? "said" : "deduced"));
  else if (found.languages) out.push(item("languages", found.languages, "said"));
  else if (commonLanguage) out.push(item("languages", `${commonLanguage.text}${commonLanguage.kind === "appreciated" ? " (apprécié)" : ""}`, "deduced"));

  if (found.degree) out.push(item("degree", found.degree, "said"));
  else if (!degreeRequired(need, said)) out.push(item("degree", "Pas d’exigence", "deduced"));

  const sector = w.client?.sector ?? need.common.find((c) => /^secteur\s/i.test(c.text))?.text.replace(/^secteur\s+/i, "").replace(/\s*·.*$/, "");
  if (sector) out.push(item("sectors", `${cap(sector)}, apprécié`, "deduced"));
  out.push(item("excludedCompanies", DEFAULT_EXCLUDED, "deduced"));
  // A field the recruiter said they did not know, after any value for it: to check with the client.
  const lastSaid = new Map<FieldKey, "value" | "unknown">();
  for (const r of readings) {
    for (const k of Object.keys(r?.criteria ?? {}) as FieldKey[]) lastSaid.set(k, "value");
    for (const k of r?.unknown ?? []) lastSaid.set(k, "unknown");
  }
  for (const [k, last] of lastSaid) {
    if (last !== "unknown" || !REQUIRED_ORDER.includes(k)) continue;
    const at = out.findIndex((c) => c.key === k);
    if (at >= 0) out.splice(at, 1, item(k, TO_CHECK, "toCheck"));
    else out.push(item(k, TO_CHECK, "toCheck"));
  }
  return out;
}

// ---------- The next question ----------

interface Question {
  /** Fields the reply asks (one, or the deductions to confirm). */
  pending: FieldKey[];
  group?: Criteria["pendingGroup"];
  /** Said before the question (« Je pars sur : … »), **bold** allowed. */
  lead?: string;
  ask: string;
  choices: string[];
  why: string;
}

const WHY: Record<FieldKey, string> = {
  contract: "Le contrat change tout le vivier : un freelance et un CDI ne se chassent pas au même endroit.",
  location: "Le lieu et le rythme sur site filtrent la base plus que tout autre critère.",
  seniority: "La fourchette d’expérience décide combien de profils de la base restent en lice.",
  skills: "Je ne garde comme indispensables que les compétences sans lesquelles la mission échoue : le reste devient un plus.",
  languages: "Une langue exigée à tort divise souvent la base par deux.",
  degree: "Pour ce métier, le diplôme peut être une obligation légale : mieux vaut le savoir avant de chercher.",
  currentCompanies: "Viser des entreprises précises aide à cibler l’approche.",
  excludedCompanies: "Je n’approche jamais quelqu’un chez le client ou chez vous.",
  sectors: "Le secteur départage deux profils proches, rarement plus.",
  companyTypes: "Un profil de grand groupe et un profil de start-up ne s’adaptent pas de la même façon.",
  careerProgression: "Le parcours dit si la personne tiendra le rôle dans la durée.",
};

function choicesFor(key: FieldKey, need: Need): string[] {
  const city = lineValue(need, "lieu", "location")?.value;
  switch (key) {
    case "contract":
      return ["Mission en freelance", "Freelance ou portage, peu importe", "CDI"];
    case "location":
      return city ? [`Sur site à ${city}`, `Hybride, 2 à 3 jours à ${city}`, "Full remote"] : ["Paris, 3 jours sur site", "Hybride, 2 jours sur site", "Full remote"];
    case "seniority":
      return ["3 à 5 ans", "5 à 10 ans", "10 ans et plus"];
    case "skills": {
      // What the need already names: one click keeps it as the indispensable skill.
      const tech = need.lines.filter((l) => l.key.startsWith("tech:")).map((l) => l.label);
      const common = need.common.filter((c) => !c.kind && c.text.length <= 32 && !/^secteur\s/i.test(c.text) && !LANGUAGE.test(c.text) && !NOT_SKILL.test(c.text)).map((c) => c.text);
      return [...new Set([...tech, ...common])].slice(0, 3);
    }
    case "languages":
      return ["Français seulement", "Anglais professionnel", "Anglais courant indispensable"];
    case "degree":
      // Levels, never schools; the accounting titles only where the law asks for them.
      return /compta|audit|commissaire|dscg|\bdec\b/i.test(jobWords(need))
        ? ["Diplôme d’expertise comptable (DEC)", "DSCG au minimum", "Pas d’exigence"]
        : ["Bac+5", "Bac+3", "Pas d’exigence"];
    default:
      return [];
  }
}

/** Jobs where ESN and consulting firms are a usual origin. */
const TECH_JOB = /\b(data|cloud|devops|d[ée]velopp|logiciel|saas|informatique|digital|num[ée]rique|si\b|sap|erp|cyber|s[ée]curit[ée] informatique|architecte|product|scrum|agile|migration|it\b|tech|conseil|consultant|ing[ée]nieur (?:logiciel|syst[èe]me|r[ée]seau))/iu;

function jobWords(need: Need): string {
  return [need.headline, need.name, ...need.lines.map((l) => l.value), ...need.targets.filter((t) => t.checked).map((t) => t.title)].join(" ");
}

function askFor(key: FieldKey): string {
  switch (key) {
    case "contract":
      return "Quel type de contrat : une mission en freelance ou portage, ou un poste en CDI ?";
    case "location":
      return "Où la personne sera-t-elle basée, et combien de jours sur site ?";
    case "skills":
      return "Quelles compétences sont vraiment indispensables, celles sans lesquelles la mission échoue ?";
    case "degree":
      return "Pour ce poste, un diplôme est-il exigé ?";
    default:
      return FIELD_BY_KEY[key].question;
  }
}

/** Words that start a value and are not names: lowered inside a sentence (« Paris », « Snowflake » are kept). */
const COMMON_START =
  /^(Mission|Anglais|Allemand|Espagnol|Italien|Néerlandais|Français|Pas|Peu|Plus|Moins|Hybride|Full|Sur|Télétravail|Freelance|Portage|Diplôme|Master|Licence|Ingénieur|Junior|Senior|Sénior|Confirmé|Confirmée|Expert|Experte|Grand|Grands|Grande|Au|Minimum|Secteur|Banque|Assurance|Rien|Un|Une|Le|La|Les|Des|Deux|Trois|Quatre|Cinq|Entre|De|Environ|Idéalement|Plutôt|Chez|Éviter|Le client|Profil|Pilotage|Multi|Relations|Droit|Accompagnement|Gestion|Bac|École|Ecole|Gros|Grosse|Grosses|Petite|Petites|Propreté|Restauration|Backlog|Rédaction|Bonne|Culture|Expérience|Coûts|Couts|Français seulement|Dont|Déjà|Sur site|Avec)\b/u;

/** A value inside a sentence: its first letter lowered unless it starts a name. */
export function inSentence(value: string): string {
  return COMMON_START.test(value) ? value.charAt(0).toLocaleLowerCase("fr") + value.slice(1) : value;
}

/** « **contrat** : mission en freelance ou portage, 6 mois ». */
/** One deduction put to the recruiter, as one would say it. */
function proposed(c: Criterion): string {
  if (c.key === "degree" && /^pas d/i.test(c.value)) return "Pour le diplôme, je ne mettrais pas d’exigence : ici, c’est le parcours qui compte.";
  if (c.key === "seniority") return `Je pars sur **${inSentence(c.value)}**${/exp[ée]rience/i.test(c.value) ? "" : " d’expérience"}.`;
  return `Pour ${FIELD_BY_KEY[c.key].label.toLocaleLowerCase("fr")}, je pars sur **${inSentence(c.value)}**.`;
}

function stated(c: Criterion): string {
  return `**${FIELD_BY_KEY[c.key].label.toLocaleLowerCase("fr")}** : ${inSentence(c.value)}`;
}

function times(asked: string[], key: string): number {
  return asked.filter((a) => a === key).length;
}

/** The next question, or undefined when the criteria are qualified. */
export function nextQuestion(items: Criterion[], asked: string[], need: Need): Question | undefined {
  const at = (key: FieldKey) => items.find((c) => c.key === key);
  for (let i = 0; i < REQUIRED_ORDER.length; i++) {
    const key = REQUIRED_ORDER[i];
    const c = at(key);
    if (!c) {
      if (times(asked, key) >= 2) continue;
      return { pending: [key], ask: askFor(key), choices: choicesFor(key, need), why: WHY[key] };
    }
    if (c.state !== "deduced" || times(asked, key) >= 2) continue;
    // Deductions in a row (the empty fields after them wait): confirmed together, three at most.
    const group: Criterion[] = [c];
    for (let j = i + 1; j < REQUIRED_ORDER.length && group.length < MAX_CONFIRM; j++) {
      const next = at(REQUIRED_ORDER[j]);
      if (!next) break;
      if (next.state === "deduced" && times(asked, next.key) < 2) group.push(next);
    }
    const one = group.length === 1;
    return {
      pending: group.map((g) => g.key),
      lead: one ? proposed(group[0]) : `Je pars sur : ${group.map(stated).join(" ; ")}.`,
      ask: one ? "C’est bien ça ?" : "C’est bien ça, ou je corrige quelque chose ?",
      choices: ["Oui, c’est ça", ...(group[0].key === "seniority" ? ["Plus senior", "Plus junior"] : group[0].key === "contract" ? ["Plutôt un CDI"] : [])],
      why: WHY[group[0].key],
    };
  }
  // Optional fields, in two questions at most: who to aim at or avoid, then the kind of company.
  if (!asked.includes("companies")) {
    const sector = at("sectors");
    const excluded = at("excludedCompanies")?.value ?? DEFAULT_EXCLUDED;
    const sectorLine = sector?.state === "deduced" ? ` Le secteur **${sector.value.replace(/, apprécié$/, "").toLocaleLowerCase("fr")}** sera un plus, pas une exigence.` : "";
    return {
      pending: ["currentCompanies", "excludedCompanies", ...(sector?.state === "deduced" ? (["sectors"] as FieldKey[]) : [])],
      group: "companies",
      lead: `L’essentiel est là. Côté approche, ${excluded === DEFAULT_EXCLUDED ? "je laisse de côté les personnes en poste chez nous, **Diametral**, et chez **Amaris Group**, notre concurrent direct" : `je laisse de côté les personnes en poste chez **${excluded.replace(/, ([^,]+)$/, " et chez $1")}**`}.${sectorLine}`,
      ask: "Des entreprises à viser, ou d’autres à éviter ?",
      choices: ["Rien à ajouter", clientName(need) ? `Éviter aussi ${clientName(need)}` : "Éviter aussi le client", "Peu importe"],
      why: WHY.excludedCompanies,
    };
  }
  if (!asked.includes("profile") && !at("companyTypes") && !at("careerProgression")) {
    return {
      pending: ["companyTypes", "careerProgression"],
      group: "profile",
      ...(TECH_JOB.test(jobWords(need))
        ? { ask: "Dernière précision, facultative : plutôt un parcours en grand groupe, en ESN ou en start-up, ou peu importe ?", choices: ["Peu importe", "Grand groupe", "ESN ou cabinet de conseil"] }
        : { ask: "Dernière précision, facultative : plutôt un parcours en grand groupe ou en PME, ou peu importe ?", choices: ["Peu importe", "Grand groupe", "PME ou ETI"] }),
      why: WHY.companyTypes,
    };
  }
  return undefined;
}

// ---------- One exchange ----------

function upsert(items: Criterion[], c: Criterion): Criterion[] {
  const at = items.findIndex((x) => x.key === c.key);
  if (at < 0) return [...items, c];
  return items.map((x, i) => (i === at ? c : x));
}

/** A typed answer kept as said for the field asked: trimmed, never reworded (REC-212). */
function verbatim(text: string): string {
  return cap(clean(text.replace(/^(?:alors|euh|bon|eh bien|ben|hmm|donc)[\s,]+/i, "")).replace(/[.!]+$/, "")).slice(0, 160);
}

interface Read {
  items: Criterion[];
  /** What was understood, for the acknowledgement. */
  understood: Criterion[];
  /** The message asked something or said nothing usable: the question comes again. */
  reask?: "why" | "again";
}

/** Reads the recruiter's answer to the pending question (and anything else it says). */
export function readAnswer(criteria: Criteria, text: string, client?: string, reading?: MessageReading): Read {
  if (reading) return readGiven(criteria, text, reading, client);
  let items = criteria.items;
  const understood: Criterion[] = [];
  const set = (key: FieldKey, value: string, state: CriterionState) => {
    const c = { key, value, state };
    items = upsert(items, c);
    if (!understood.some((u) => u.key === key)) understood.push(c);
    else understood.splice(understood.findIndex((u) => u.key === key), 1, c);
  };
  const n = norm(text);
  const found = criteriaOf(text);
  /** Everything the message says, as said; companies to avoid are added to the ones already excluded. */
  const takeFound = () => {
    for (const [k, v] of Object.entries(found) as [FieldKey, string][]) {
      const before = items.find((c) => c.key === k);
      if (k === "excludedCompanies" && before && !norm(before.value).includes(norm(v))) set(k, `${before.value}, ${v}`, "said");
      else set(k, v, "said");
    }
    // « Éviter aussi le client »: its name when the need knows it.
    if (/evit\w* (aussi |egalement )?(le client|la boite cliente|leur boite|chez le client)|pas (de candidats? )?chez le client|exclu\w* le client|sauf le client/.test(n)) {
      const before = items.find((c) => c.key === "excludedCompanies")?.value ?? DEFAULT_EXCLUDED;
      const name = client ?? "le client";
      if (!norm(before).includes(norm(name))) set("excludedCompanies", `${before}, ${name}`, "said");
    }
  };
  const pending = criteria.pending;
  const confirm = pending.length > 0 && criteria.pendingGroup === undefined && pending.every((k) => criteria.items.find((c) => c.key === k)?.state === "deduced");
  const nothingFound = Object.keys(found).length === 0;

  if (isQuestion(text) && nothingFound && !YES.test(n)) return { items, understood, reask: "why" };
  if (isUnknown(text)) {
    for (const k of pending) if (!found[k]) set(k, TO_CHECK, "toCheck");
  } else if (criteria.pendingGroup) {
    // The optional group: what is said is taken, the rest is « peu importe ».
    takeFound();
    // What the recruiter let stand is confirmed or « peu importe », without being repeated back.
    const spoken = understood.length;
    for (const k of pending) {
      const c = items.find((x) => x.key === k);
      if (k === "sectors" && c?.state === "deduced" && !/secteur|banque|assurance|indispensable/.test(n)) set("sectors", c.value, "said");
      else if (k === "excludedCompanies" && c?.state === "deduced") set("excludedCompanies", c.value, "said");
      else if (!c) set(k, ANY, "any");
    }
    understood.splice(spoken);
    if (nothingFound && spoken === 0 && !WHATEVER.test(n) && !YES.test(n) && !/rien|non\b/.test(n) && !isFiller(text) && text.trim().length > 3) {
      // Something said that no pattern reads: kept as said, on the first field of the group.
      set(pending[0], verbatim(text), "said");
    }
  } else if (confirm) {
    takeFound();
    const plain = YES.test(n) || isFiller(text) || (WHATEVER.test(n) && nothingFound);
    if (plain) {
      // Confirmed as read: not repeated back (« C’est noté » would read the list a second time).
      const spoken = understood.length;
      for (const k of pending) if (!found[k]) set(k, criteria.items.find((c) => c.key === k)!.value, "said");
      understood.splice(spoken);
    } else if (pending[0] === "seniority" && /plus senior|plus junior/.test(n)) {
      set("seniority", /plus senior/.test(n) ? "Plus senior que la fourchette proposée" : "Plus junior que la fourchette proposée", "said");
    } else if (pending[0] === "contract" && /\bcdi\b/.test(n) && !found.contract) {
      set("contract", "CDI", "said");
    } else if (nothingFound) {
      if (NO.test(n)) {
        // « Non » without saying what: the deductions are asked one by one.
        items = items.filter((c) => !pending.includes(c.key));
      } else {
        // Something no pattern reads: the value of a single deduction, kept as said; otherwise asked again.
        if (pending.length > 1 || text.trim().length <= 3) return { items, understood, reask: "again" };
        set(pending[0], verbatim(text), "said");
      }
    } else {
      // « Oui, mais en CDI », « Non, plutôt 8 ans » : corrected where said; what the correction lets
      // stand is taken as confirmed (the recruiter read it and changed only the rest).
      const spoken = understood.length;
      for (const k of pending) if (!found[k]) set(k, criteria.items.find((c) => c.key === k)!.value, "said");
      understood.splice(spoken);
    }
  } else {
    const key = pending[0];
    const others = (Object.keys(found) as FieldKey[]).filter((k) => k !== key);
    takeFound();
    // « Paris, 3 jours sur site » answers the place: kept whole rather than the words a pattern read.
    if (key && found[key] && !others.length && key !== "skills" && text.trim().split(/\s+/).length <= 14) set(key, verbatim(text), "said");
    // « Non, 15 ans minimum » to the languages question answers something else: the question waits.
    if (key && !found[key] && !others.length) {
      if (WHATEVER.test(n)) set(key, key === "degree" ? "Pas d’exigence" : ANY, key === "degree" ? "said" : "any");
      else if (isFiller(text) || (YES.test(n) && n.split(" ").length <= 2)) return { items, understood, reask: "again" };
      else if (key === "skills") {
        const tech = techOf(text);
        set("skills", tech.length ? tech.join(", ") : verbatim(text), "said");
      } else set(key, verbatim(text), "said");
    }
  }
  // « C’est pour 6 mois » at any point: the duration joins the contract (« Mission en freelance, 6 mois »).
  const duration = conditionsOf(text).find((c) => c.key === "duree")?.value;
  const contract = items.find((c) => c.key === "contract");
  if (duration && !found.contract && contract && contract.state !== "any" && contract.state !== "toCheck" && !norm(contract.value).includes(norm(duration)))
    set("contract", `${contract.value.replace(/,\s*\d+\s+(?:mois|ans?|semaines?).*$/i, "")}, ${duration.toLocaleLowerCase("fr")}`, contract.state);
  return { items, understood };
}

/**
 * The same, from what a model read in the message (converse.ts): the values it copied, what is left
 * open or unknown, the yes or no to a confirmation. Never a pattern: « CDI non, freelance » is
 * « freelance ».
 */
/** The place in a location value (« Sur site près de Lyon », « Lyon »), without its rhythm. */
function placeIn(value: string): string | undefined {
  const city = cityIn(value) ?? cityIn(`à ${value.trim()}`);
  if (!city) return undefined;
  const site = value.match(/(sur site|en présentiel|chez le client)[^,;]*/iu)?.[0];
  return site && site.includes(city) ? cap(site.trim()) : city;
}

function readGiven(criteria: Criteria, text: string, reading: MessageReading, client?: string): Read {
  let items = criteria.items;
  const understood: Criterion[] = [];
  const set = (key: FieldKey, value: string, state: CriterionState) => {
    const c = { key, value, state };
    items = upsert(items, c);
    const at = understood.findIndex((u) => u.key === key);
    if (at < 0) understood.push(c);
    else understood.splice(at, 1, c);
  };
  const pending = criteria.pending;
  const found = reading.criteria ?? {};
  const n = norm(text);
  const confirming = pending.length > 0 && !criteria.pendingGroup && pending.every((k) => criteria.items.find((c) => c.key === k)?.state === "deduced");
  const empty = !Object.keys(found).length && !reading.any?.length && !reading.unknown?.length;
  // What the model may let slip: « je demande au client » is unknown, a bare « non » to an open
  // question on one criterion leaves it open.
  const unknown = reading.unknown ?? (empty && isUnknown(text) ? pending.slice(0, confirming ? pending.length : 1) : []);
  const any = reading.any ?? (empty && !confirming && !isUnknown(text) && /^(non|nan|rien|aucun|aucune|pas (vraiment|specialement|particulierement|forcement)|rien de (special|particulier)|pas d'exigence)\b/.test(n) && pending.length ? [pending[0]] : []);
  const said = Object.keys(found).length + any.length + unknown.length;
  const confirm = confirming;

  for (const [k, raw] of Object.entries(found) as [FieldKey, string][]) {
    const before = items.find((c) => c.key === k);
    // « pas chez Capgemini »: the names only, the words around them say which field.
    const named = k === "excludedCompanies" ? raw.replace(/\b(?:le client|la boîte cliente)(?: lui-m[êe]me| elle-m[êe]me)?/iu, client ?? "le client") : raw;
    const v = k === "excludedCompanies" || k === "currentCompanies" ? named.replace(/^(?:pas (?:de candidats? )?(?:chez|de)|jamais chez|surtout pas chez|sauf|hors|[ée]viter|exclure|plut[ôo]t chez|id[ée]alement chez|chez|venant de|de chez)\s+/i, "").replace(/\s+(?:ni|et|ou)\s+/g, ", ").replace(/\s+aussi$/i, "") : k === "location" ? raw.replace(/^à\s+/iu, "") : raw;
    if (k === "excludedCompanies" && before && !norm(before.value).includes(norm(v))) set(k, `${before.value}, ${v}`, "said");
    // « Freelance » after « Mission, 6 mois »: the duration said before stays.
    else if (k === "contract" && before && !/\d/.test(v) && /\d+\s*(mois|ans?|semaines?)/i.test(before.value)) set(k, `${cap(v)}, ${before.value.match(/\d+\s*(?:mois|ans?|semaines?)/i)![0]}`, "said");
    else if (k === "location" && before && before.state !== "any" && before.state !== "toCheck" && !placeIn(v) && placeIn(before.value) && !/remote|distance/i.test(v))
      set(k, `${placeIn(before.value)}, ${v}`, "said");
    else set(k, cap(v), "said");
  }
  if (/evit\w* (aussi |egalement )?(le client|la boite cliente|leur boite|chez le client)|pas (de candidats? )?chez le client|exclu\w* le client|sauf le client/.test(norm(text)) && !found.excludedCompanies) {
    const before = items.find((c) => c.key === "excludedCompanies")?.value ?? DEFAULT_EXCLUDED;
    const name = client ?? "le client";
    if (!norm(before).includes(norm(name))) set("excludedCompanies", `${before}, ${name}`, "said");
  }
  for (const k of any) set(k, k === "degree" ? "Pas d’exigence" : ANY, k === "degree" ? "said" : "any");
  for (const k of unknown) set(k, TO_CHECK, "toCheck");

  if (criteria.pendingGroup) {
    // The optional group: what the recruiter let stand is confirmed or « peu importe », silently.
    const spoken = understood.length;
    for (const k of pending) {
      const c = items.find((x) => x.key === k);
      if (c?.state === "deduced") set(k, c.value, "said");
      else if (!c) set(k, ANY, "any");
    }
    understood.splice(spoken);
    return { items, understood };
  }
  if (confirm) {
    if (reading.confirms === false && !said) {
      // « Non » without saying what: the deductions are asked one by one.
      return { items: items.filter((c) => !pending.includes(c.key)), understood };
    }
    if (reading.confirms === undefined && !said) return { items, understood, reask: reading.asks ? "why" : "again" };
    // Confirmed, or corrected where said: with a « oui », what the correction lets stand is confirmed;
    // a correction alone confirms nothing else (the other deductions are put again, one by one).
    const spoken = understood.length;
    const agreed = reading.confirms === true || (reading.confirms === undefined && !said);
    if (agreed) for (const k of pending) if (!found[k] && !any.includes(k) && !unknown.includes(k)) set(k, criteria.items.find((c) => c.key === k)!.value, "said");
    understood.splice(spoken);
    return { items, understood };
  }
  // One field asked: answered, or the message said something else and the question waits.
  if (!said) return { items, understood, reask: reading.asks || isQuestion(text) ? "why" : "again" };
  return { items, understood };
}

/** The question the qualification is waiting on, for the reading of the next message. */
export function criteriaPending(need: Need): PendingQuestion {
  const criteria = need.criteria!;
  const pending = criteria.pending;
  const at = (k: FieldKey) => criteria.items.find((c) => c.key === k);
  const closing = criteria.closing;
  if (closing) {
    if (closing.step === "own") return { kind: "closing", step: "own", ask: closing.own?.ask, choices: [...CLOSING_CHOICES.own] };
    if (closing.step === "keep") return { kind: "closing", step: "keep", ask: closing.point?.ask, choices: [...CLOSING_CHOICES.keep] };
    return { kind: "closing", step: closing.step, ask: "Avez-vous d’autres questions, ou un point que nous n’avons pas abordé ?", choices: closing.step === "more" ? [...CLOSING_CHOICES.more] : [] };
  }
  if (criteria.pendingGroup) {
    const q = nextQuestion(criteria.items, criteria.asked.slice(0, -1), need);
    return { kind: "group", ask: q?.ask, choices: q?.choices ?? [], fields: pending, why: WHY[pending[1] ?? pending[0]] };
  }
  if (pending.length && pending.every((k) => at(k)?.state === "deduced")) {
    return { kind: "confirm", choices: ["Oui, c’est ça"], fields: pending, deduced: pending.map((k) => ({ key: k, value: at(k)!.value })), why: WHY[pending[0]] };
  }
  const key = pending[0];
  if (!key) return { kind: "done", choices: [] };
  return { kind: "criteria", ask: askFor(key), choices: choicesFor(key, need), fields: [key], why: WHY[key] };
}

// ---------- Plans ----------

/** What a value is, said before it when several are acknowledged together. */
const ACK_LABEL: Record<FieldKey, string> = {
  contract: "contrat",
  location: "lieu",
  seniority: "expérience",
  skills: "compétences",
  languages: "langues",
  degree: "diplôme",
  currentCompanies: "entreprises visées",
  excludedCompanies: "entreprises exclues",
  sectors: "secteur",
  companyTypes: "entreprises d’origine",
  careerProgression: "parcours",
};

/** The values understood in one exchange: « **6 mois en freelance** », or « contrat **…** et langues **…** ». */
function ackOf(items: Criterion[]): string {
  if (items.length === 1) return `**${sentenceOf(items[0])}**`;
  return joinFr(
    items.map((c) =>
      c.state === "toCheck" || c.state === "any" || c.key === "excludedCompanies" || c.key === "currentCompanies"
        ? `**${sentenceOf(c)}**`
        : `${ACK_LABEL[c.key]} **${sentenceOf(c)}**`,
    ),
  );
}

function sentenceOf(c: Criterion): string {
  if (c.state === "toCheck") return `${FIELD_BY_KEY[c.key].label.toLocaleLowerCase("fr")} à vérifier avec le client`;
  if (c.state === "any") return `${FIELD_BY_KEY[c.key].label.toLocaleLowerCase("fr")} : peu importe`;
  if (c.key === "excludedCompanies") return `jamais chez ${c.value}`;
  if (c.key === "currentCompanies") return `idéalement chez ${c.value}`;
  return inSentence(c.value);
}

function requiredState(items: Criterion[]): { known: number; total: number } {
  const known = REQUIRED_FIELDS.filter((f) => items.some((c) => c.key === f.key && c.state !== "deduced")).length;
  return { known, total: REQUIRED_FIELDS.length };
}

function questionPlan(q: Question, criteria: Criteria, lead: string, stage: Plan["stage"]): Plan {
  const next: Criteria = {
    ...criteria,
    pending: q.pending,
    pendingGroup: q.group,
    asked: [...criteria.asked, ...(q.group ? [q.group] : q.pending)],
    exchanges: criteria.exchanges + 1,
  };
  return {
    stage,
    lines: [],
    patch: { criteria: next },
    lead: [lead, q.lead].filter(Boolean).join(" ").trim(),
    question: q.ask,
    choices: q.choices.length ? q.choices.slice(0, 3) : undefined,
    topic: `criteria.${q.group ?? q.pending.join("+")}`,
    confident: true,
  };
}

/** « Les 6 critères essentiels sont posés », said once, when the criteria end. */
function tailOf(criteria: Criteria): string {
  const { known, total } = requiredState(criteria.items);
  const toCheck = criteria.items.filter((c) => c.state === "toCheck").length;
  return known === total
    ? `Les **${total} critères essentiels** sont posés${toCheck ? `, dont ${toCheck === 1 ? "un" : toCheck} à vérifier avec le client` : ""}.`
    : `${known} critères essentiels sur ${total} sont posés ; le reste partira « à préciser ».`;
}

function donePlan(criteria: Criteria, lead: string, validate: string, withTail = true): Plan {
  return {
    stage: criteria.closing ? "closing" : "criteria",
    lines: [],
    patch: { criteria: { ...criteria, pending: [], pendingGroup: undefined, done: true, exchanges: criteria.exchanges + 1 } },
    lead: `${lead} ${withTail ? tailOf(criteria) : ""} ${validate}`.replace(/\s+/g, " ").trim(),
    topic: "final",
    confident: true,
  };
}

// ---------- The end of the brief: the recruiter’s own questions, then « autre chose ? » ----------
//
// Once the criteria are qualified, the assistant asks the questions the recruiter added to their
// briefs (data/myQuestions.ts), one by one, then whether a point was left out. A point raised is
// written in the sheet as said, then offered as a question of the next briefs: each recruiter builds
// their own interview. Three points at most, then the need can be validated.

const MAX_POINTS = 3;

/** The buttons of each step (a click is read by its words: no model needed). */
export const CLOSING_CHOICES = {
  more: ["Non, c’est tout", "Oui, un point"],
  own: ["Je ne sais pas", "Ne plus la poser"],
  keep: ["Oui, l’ajouter", "Non, juste cette fois"],
} as const;

function closingPlan(criteria: Criteria, closing: Closing, lead: string, question: string, choices: readonly string[] | undefined, extra: Partial<Plan> = {}): Plan {
  return {
    stage: "closing",
    lines: [],
    patch: { criteria: { ...criteria, pending: [], pendingGroup: undefined, closing } },
    lead: lead.replace(/[ \t]+/g, " ").trim(),
    question,
    ...(choices ? { choices: [...choices] } : {}),
    topic: `closing.${closing.step}`,
    confident: true,
    ...extra,
  };
}

/** After the criteria: the recruiter’s own questions one by one, then « autre chose ? »; the end when nothing is left. */
function closePlan(criteria: Criteria, lead: string, validate: string, own: OwnQuestion[], extra: Partial<Plan> = {}): Plan {
  const closing: Closing = criteria.closing ?? { step: "more", asked: [], points: 0 };
  const tail = criteria.closing ? "" : tailOf(criteria);
  const next = own.find((q) => !closing.asked.some((a) => norm(a) === norm(q.ask)));
  if (next) {
    const intro = criteria.closing?.step === "own" ? "Une autre de vos questions de cadrage :" : `${tail} Avant de conclure, une question que vous avez ajoutée à vos cadrages :`;
    return closingPlan(criteria, { ...closing, step: "own", own: next, point: undefined, asked: [...closing.asked, next.ask] }, `${lead} ${intro}`, next.ask, CLOSING_CHOICES.own, extra);
  }
  if (closing.points >= MAX_POINTS) return { ...donePlan({ ...criteria, closing }, lead, validate, false), ...extra };
  // The whole question once (« avant de conclure » only when no own question said it already), then shorter.
  const question = closing.points
    ? "Autre chose à aborder avant de conclure ?"
    : `${closing.asked.length ? "A" : "Avant de conclure : a"}vez-vous d’autres questions, ou un point que nous n’avons pas abordé ?`;
  return closingPlan(criteria, { ...closing, step: "more", own: undefined, point: undefined }, `${lead} ${tail}`, question, CLOSING_CHOICES.more, extra);
}

/** « Il faut le permis B » → « Permis B »: the name of a point in the sheet, 1 to 3 words. */
function labelOf(point: string): string {
  // The first clause, without the words that introduce it (« le client veut quelqu’un qui a déjà travaillé en banque » → « Banque »).
  let p = (point.replace(/[?!.]+$/, "").split(/\s*[,;:]\s+|\s+(?:car|parce que|puisque)\s+/u)[0] ?? "").trim();
  const intro = [
    /^(?:est-ce qu[e’']\s*|il faut(?:drait)?(?: que)?|faut-il|on veut|on cherche|le client (?:veut|souhaite|demande|exige|accepte)(?:-il)?|ils veulent|savoir si|demander si|v[ée]rifier si)\s+/iu,
    /^(?:quelqu[’']un|une personne|la personne|un profil|des profils|des gens)(?:\s+qui)?\s+/iu,
    /^(?:doit|devra|peut|pourra|a|ait|est|soit|sait|connaît|connaisse|maîtrise|vient|vienne)(?:-elle)?\s+/iu,
    /^(?:d[ée]j[àa]|bien|vraiment|aussi)\s+/iu,
    /^(?:travaill[ée]|[ée]t[ée]|pass[ée]|avoir|être|venir)\s+/iu,
    /^(?:en|dans|chez|sur|de|du|des|à|au|aux)\s+/iu,
    /^(?:le|la|les|un|une|des|du|de la|de l[’']|l[’'])\s*/iu,
  ];
  for (const re of intro) p = p.replace(re, "");
  const words = p.split(/\s+/).slice(0, 3);
  while (words.length > 1 && /^(qui|que|a|de|du|des|en|et|ou|le|la|les|un|une|sur|pour|avec|dans)$/i.test(words[words.length - 1])) words.pop();
  return cap(words.join(" ")).slice(0, 24).trim() || "Point soulevé";
}

/** The point as a question to ask at the next briefs, when no model wrote one. */
function questionOf(point: string): string {
  const p = point.trim().replace(/[.!]+$/, "");
  if (p.endsWith("?")) return cap(p);
  // The first clause carries the point (« il faut le permis B, ils bougent sur les chantiers »).
  const head = p.split(/\s*[,;:]\s+|\s+(?:car|parce que|puisque)\s+/u)[0] || p;
  const lower = head.charAt(0).toLocaleLowerCase("fr") + head.slice(1);
  const asked =
    lower.match(/^il (?:faut|faudrait)(?: que)? (.+)$/u)?.[1].replace(/^(.+)$/u, "Faut-il $1") ??
    lower.match(/^la personne (doit|devra|peut|pourra) (.+)$/u)?.slice(1).join("-elle ") ??
    lower.match(/^le client (veut|souhaite|demande|exige|accepte) (.+)$/u)?.slice(1).join("-il ");
  if (asked) return `${cap(asked.startsWith("Faut-il") ? asked : /^(doit|devra|peut|pourra)-elle/.test(asked) ? `La personne ${asked}` : `Le client ${asked}`)} ?`;
  return `Qu’en est-il de ce point : ${lower} ?`;
}

const DONE = /^(non|nan|rien|aucun|aucune|c'est tout|ca sera tout|ce sera tout|ca ira|tout est bon|c'est bon|pas d'autres?|non merci|je crois que c'est tout|on a fait le tour|c'est complet|rien d'autre|rien a ajouter)\b/;
const BARE_YES = /^(oui|ouais|si|euh oui|oui oui|j'ai une question|une question|un point|une chose|oui un point|oui une question|oui une chose|oui j'ai une question|oui j'ai un point|oui il y a un point|oui encore un point|encore un point)\b/;

/** One exchange of the end of the brief. */
function planClosing(need: Need, text: string, validate: string, reading: MessageReading | undefined, own: OwnQuestion[]): Plan {
  const criteria = need.criteria!;
  const closing = criteria.closing!;
  const n = norm(text);
  const answer = reading?.answer;
  const picked = (choice: string) => answer === choice || n === norm(choice);

  if (closing.step === "own" && closing.own) {
    const q = closing.own;
    const line = (value: string, provenance: Provenance): LineDraft => ({ key: `perso:${norm(q.ask).slice(0, 48)}`, label: q.label, value, provenance, section: "points" });
    if (picked(CLOSING_CHOICES.own[1]) || /\b(ne (plus )?la pose(z|r)? plus|ne plus (la |me la )?poser|retire[sz]? (la|cette) question|plus besoin de (la|cette) question)\b/.test(n))
      return closePlan(criteria, "C’est retiré : je ne la poserai plus.", validate, own, { drop: q.ask });
    if (picked(CLOSING_CHOICES.own[0]) || answer === UNKNOWN_ANSWER || isUnknown(text) || /\b(je demande|a voir avec)\b/.test(n))
      return { ...closePlan(criteria, "Je la note à vérifier avec le client.", validate, own), lines: [line(TO_CHECK, "unclear")] };
    if (isFiller(text) || !text.trim()) return closePlan(criteria, "Je la laisse de côté pour ce besoin.", validate, own);
    const value = verbatim(text);
    return { ...closePlan(criteria, `Noté : **${value}**.`, validate, own), lines: [line(value, "said")] };
  }

  if (closing.step === "keep" && closing.point) {
    const yes = picked(CLOSING_CHOICES.keep[0]) || (!picked(CLOSING_CHOICES.keep[1]) && (YES.test(n) || /^(ajoute|garde|vas-y|allez)/.test(n)) && !/\b(juste|seulement|pas|non)\b/.test(n));
    const kept = yes ? closing.point : undefined;
    const ack = kept ? "C’est ajouté : je la poserai à la fin de vos prochains cadrages, et vous pourrez me dire de ne plus la poser." : "Entendu, elle reste propre à ce besoin.";
    const next: Criteria = { ...criteria, closing: { ...closing, asked: kept ? [...closing.asked, kept.ask] : closing.asked } };
    return closePlan(next, ack, validate, own, kept ? { keep: kept } : {});
  }

  // « Autre chose ? » (or « lequel ? »)
  const point = reading?.point;
  const words = n.split(" ").length;
  if (picked(CLOSING_CHOICES.more[0]) || (!point && DONE.test(n) && words <= 8)) return donePlan({ ...criteria, closing: { ...closing, step: "more" } }, "Merci, on a fait le tour.", validate, false);
  if (picked(CLOSING_CHOICES.more[1]) || (!point && BARE_YES.test(n) && words <= 6) || isFiller(text)) {
    if (closing.step === "which") return closePlan(criteria, "", validate, own);
    return closingPlan(criteria, { ...closing, step: "which" }, "Je vous écoute.", "Quel point voulez-vous aborder ?", undefined);
  }
  const counted: Criteria = { ...criteria, closing: { ...closing, points: closing.points + 1 } };
  // A criterion said at the end (« ah, et anglais courant ») goes to the criteria, not to the questions.
  const criterionOnly = reading ? !point && Object.keys(reading.criteria ?? {}).length > 0 : Object.keys(criteriaOf(text)).length > 0 && words <= 12;
  if (criterionOnly) {
    const read = readAnswer({ ...criteria, pending: [], pendingGroup: undefined }, text, clientName(need), reading);
    if (read.understood.length) return closePlan({ ...counted, items: read.items }, `Noté : ${ackOf(read.understood)}.`, validate, own);
  }
  // A question about Speedway itself (« comment je lance la recherche ? »): answered by the reply, not kept.
  if (reading?.asks && !point) return closePlan(counted, "", validate, own);
  const said = verbatim(text.replace(/^(?:oui|ouais|si|alors|euh|ah|et)[\s,!.:]+/iu, "").replace(/^(?:j[’']ai une question|une question|un point|une chose)\s*[:,]?\s*/iu, ""));
  const q: OwnQuestion = point ? { ask: point.question, label: point.label } : { ask: questionOf(said), label: labelOf(said) };
  return {
    ...closingPlan(
      criteria,
      { ...closing, step: "keep", point: q, points: closing.points + 1 },
      `Je l’ajoute à la fiche. Je peux aussi le poser à la fin de vos prochains cadrages, ainsi : « ${q.ask} »`,
      "Voulez-vous l’ajouter à vos questions de cadrage ?",
      CLOSING_CHOICES.keep,
    ),
    lines: [{ key: `point:${closing.points + 1}`, label: q.label, value: said, provenance: "said", section: "points" }],
  };
}

/**
 * After the need is complete (engine.ts « final », or a need taken over and confirmed): the grid is
 * seeded and the first criterion asked. `lead` is what the reply says before (the acknowledgement).
 */
export function startCriteria(need: Need, said: string[], lead: string, validate: string, readings: (MessageReading | undefined)[] = [], own: OwnQuestion[] = []): Plan {
  const criteria: Criteria = { items: seedCriteria(need, said, readings), pending: [], asked: [], exchanges: 0 };
  const q = nextQuestion(criteria.items, criteria.asked, need);
  if (!q) return closePlan(criteria, lead, validate, own);
  const { known } = requiredState(criteria.items);
  const deduced = criteria.items.filter((c) => c.state === "deduced" && REQUIRED_ORDER.includes(c.key)).length;
  const saidPart = known ? `vous m’en avez déjà donné ${known === 1 ? "un" : numberWord(known).toLocaleLowerCase("fr")}` : "";
  // « je vous fais valider » only when the first question puts deductions to the recruiter.
  const confirming = q.pending.every((k) => criteria.items.find((c) => c.key === k)?.state === "deduced");
  const deducedPart = deduced && confirming ? "je vous fais valider ce que j’en déduis du besoin" : "";
  const intro = `Passons aux **critères de recherche**${saidPart || deducedPart ? ` : ${[saidPart, deducedPart].filter(Boolean).join(", ")}.` : ", en quelques questions."}`;
  return questionPlan(q, criteria, `${lead}\n\n${intro}`, "criteria");
}

/** One exchange of the qualification. `validate`: the closing line (« Vous pouvez valider… »). */
export function planCriteria(need: Need, text: string, validate: string, reading?: MessageReading, own: OwnQuestion[] = []): Plan {
  const criteria = need.criteria!;
  if (criteria.closing) return planClosing(need, text, validate, reading, own);
  const read = readAnswer(criteria, text, clientName(need), reading);
  if (read.reask) {
    // The same question again, once: the entries it added to `asked` are taken back, then re-added.
    const back = criteria.pendingGroup ? 1 : criteria.pending.length;
    const q = nextQuestion(criteria.items, criteria.asked.slice(0, criteria.asked.length - back), need);
    const pending = criteria.pending[0];
    const why = pending ? WHY[pending] : "";
    if (q && times(criteria.asked, criteria.pendingGroup ?? pending ?? "") < 2) {
      const lead = read.reask === "why" ? why : "Je n’ai pas bien saisi votre réponse.";
      return questionPlan(q, criteria, lead, "reask");
    }
  }
  const items = read.items;
  const understood = read.understood.filter((c) => c.state !== "any" || !criteria.pendingGroup);
  // The templates vary from one exchange to the next, as one would speak (the model rewords them when it can).
  const turn = criteria.exchanges % 3;
  const ack = understood.length
    ? [`Noté : ${ackOf(understood)}.`, `Je retiens ${ackOf(understood)}.`, `Entendu pour ${ackOf(understood)}.`][turn]
    : read.reask
      ? "Je laisse ce point ouvert pour l’instant."
      : (reading ? reading.confirms : YES.test(norm(text))) && criteria.pending.length && !criteria.pendingGroup
        ? ["Merci, je garde ça.", "Je garde ça tel quel.", "Validé de mon côté."][turn]
        : ["Merci.", "Je vois.", "Entendu."][turn];
  const next: Criteria = { ...criteria, items };
  if (next.exchanges >= MAX_EXCHANGES) return closePlan(next, ack, validate, own);
  const q = nextQuestion(items, next.asked, need);
  if (!q) return closePlan(next, ack, validate, own);
  return questionPlan(q, next, ack, "criteria");
}

/** The qualification is under way: the next message answers it. */
export function criteriaActive(need: Need): boolean {
  return !!need.criteria && !need.criteria.done && need.targets.length > 0;
}

/** The client's own name when the need gives one (« Caisse Rhodanienne »), not a description (« une banque »). */
function clientName(need: Need): string | undefined {
  const value = need.client ?? need.lines.find((l) => l.key === "client" && l.provenance === "said")?.value;
  return value && /^[A-ZÀ-Ý]/.test(value) && !/^(Une?|La|Le|Les|Des)\s/.test(value) ? value : undefined;
}
