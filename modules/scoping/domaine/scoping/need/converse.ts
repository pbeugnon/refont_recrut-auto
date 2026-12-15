// The conversation layer of the need assistant (Speedway 01), the same in writing and aloud.
//
// The planner (engine.ts, criteria.ts) decides what the assistant does: the order of the questions,
// what lands in the sheet, the profiles, the criteria. It reads well what it expects and badly the
// rest (« CDI non, freelance », « bof, plutôt la deuxième », « pourquoi tu demandes ça ? »), and its
// replies are written from templates. So a language model does two things around it, and only these:
//   1. READ the recruiter's message: which offered answer it means, the criteria it gives (copied word
//      for word, REC-212), what is left open or unknown, the question it asks. The planner takes this
//      reading instead of guessing with patterns.
//   2. SAY the planner's reply as a recruiter would: react to what was just said, answer a question,
//      then ask the planner's question. The facts and the question stay the planner's.
// Both are checked here; whatever fails (no key, quota, slow, off the rails), the planner reads and
// speaks alone, as before. Pure: no fetch, no React (the server and the tests share it).

import { FIELD_BY_KEY, FIELDS, type FieldKey } from "../../../../../packages/socle/domaine/data/fields";
import { isFiller, isUnknown, norm, stripMarks } from "./text";

// ---------- Types ----------

/** How the assistant read a message of the recruiter (kept on the message: the planner reads it back). */
export interface MessageReading {
  /**
   * The offered answer the message means, exactly as offered (« Oui, il faut la livrer », « Je ne sais
   * pas »); « libre » for an answer none of them says; « aucune » when the message does not answer.
   */
  answer?: string;
  /** The domain the need belongs to, when the first message says it or the recruiter says the track is wrong. */
  domain?: string;
  /** The first message is a job posting pasted as is (not a recruiter's description). */
  posting?: boolean;
  /** Criteria the message gives, copied word for word, field by field. */
  criteria?: Partial<Record<FieldKey, string>>;
  /** Fields the recruiter leaves open (« peu importe »). */
  any?: FieldKey[];
  /** Fields the recruiter does not know (« je ne sais pas, je demande au client »). */
  unknown?: FieldKey[];
  /** To a confirmation: yes or no. */
  confirms?: boolean;
  /** A question the recruiter asks the assistant, in a few words. */
  asks?: string;
  /** The start date and the budget (TJM, salary), word for word: no criterion holds them. */
  start?: string;
  budget?: string;
  /**
   * At the end of the brief, the point the recruiter raises, as a question to ask at their next briefs
   * (« Le permis B est-il nécessaire ? ») and its short name in the sheet (« Permis B »).
   */
  point?: { question: string; label: string };
  /**
   * The Mom Test (Rob Fitzpatrick): a quality said without an example (« autonome », « bon
   * relationnel ») says nothing the search can use. Its words as typed, and the question that brings
   * it back to a concrete situation, to ask the client. Never a criterion.
   */
  vague?: { said: string; ask: string }[];
}

export const FREE_ANSWER = "libre";
export const NO_ANSWER = "aucune";
export const UNKNOWN_ANSWER = "Je ne sais pas";

/** What the last reply asked, for the reading. */
export interface PendingQuestion {
  kind: "first" | "mission" | "decide" | "last" | "probe" | "criteria" | "confirm" | "group" | "closing" | "done";
  /** The end of the brief (criteria.ts): one of the recruiter's own questions, « autre chose ? », « lequel ? », « je l'ajoute ? ». */
  step?: "own" | "more" | "which" | "keep";
  ask?: string;
  /** Every answer the planner knows for it (the first three are the buttons). */
  choices: string[];
  /** The missions of the other domains, with the question they answer: an answer may describe one. */
  others?: { label: string; about: string }[];
  /** The domains the planner knows (id → what it covers): the first message, or a track said to be wrong. */
  domains?: { id: string; about: string }[];
  /** The domain followed so far. */
  domain?: string;
  /** The criteria asked. */
  fields?: FieldKey[];
  /** The deductions put to the recruiter to confirm. */
  deduced?: { key: FieldKey; value: string }[];
  /** Why it is asked (to answer a « pourquoi ? »). */
  why?: string;
}

export interface Exchange {
  role: "user" | "assistant";
  text: string;
}

export interface ReadRequest {
  text: string;
  history: Exchange[];
  pending: PendingQuestion;
  /** The criteria known so far (« Contrat : CDI »). */
  sheet: string[];
}

export interface SayRequest {
  text: string;
  history: Exchange[];
  /** The planner's reply: the facts to say. */
  canon: string;
  /** The question it ends with (undefined when nothing is asked). */
  question?: string;
  choices?: string[];
  /** What this exchange wrote in the sheet (« Contrat : Mission en freelance, 6 mois »). */
  noted: string[];
  /** The question the recruiter asked, read in their message. */
  asks?: string;
  /** Why the pending question matters (to answer a « pourquoi ? »). */
  why?: string;
  stage: string;
  /** The reply is said aloud (the voice version of 01). */
  voice: boolean;
  client?: string;
  /** The target profiles of the sheet, in order (checked ones), when there are some. */
  profiles?: string[];
  /** The qualities the message said without an example (Mom Test): never repeated as requirements. */
  vague?: string[];
}

// ---------- 1 · Reading ----------

const FIELD_HELP: Record<FieldKey, string> = {
  contract: "type de contrat et durée (« freelance », « CDI », « mission de 6 mois »)",
  location: "où la personne travaillera : ville ou site, jours sur site, télétravail (« sur site près de Lyon, 1j tt max », « full remote possible »)",
  seniority: "années d’expérience ou niveau (« 8 ans minimum », « senior »)",
  skills: "compétences, outils, technologies indispensables",
  languages: "langues et niveau",
  degree: "niveau de diplôme (« bac+5 », « DEC ») — jamais une école",
  currentCompanies: "entreprises précises où aller chercher la personne (les noms)",
  excludedCompanies: "entreprises où ne pas aller chercher (les noms ; « le client » si c’est le client)",
  sectors: "secteur d’où la personne devrait venir",
  companyTypes: "type d’entreprise d’origine (grand groupe, PME, ESN, start-up…)",
  careerProgression: "parcours attendu (« a déjà managé », « multi-sites »)",
};

function pendingText(p: PendingQuestion): string {
  const label = (k: FieldKey) => FIELD_BY_KEY[k].label.toLocaleLowerCase("fr");
  switch (p.kind) {
    case "first":
      return `Rien encore : c’est le premier message, la description du besoin.${p.choices.length ? ` Si le message dit déjà clairement la mission, choisis-la dans "answer" parmi : ${p.choices.map((c) => `« ${c} »`).join(", ")}.` : ""}`;
    case "done":
      return "Plus de question en cours : le besoin est complet, la personne peut le valider ou changer quelque chose.";
    case "closing": {
      const offered = p.choices.map((c) => `« ${c} »`).join(", ");
      if (p.step === "own") return `Une question que la personne a elle-même ajoutée à ses cadrages : « ${p.ask} ». La réponse est libre : "answer" vaut "${FREE_ANSWER}" si le message y répond, ou l’une de : ${offered}.`;
      if (p.step === "keep") return `L’assistant propose d’ajouter cette question aux prochains cadrages de la personne : « ${p.ask} ». Réponses : ${offered}.`;
      return `Fin du cadrage : « ${p.ask} »${offered ? ` Réponses proposées : ${offered}.` : ""} Si le message soulève un point (une exigence, une question à se poser sur ce besoin, une information), remplis "point" ; un critère de recherche (langue, lieu, contrat…) va dans "criteria", pas dans "point" ; une question sur l’outil lui-même va dans "asks".`;
    }
    case "confirm":
      return `L’assistant a proposé ces déductions et demandé de les confirmer : ${(p.deduced ?? []).map((d) => `${label(d.key)} = « ${d.value} »`).join(" ; ")}. Remplis "confirms" (true si la personne valide, false si elle conteste) et, si elle donne une autre valeur, mets-la dans "criteria" (« 5 à 12 c’est large, au moins 7 ans » → seniority « au moins 7 ans »).`;
    case "group":
      return `Question facultative : « ${p.ask} » (champs : ${(p.fields ?? []).map(label).join(", ")}).`;
    case "criteria":
      return `Question : « ${p.ask} » (champ : ${(p.fields ?? []).map(label).join(", ")}). Réponses proposées : ${p.choices.map((c) => `« ${c} »`).join(", ")}.`;
    default:
      return `Question : « ${p.ask} ». Réponses possibles : ${[...p.choices, UNKNOWN_ANSWER].map((c) => `« ${c} »`).join(", ")}.${p.others?.length ? `
Si la réponse décrit plutôt une autre mission, choisis-la parmi celles-ci (réponse « … » à la question entre parenthèses) : ${p.others.map((c) => `« ${c.label} » (${c.about})`).join(" ; ")}.` : ""}`;
  }
}

export function readPrompt(r: ReadRequest): string {
  const p = r.pending;
  const choosing = p.kind === "mission" || p.kind === "decide" || p.kind === "last" || p.kind === "probe" || p.kind === "first" || p.kind === "closing";
  const raising = p.kind === "closing" && (p.step === "more" || p.step === "which");
  const domains = p.domains?.length
    ? `\nDomaines connus de l’assistant : ${p.domains.map((d) => `${d.id} = ${d.about}`).join(" ; ")}.${p.domain ? ` L’assistant suit aujourd’hui le domaine ${p.domain}.` : ""}`
    : "";
  return `Tu lis le dernier message d’un·e recruteur·se qui fait le brief d’un besoin avec un assistant. Tu ne réponds pas : tu dis ce que le message veut dire, en JSON.

Ce que l’assistant vient de demander : ${pendingText(p)}${domains}

Critères déjà connus : ${r.sheet.length ? r.sheet.join(" ; ") : "aucun"}.

Champs de critères :
${FIELDS.map((f) => `- ${f.key} : ${FIELD_HELP[f.key]}`).join("\n")}

Réponds en JSON :
{
  "answer": ${choosing ? `la réponse possible que le message veut dire, recopiée EXACTEMENT, ou "${FREE_ANSWER}" si le message répond avec ses propres mots sans correspondre à aucune, ou "${NO_ANSWER}" s’il ne répond pas` : `"${NO_ANSWER}"`},${domains ? `
  "domain": ${p.kind === "first" ? "l’id du domaine que le message décrit (le métier recherché, pas celui des personnes citées en contexte)" : "l’id du bon domaine SEULEMENT si la personne dit que l’assistant se trompe de métier ou de piste, sinon null"},` : ""}${p.kind === "first" ? `
  "posting": true si le message est une fiche de poste recopiée telle quelle (titres, sections, « Missions : », « Profil : »), false si c’est la personne qui raconte son besoin,` : ""}
  "criteria": { "<champ>": "<extrait du message copié mot pour mot>" },
  "any": [champs que la personne laisse ouverts : « peu importe », « pas d’exigence », « non » à « un diplôme est-il exigé ? »],
  "unknown": [champs qu’elle ne connaît pas : « je ne sais pas », « je demande au client »],
  "confirms": true | false | null,
  "asks": "la question que la personne pose elle-même à l’assistant dans CE message, en quelques mots" | null,
  "start": "la date ou le délai de démarrage, copié mot pour mot" | null,
  "budget": "le budget, TJM ou salaire, copié mot pour mot (ou la réserve sur le budget)" | null,
  "vague": [{ "said": "la qualité floue, copiée mot pour mot", "ask": "la question concrète à poser au client" }]${
    raising
      ? `,
  "point": { "question": "le point soulevé, tourné en question courte et générale à poser à chaque cadrage, pour n’importe quel poste (« il faut le permis B, ils bougent sur les chantiers » → « Le permis B est-il nécessaire ? »)", "label": "son nom en 1 à 3 mots (« Permis B »)" } | null`
      : ""
  }
}

Règles :
- Lis TOUT le message : chaque critère qu’il mentionne, même s’il ne répond pas à la question posée (« français ça suffit, et vraiment conducteur de travaux cinq ans » → languages ET seniority).
- "criteria" : seulement ce que le message affirme, copié mot pour mot (même orthographe) : les mots de la valeur, sans introduction ni justification (« anglais obligatoire, le client bosse avec Londres » → languages « anglais obligatoire »), mais avec toutes ses précisions (« au moins 7 ans, dont 3 comme PO sur des sujets data » → seniority, en entier). Une négation compte : « CDI non, freelance » → contract « freelance ». Rien d’écrit pour un champ : ne le mets pas.
- "location" : où la personne travaillera, en entier (« oui sur site, 1j tt max » → « sur site, 1j tt max »), jamais une ville citée pour autre chose (l’équipe à Lille alors que c’est full remote : « full remote possible » ; « un client éditeur à Paris » dit où est le client, pas où travaillera la personne : pas de "location").
- Entreprises : « on évite le client lui-même et Fayat aussi » → excludedCompanies « le client lui-même et Fayat ». Un secteur que la personne VEUT (« des gens qui viennent de banques ») va dans "sectors", jamais dans les exclusions.
- À une question ouverte sur un critère, « non », « rien », « aucune », « pas spécialement » → ce champ dans "any". Mais « ok », « hmm », « d’accord » seuls ne disent rien : ni "any", ni "unknown".
- Un « oui », « ok », « ça marche » ne choisit une réponse que si la question appelle un oui, ou si l’assistant vient de proposer une réponse à confirmer (« Flutter, donc multiplateforme, c’est bien ça ? » → la réponse « Flutter »). À une question ouverte, c’est "${NO_ANSWER}".
- Une réponse approximative, familière ou décrite avec ses propres mots compte : « plutôt à monter », « bof, pas vraiment claire », « il gère les équipes sur place, les sous-traitants » (→ encadrer une équipe) → la réponse qui dit la même chose, pas "libre".
- Si le message répond en donnant une date ou une échéance précise (« fin mars, avant la saison »), "answer" vaut "libre" : la précision compte plus que la réponse générale.
- Une qualité générale dite sans exemple concret (« autonome », « bon relationnel », « dynamique », « rigoureux », « leader », « proactif », « solide techniquement », « qui sait fédérer ») n’est PAS un critère : jamais dans "criteria" (ni dans "skills", qui ne prend que des savoir-faire, outils et technologies). Elle va dans "vague" : "said" la recopie mot pour mot, "ask" est UNE question courte (20 mots au plus) qui la ramène à un fait (une situation passée ou une situation précise du poste), à poser au client : « autonome » → « Sur quelle décision la personne devra-t-elle trancher seule dès le premier mois ? » ; « bon relationnel » → « Avec qui la personne précédente a-t-elle eu du mal à travailler, et pourquoi ? ». Deux au plus, les plus importantes ; aucune si le message n’en dit pas. La question parle de « la personne », sans genre.
- Un souhait reste un souhait : si le message dit qu’un critère est souhaitable sans être exigé (« idéalement », « ce serait bien », « un plus », « pas bloquant »), recopie ces mots avec la valeur (« ce serait bien qu’elle ait déjà managé, mais bon, c’est pas bloquant » → careerProgression « déjà managé, mais bon, c’est pas bloquant » ; « idéalement qui connaît Snowflake » → skills « idéalement qui connaît Snowflake »).
- "start" et "budget" : remplis-les dès que le message les donne, même en passant (« démarrage début janvier, le 5 » → start « début janvier, le 5 » ; « TJM autour de 600 » → budget « TJM autour de 600 »).
- Une objection, un désaccord, une plainte ou une question (« pourquoi 4 profils ? », « je veux un PO, pas un architecte ») n’est JAMAIS « ${UNKNOWN_ANSWER} » : c’est "${NO_ANSWER}" (et "asks" si c’est une question), sauf si le message répond aussi à la question.
- "asks" ne reprend jamais la question de l’assistant : seulement une question que le message pose. Sinon null.
- « Je ne sais pas », « aucune idée », « à voir avec le client » → "${UNKNOWN_ANSWER}" pour "answer" (si une question à réponses est posée) et le champ demandé dans "unknown" (si c’est un critère).`;
}

/** The words of the message that say `value`, as typed (REC-212); undefined when the model reworded them. */
export function verbatimIn(value: string, text: string): string | undefined {
  const v = value.trim().replace(/^[«"“]\s*|\s*[»"”]$/g, "").replace(/[.;,]+$/, "").trim();
  if (!v) return undefined;
  const fold = (s: string) => s.toLocaleLowerCase("fr").replace(/[’']/g, "'").replace(/\s+/g, " ");
  const typed = text.replace(/\s+/g, " ");
  const at = fold(typed).indexOf(fold(v));
  if (at >= 0) return typed.slice(at, at + v.replace(/\s+/g, " ").length).trim();
  // Accents dropped or added (« telecravail » / « télétravail ») : the same letters once folded.
  const bare = (s: string) => norm(s);
  return bare(text).includes(bare(v)) && v.length >= 2 ? v : undefined;
}

const KEYS = new Set<string>(FIELDS.map((f) => f.key));

/** The model's reading, checked against the message and the question; undefined when unusable. */
/** The message says it does not know (« je demande au client », « à voir avec lui »). */
function saysUnknown(text: string): boolean {
  return isUnknown(text) || /\b(je demande|a voir avec|je reviens vers (vous|toi))\b/.test(norm(text));
}

/** A value that can be the field it was read for (« les bons conducteurs de travaux » is no seniority). */
function fits(key: FieldKey, value: string): boolean {
  const v = norm(value);
  switch (key) {
    case "seniority":
      return /\d|\b(un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt)\b|\bans?\b|junior|senior|confirm|expert|experimente|debutant|niveau/.test(v);
    case "languages":
      return /anglais|allemand|espagnol|italien|neerlandais|francais|portugais|chinois|arabe|langue|bilingue|courant|natif|seulement|uniquement/.test(v);
    case "degree":
      return /bac|master|licence|diplome|ecole|inge|dut|bts|doctorat|phd|mba|dscg|dcg|\bdec\b|niveau|exigence|universit|formation/.test(v);
    case "contract":
      return /cdi|cdd|freelance|portage|mission|interim|alternance|stage|independant|contrat|salari|\bmois\b|\bans?\b/.test(v);
    default:
      return true;
  }
}

export function parseReading(raw: unknown, r: ReadRequest): MessageReading | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const out: MessageReading = {};
  const vague = (Array.isArray(o.vague) ? o.vague : [])
    .map((v) => {
      if (!v || typeof v !== "object") return undefined;
      const { said, ask } = v as Record<string, unknown>;
      if (typeof said !== "string" || typeof ask !== "string") return undefined;
      const words = verbatimIn(said, r.text);
      const q = ask.replace(/\s+/g, " ").trim();
      if (!words || words.length > 60 || q.length < 15 || q.length > 170 || (q.match(/\?/g) ?? []).length > 1 || !q.endsWith("?") || offRules(q)) return undefined;
      return { said: words, ask: q };
    })
    .filter((v): v is { said: string; ask: string } => !!v)
    .slice(0, 2);
  if (vague.length) out.vague = vague;
  const offered = [...r.pending.choices, ...(r.pending.others ?? []).map((o) => o.label)];
  if (typeof o.answer === "string") {
    const a = o.answer.trim();
    const exact = offered.find((c) => norm(c) === norm(a));
    if (exact) out.answer = exact;
    else if (norm(a) === norm(UNKNOWN_ANSWER)) out.answer = UNKNOWN_ANSWER;
    else if (norm(a) === FREE_ANSWER) out.answer = FREE_ANSWER;
    else if (norm(a) === NO_ANSWER) out.answer = NO_ANSWER;
  }
  if (o.criteria && typeof o.criteria === "object") {
    const criteria: Partial<Record<FieldKey, string>> = {};
    for (const [k, v] of Object.entries(o.criteria as Record<string, unknown>)) {
      if (!KEYS.has(k) || typeof v !== "string") continue;
      const said = verbatimIn(v, r.text);
      if (said && said.length <= 160 && fits(k as FieldKey, said)) criteria[k as FieldKey] = said;
    }
    if (Object.keys(criteria).length) out.criteria = criteria;
  }
  const keys = (v: unknown) => (Array.isArray(v) ? (v.filter((k) => typeof k === "string" && KEYS.has(k)) as FieldKey[]) : []);
  // « ok », « hmm » alone leave nothing open and say nothing unknown.
  const filler = isFiller(r.text);
  const any = filler ? [] : keys(o.any).filter((k) => !out.criteria?.[k]);
  // Unknown only when the message says so (« je demande au client »), never read into a hesitation.
  const unknown = filler || !saysUnknown(r.text) ? [] : keys(o.unknown).filter((k) => !out.criteria?.[k]);
  // « hmm » answers nothing in its own words; « ok » may still take an answer proposed to it.
  if (filler && (out.answer === UNKNOWN_ANSWER || out.answer === FREE_ANSWER)) delete out.answer;
  // An objection or a question is never « je ne sais pas » unless the message says it.
  if (out.answer === UNKNOWN_ANSWER && !saysUnknown(r.text)) out.answer = NO_ANSWER;
  if (typeof o.domain === "string" && (r.pending.domains ?? []).some((d) => d.id === o.domain) && o.domain !== r.pending.domain) out.domain = o.domain;
  if (r.pending.kind === "first" && typeof o.posting === "boolean") out.posting = o.posting;
  for (const k of ["start", "budget"] as const) {
    const said = typeof o[k] === "string" ? verbatimIn(o[k] as string, r.text) : undefined;
    if (said && said.length <= 80) out[k] = said;
  }
  if (any.length) out.any = any;
  if (unknown.length) out.unknown = unknown;
  if (typeof o.confirms === "boolean" && r.pending.kind === "confirm") out.confirms = o.confirms;
  // A question the message asks itself (« ? », « pourquoi… »), never the assistant's own question read back.
  const asks = typeof o.asks === "string" ? o.asks.trim() : "";
  const questioning = r.text.includes("?") || /^(pourquoi|comment|c'est quoi|qu'est-ce|est-ce|quel|quelle|tu peux|vous pouvez|ca veut dire)\b/.test(norm(r.text.trim()));
  const echoed = !!r.pending.ask && !!asks && (norm(asks).includes(norm(r.pending.ask).slice(0, 30)) || norm(r.pending.ask).includes(norm(asks)));
  if (asks && asks.length <= 300 && questioning && !echoed) out.asks = asks;
  // The point raised at the end of the brief: a short question and a short name, never on « non » or « ok ».
  const point = o.point as { question?: unknown; label?: unknown } | null | undefined;
  if (r.pending.kind === "closing" && (r.pending.step === "more" || r.pending.step === "which") && point && typeof point === "object" && !filler) {
    const question = typeof point.question === "string" ? point.question.replace(/\s+/g, " ").trim() : "";
    const label = typeof point.label === "string" ? point.label.replace(/[«»".]/g, "").replace(/\s+/g, " ").trim() : "";
    if (question.length >= 8 && question.length <= 160 && label && label.length <= 28 && !/^(non|rien|c'est tout)\b/.test(norm(r.text)))
      out.point = { question: /\?$/.test(question) ? question : `${question.replace(/[.!]+$/, "")} ?`, label: label.charAt(0).toLocaleUpperCase("fr") + label.slice(1) };
  }
  return out;
}

// ---------- 2 · Saying ----------

const STAGE_HINT: Record<string, string> = {
  challenge: "Tu proposes les profils cibles, rangés dans la fiche : dis en une phrase ce que la mission demande vraiment, que les profils sont dans la fiche (avec leur nombre), puis la question qui décide de leur ordre.",
  mission: "Tu demandes la mission avant de proposer des profils : c’est elle qui dira qui peut la tenir.",
  rerank: "Tu dis en une phrase ce que la réponse change dans l’ordre des profils, puis la dernière question.",
  final: "Le besoin est complet : tu le dis en une phrase, puis tu passes aux critères de recherche (ceux déjà dits, ceux que tu as déduits et fais confirmer).",
  probeStart: "Le besoin est posé et les profils sont rangés : dis-le en quelques mots, puis annonce qu’avant les critères de recherche tu veux comprendre la mission comme le client la vit, en quelques questions précises (la personne peut passer à tout moment), et pose la première.",
  probe: "Tu qualifies la mission elle-même, avant les critères : tu rebondis sur la réponse (un fait, un chiffre, ce qu’elle change pour la recherche), puis tu poses la question suivante du planificateur. Ne parle ni de contrat, ni de lieu, ni de salaire.",
  criteria: "Tu qualifies les critères de recherche, un à la fois.",
  reask: "La personne n’a pas répondu à ta question : réagis à ce qu’elle a dit, puis repose la question autrement, sans dire « je reprends ma question ».",
  confirm: "Tu fais confirmer le besoin repris.",
  refine: "Le besoin est complet : tu prends en compte ce qui change.",
  closing:
    "Tu termines le cadrage, brièvement. Tu poses les questions que la personne a ajoutées à ses cadrages, puis tu lui demandes s’il reste un point à aborder ; un point soulevé est ajouté à la fiche, et tu lui proposes de le garder comme question pour ses prochains cadrages, avec la formulation du planificateur entre guillemets, telle quelle. Ne dis pas que la personne a déjà accepté.",
};

/** The challenge card keeps the planner's words (they were written with care): only its first sentence is said. */
function opensOnly(r: SayRequest): boolean {
  // Said aloud, the whole challenge is told shortly instead (the sheet keeps the details).
  return r.stage === "challenge" && !r.voice;
}

/** Acknowledgements of the templates, left out when a sentence of the model opens the reply. */
const TEMPLATE_ACK = /^(?:(?:c[’']est not[ée](?: :[^.]*)?\.|parfait, c[’']est confirm[ée]\.|d[’']accord, je passe à la suite\.|bonjour !|bonsoir !)\s*)+/i;

const OPENINGS = `Exemples d’ouvertures justes (à ne pas recopier) : « Huit ans minimum : sur une migration de cette taille, ça se tient. » ; « Donc personne ne tranche côté client, c’est bien là que ça coince. » ; « Londres dans la boucle, l’anglais devient incontournable. » ; « Bonne question : … ».`;

/** The qualities said without an example, named for the reply (Mom Test). */
function vagueNote(r: SayRequest): string {
  return r.vague?.length
    ? `\nLa personne a employé ces qualités sans exemple : ${r.vague.map((v) => `« ${v} »`).join(", ")}. Ne les reprends pas, sous aucune forme (ni « autonomie », ni « aisance relationnelle ») : elles sont dans la fiche, à traduire en situation concrète avec le client.`
    : "";
}

export function sayPrompt(r: SayRequest): string {
  const common = `Tu es l’assistant de Speedway, l’outil de recrutement de Diametral, un cabinet de conseil. Tu fais le brief d’un besoin avec un·e recruteur·se, comme le ferait un·e chargé·e de recrutement senior : tu écoutes vraiment, tu rebondis sur ce qui vient d’être dit, tu challenges avec tact, une question à la fois. À l’écran, une fiche se remplit à côté de la conversation.`;
  const style = `- Français, vouvoiement, ton chaleureux et direct, sans flagornerie ni compliment.
- Ne commence ni par « Vous avez », ni par « Vous … donc », ni par « C’est noté », « Parfait », « Très bien », « Super », « Entendu », « Bien noté », « D’accord ».
- Tu ne sais du besoin que ce qui est écrit dans la conversation et dans les notes du planificateur. N’invente rien : ni utilisateurs, ni usages, ni équipe, ni outil, ni contexte, ni chiffre, ni fonctionnalité de Speedway, ni candidats ou « profils disponibles » (la recherche n’a pas commencé).
- Ne déduis jamais un genre : « la personne », jamais « il » ou « elle » pour la personne recherchée ; et pas d’accord au masculin ou au féminin pour la personne à qui tu parles (« vous êtes prêt », « ravi » : tourne autrement). Jamais d’école ni de classement d’écoles.
- Ne reprends aucune ouverture ni aucune phrase de tes réponses précédentes.
- Pas d’écriture inclusive (pas de « · ») dans tes phrases.
- Une qualité dite sans exemple (« autonome », « bon relationnel », « leader ») ou un souhait (« idéalement », « un plus ») n’est jamais une exigence : ne la reprends pas comme un fait acquis ni comme une compétence demandée (« idéalement Snowflake » n’est pas « une maîtrise de Snowflake »).`;
  if (opensOnly(r)) {
    return `${common}

Le planificateur a écrit la suite de ta réponse (elle sera affichée telle quelle après ta phrase) :
"""
${r.canon}
"""
${r.asks ? `\nLa personne t’a demandé : « ${r.asks} ». Ta phrase y répond franchement.` : ""}${vagueNote(r)}

Écris UNE seule phrase d’ouverture (25 mots au plus) qui réagit précisément à ce que la personne vient de dire, avec ses mots ou son idée, et qui amène naturellement la suite. Pas de question, pas de gras, ne répète pas ce que dit la suite.
${OPENINGS}

Règles :
${style}

Écris seulement la phrase.`;
  }
  const length = r.voice
    ? "Ta réponse sera dite à voix haute : trois phrases courtes au plus, rien entre parenthèses, pas de symbole, pas de « à droite » (dis « dans la fiche »)."
    : "Deux à quatre phrases courtes, en un ou deux paragraphes.";
  return `${common}

Un planificateur a déjà décidé le fond de ta réponse. Tu l’écris avec tes mots, comme dans une vraie conversation : ses phrases sont des notes, n’en recopie aucune telle quelle.

Le fond, à transmettre (notes du planificateur) :
"""
${r.canon}
"""
${r.question ? `\nLa question à poser, à la fin, en gras (**…**) : « ${stripMarks(r.question)} ». Tu peux la tourner autrement, mais garde ses mots-clés et son sens, et une seule question.${r.choices?.length ? ` Sous ta réponse s’affichent des réponses en un clic (${r.choices.map((c) => `« ${c} »`).join(", ")}) : ne les énumère pas.` : ""}` : "\nTu ne poses pas de question."}
${r.noted.length ? `\nCe qui vient d’être noté dans la fiche : ${r.noted.join(" ; ")}.` : ""}
${r.profiles?.length ? `\nLes profils cibles proposés dans la fiche, dans l’ordre : ${r.profiles.join(" ; ")}. On les a déduits de la mission, pas du seul titre demandé ; la personne garde la main : elle décoche dans la fiche ceux qui ne lui parlent pas.` : ""}
${r.asks ? `\nLa personne t’a demandé : « ${r.asks} ». Réponds-y d’abord, franchement, en une ou deux phrases${r.why ? ` (la raison de ta question, une hypothèse à vérifier et non un fait : ${r.why})` : ""}. Si tu ne sais pas, dis-le.` : ""}
${STAGE_HINT[r.stage] ? `\nÀ ce stade : ${STAGE_HINT[r.stage]}` : ""}${vagueNote(r)}

Règles :
- Ouvre en réagissant précisément à ce que la personne vient de dire (ses mots, son idée), en une phrase. ${OPENINGS}
- Garde tous les faits du planificateur : nombres, profils, valeurs notées (les valeurs en gras restent mot pour mot et en gras).
- Si le planificateur annonce une valeur déduite ou proposée, présente-la comme une proposition à confirmer.
- Si la personne dit quelque chose que le planificateur n’a pas noté (une contrainte, une humeur), montre que tu l’as entendu en quelques mots, sans dire que tu l’as noté dans la fiche.
- Esprit du Mom Test : un fait passé ou une situation précise vaut plus qu’une qualité ou un souhait. Si les notes disent qu’une qualité est « à traduire en situation concrète » (« autonome », « bon relationnel »), dis-le en quelques mots, sans faire la leçon ni la recopier comme une exigence : la question à poser au client est dans la fiche, tu ne la poses pas. Un souhait (« idéalement », « pas bloquant ») reste un plus, jamais une exigence.
- Une seule question dans toute ta réponse : celle du planificateur, à la fin.
- Ne récapitule jamais la fiche ni les critères déjà notés : réagis à ce qui vient d’être dit, la fiche est sous les yeux de la personne.
- Une valeur « déduite » vient des points communs des profils cibles ou de la mission, jamais d’une demande du client : si on te demande d’où elle sort, dis-le tel quel, sans inventer d’autre raison.
- « Vous pouvez valider » est une invitation : rien n’a encore été validé ni coché par la personne. Elle peut décocher dans la fiche un profil qui ne lui convient pas.
- Si la personne conteste les profils proposés (« je veux un PO, pas autre chose ») : dis franchement que son profil fait partie de la liste s’il y est, que les autres viennent de la mission elle-même, et qu’elle peut les décocher dans la fiche. N’invente pas de rôle aux autres profils.
- Ne contredis jamais une réserve de la personne (« 15 ans, ça fait cher » : tu ne lui conseilles pas de viser le haut).
- Seulement si la personne te reprend sur une erreur de ta part (mauvaise piste, valeur fausse), reconnais-le simplement (« Vous avez raison, … ») sans t’excuser longuement ; sinon, jamais « Vous avez raison ».
- Si la conversation a déjà donné la réponse à ta question (« Flutter » avant « natif ou multiplateforme ? »), ne la repose pas à l’aveugle : propose cette réponse et demande de la confirmer (« Flutter, donc du multiplateforme, c’est bien ça ? »).
- Une valeur notée peut être dite en clair (« 1j tt max » → « un jour de télétravail au plus ») tant que le sens ne change pas.
- ${length}
- Pas de liste, pas de titre, pas de « Bonjour ». Gras seulement pour les valeurs notées et la question.
${style}

Écris seulement la réponse.`;
}

const DIGITS = /\d[\d\s ]*\d|\d/g;
const NUMBER_WORDS = ["zero", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const ORDINALS = ["", "premier|premiere|1er|1re", "deuxieme|second|seconde|2e", "troisieme|3e", "quatrieme|4e", "cinquieme|5e"];

/** A number of the planner said in the reply, in digits or in words (« 2ᵉ » / « deuxième », « 4 » / « quatre »). */
function numberSaid(n: string, reply: string, digits: Set<string>): boolean {
  if (digits.has(n)) return true;
  const k = Number(n);
  const words = [NUMBER_WORDS[k], ORDINALS[k]].filter(Boolean).join("|");
  return !!words && new RegExp(`\\b(${words})s?\\b`).test(norm(reply));
}

/** What no reply of the assistant says: a gender for the person sought, a template opening. */
function offRules(text: string): boolean {
  // The person sought has no gender (« elle » may be the mission or the team: only « il » is refused).
  if (/\bil (devra|doit|aura|sera|saura|pourra|faudra qu)\b/i.test(text) || /\b(le·la|la·le|il ou elle|elle ou il)\b/i.test(text)) return true;
  return /^(c[’']est not[ée]|parfait|tr[eè]s bien|super|entendu|bien not[ée]|d[’']accord)\b/i.test(stripMarks(text).trim());
}

const STOP = new Set(["avec", "pour", "dans", "sans", "elle", "vous", "votre", "vos", "est", "sont", "deja", "aussi", "plus", "tres", "bien", "cette", "faut", "faire", "quel", "quelle", "quels", "quelles", "comment", "personne", "poste", "client", "c'est", "est-ce", "plutot", "encore", "alors", "dernier", "point", "question", "devra", "t-elle", "t-il"]);

/** The content words of a question, cut to their stem (« priorités » → « prior »). */
function stems(s: string): string[] {
  return norm(stripMarks(s))
    .split(/[^a-z0-9'-]+/)
    .filter((w) => w.length >= 4 && !STOP.has(w))
    .map((w) => w.slice(0, 5));
}

/** The reworded question asks what the planner asks: most of its content words are there. */
function sameQuestion(reply: string, planned: string): boolean {
  const wanted = [...new Set(stems(planned))];
  if (wanted.length === 0) return true;
  const got = new Set(stems(reply));
  return wanted.filter((w) => got.has(w)).length / wanted.length >= 0.4;
}

/** The reworded reply, or undefined when it lost a fact or the question, or went off. */
export function checkSaid(reply: string, r: SayRequest): string | undefined {
  return sayVerdict(reply, r).text;
}

/** The reworded reply, or why it is set aside. */
export function sayVerdict(reply: string, r: SayRequest): { text?: string; reason?: string } {
  const no = (reason: string) => ({ reason });
  let text = reply
    .trim()
    .replace(/^["«“]\s*|\s*["»”]$/g, "")
    .replace(/^(bonjour|bonsoir)\s*[!,.]\s*/i, "")
    // A stock opening (« D’accord, avec un architecte… ») is dropped: the rest of the sentence stands.
    .replace(/^(?:(?:c[’']est not[ée]|parfait|tr[eè]s bien|super|entendu|bien not[ée]|d[’']accord|ok|merci)\s*[,!.:]\s*)+(\S)/i, (_m, c: string) => c.toLocaleUpperCase("fr"))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return no("vide");
  if (offRules(text)) return no("formule ou genre");
  // A quality said without an example, repeated as a requirement (« autonomie », « aisance relationnelle »).
  const flat = norm(stripMarks(text));
  const repeated = (r.vague ?? []).find((v) => stems(v).length > 0 && stems(v).every((s) => new RegExp(`\\b${s}`).test(flat)) && !norm(r.canon).includes(norm(v)));
  if (repeated) return no(`qualité floue reprise : ${repeated}`);
  const plain = stripMarks(text);
  // « Parcours indifférent, c’est noté. »: the tail goes, the sentence stays.
  text = text.replace(/\s*,\s*(?:c[’']est|bien) not[ée](?=\s*[.!])/gi, "").replace(/(^|[.!?]\s+)(?:c[’']est|bien) not[ée]\s*[.!](?=\s|$)/gi, "$1").trim();
  if (/(c[’']est|bien) not[ée]/i.test(stripMarks(text))) return no("« c’est noté » au milieu");
  // Nothing was written in the sheet this time: the reply does not say it was.
  // (Unless the planner says so itself: « C’est ajouté » to your questions, not to the sheet.)
  const notedWords = /\b(sont|est|j'ai|je l'ai|bien) (bien )?(not[ée]e?s?|ajout[ée]e?s?)\b/i;
  if (!r.noted.length && notedWords.test(norm(stripMarks(text))) && !notedWords.test(norm(stripMarks(r.canon)))) return no("dit noté sans l’être");
  // « Vous avez raison » answers a correction only (« non », « attendez », « je n’ai jamais dit »).
  if (!/\b(non|pas|jamais|erreur|tromp|attend|stop|faux|mal compris)/i.test(norm(r.text)))
    text = text.replace(/(^|[.!?]\s+)vous avez raison\s*[,:;.!]\s*(\p{L})/giu, (_m, before: string, c: string) => before + c.toLocaleUpperCase("fr"));
  // One line break is a paragraph, as in the planner's replies.
  text = text.replace(/([^\n])\n(?=[^\n])/g, "$1\n\n");
  // A sentence starts with a capital, also when the model glued a note of the planner (« direct. avec une équipe »).
  text = text.replace(/([.!?]\s+(?:\*\*)?)(\p{Ll})/gu, (_m, before: string, c: string) => before + c.toLocaleUpperCase("fr"));
  if (/vous avez (bien )?(valid|coch)/i.test(plain)) return no("validation inventée");
  // A title of the sheet keeps its form (« Chef·fe de projet »); the sentences have none.
  if (plain.includes("·") && !r.canon.includes("·") && !(r.profiles ?? []).some((t) => t.includes("·"))) return no("écriture inclusive");
  if (opensOnly(r)) {
    // One sentence, then the planner's card.
    const sentence = text.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
    if (sentence.length > 240) return no("ouverture trop longue");
    if (sentence.includes("?")) return no("question dans l’ouverture");
    if (/[.!…]\s+\S/.test(sentence.replace(/[.!…]+$/, ""))) return no("plus d’une phrase");
    const body = r.canon.replace(TEMPLATE_ACK, "");
    return { text: `${/[.!…]$/.test(sentence) ? sentence : `${sentence}.`} ${r.voice ? body.replace(/à droite/g, "dans la fiche") : body}` };
  }
  if (text.length > Math.max(900, r.canon.length * 2.2)) return no("trop long");
  // Markdown other than bold (lists, titles) is not shown well.
  if (/^\s*([-*•]|\d+\.|#)\s/m.test(text)) return no("liste ou titre");
  const numbers = (s: string) => new Set((stripMarks(s).match(DIGITS) ?? []).map((n) => n.replace(/\s/g, "")));
  const said = numbers(text);
  for (const n of numbers(r.canon)) if (!numberSaid(n, stripMarks(text), said)) return no(`nombre perdu : ${n}`);
  // « **Quatre profils** » said in words: the same count, never another one.
  for (const m of norm(stripMarks(r.canon)).matchAll(/\b(deux|trois|quatre|cinq|six) (profils|criteres|elements)\b/g)) {
    const k = NUMBER_WORDS.indexOf(m[1]);
    if (!new RegExp(`\\b(${m[1]}|${k}) ${m[2]}`).test(norm(stripMarks(text)))) return no(`nombre perdu : ${m[1]} ${m[2]}`);
  }
  if (r.question) {
    if (!text.includes("?")) return no("question perdue");
    // A question quoted by the planner (« Le permis B est-il nécessaire ? ») is no question of the reply.
    const quoted = (r.canon.match(/«[^»]*\?[^»]*»/g) ?? []).length;
    if ((plain.match(/\?/g) ?? []).length > 1 + quoted + (r.asks ? 1 : 0)) return no("plusieurs questions");
    for (const q of r.canon.match(/«\s*([^»]*\?)\s*»/g) ?? []) if (!norm(plain).includes(norm(q.replace(/[«»]/g, "").trim()))) return no("formulation à garder perdue");
    // The question of the planner, not another one (an earlier question asked again).
    const mark = text.lastIndexOf("?");
    const lastQuestion = text.slice(Math.max(0, text.lastIndexOf("\n", mark), text.lastIndexOf(". ", mark)), mark + 1);
    // The planner's question, or the answer already given put to confirmation (« Flutter, donc du multiplateforme ? »).
    if (!sameQuestion(lastQuestion, r.question) && !(r.choices ?? []).some((c) => stems(c).length > 0 && sameQuestion(lastQuestion, c)))
      return no(`autre question : ${stripMarks(lastQuestion).trim()}`);
    // The question stands out: in bold, as in the planner's replies.
    if (!/\*\*[^*]+\?\s*\*\*/.test(text)) {
      text = text.replace(/\*\*/g, "");
      const last = text.lastIndexOf("?");
      const cuts = [text.lastIndexOf(". ", last) + 2, text.lastIndexOf("! ", last) + 2, text.lastIndexOf("\n", last) + 1, text.lastIndexOf(" : ", last) + 3];
      const from = Math.max(0, ...cuts.filter((c) => c > 2));
      text = `${text.slice(0, from)}**${text.slice(from, last + 1).trim()}**${text.slice(last + 1)}`;
    }
  } else if (/\?\s*\**\s*$/.test(text) && !r.asks) {
    // Nothing to ask: a question at the end would wait for an answer the planner does not expect.
    return no("question en trop");
  }
  // Bold is for the values noted and the question: a word the model stressed on its own is said plainly.
  const known = norm(stripMarks([r.canon, ...r.noted, r.question ?? ""].join(" ")));
  text = text.replace(/\*\*([^*]+)\*\*/g, (all, inner: string) => (inner.includes("?") || known.includes(norm(inner.trim())) ? all : inner));
  return { text };
}
