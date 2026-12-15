import { GUIDE_TOPICS, clock, type LiveLine, type LiveMeeting, type LiveNote, type LiveNotes, type MeetingPerson, type TopicId } from "../data/meeting";
import type { Need, NeedLine } from "../data/need";

// Speedway 01d, a real meeting recorded live (test): what Speedway retains from the transcript as it
// grows. Every minute or so the new sentences are sent to a language model (server/reunion.ts) with
// what is already noted; it answers the rows of the fiche, the topics of the guide covered, the points
// to clarify. Everything is checked here: a row must be said in the transcript (its words are there),
// a topic must be one of the guide. At the end, the notes become the need of the campaign (01e), and
// the brief that opens the scoping with the assistant (01, « comme prévu »). Pure: no fetch, no React.

/** The rows of the fiche a meeting can write, in the order of the fiche. */
export const NOTE_FIELDS: { key: string; label: string; section: NeedLine["section"]; hint: string }[] = [
  { key: "objet", label: "Objet", section: "mission", hint: "ce que la mission doit livrer" },
  { key: "contexte", label: "Contexte", section: "mission", hint: "pourquoi ce recrutement (création, remplacement, projet)" },
  { key: "equipe", label: "Équipe en place", section: "mission", hint: "qui travaille déjà sur le sujet" },
  { key: "manque", label: "Ce qui manque", section: "mission", hint: "ce que l’équipe n’a pas aujourd’hui" },
  { key: "faits", label: "Ce qui s’est passé", section: "mission", hint: "un fait passé qui éclaire le besoin : la personne précédente, ce qui a échoué ou marché, ce que le manque a coûté" },
  { key: "nonNegociable", label: "Non négociable", section: "mission", hint: "ce qui est indispensable dans le parcours" },
  { key: "experience", label: "Expérience", section: "mission", hint: "années d’expérience, séniorité" },
  { key: "competences", label: "Compétences", section: "mission", hint: "outils, technologies, savoir-faire" },
  { key: "langues", label: "Langues", section: "mission", hint: "langues et niveau" },
  { key: "reussite", label: "Réussite à 6 mois", section: "mission", hint: "ce qui fera dire que c’était le bon choix" },
  { key: "envie", label: "Ce qui donnera envie", section: "mission", hint: "ce qui attirera un très bon profil" },
  { key: "processus", label: "Processus de sélection", section: "mission", hint: "les étapes et qui décide côté client" },
  { key: "contrat", label: "Contrat", section: "conditions", hint: "CDI, freelance, mission de N mois" },
  { key: "demarrage", label: "Démarrage", section: "conditions", hint: "date ou délai de démarrage" },
  { key: "duree", label: "Durée", section: "conditions", hint: "durée de la mission" },
  { key: "lieu", label: "Lieu", section: "conditions", hint: "ville, site" },
  { key: "rythme", label: "Rythme sur site", section: "conditions", hint: "jours sur site, télétravail" },
  { key: "budget", label: "Budget", section: "conditions", hint: "salaire ou taux journalier" },
];

const FIELD = new Map(NOTE_FIELDS.map((f) => [f.key, f]));
const TOPICS = new Set<string>(GUIDE_TOPICS.map((t) => t.id));

export function emptyNotes(): LiveNotes {
  return { facts: [], covers: [], clarify: [], upTo: 0 };
}

/** « Hélène Vasseur (DSI adjointe, côté client) », « Vous (recruteur) », « Participant non identifié ». */
export function whoLabel(who: string, people: MeetingPerson[]): string {
  if (who === "me") return "le recruteur";
  const p = people.find((x) => x.id === who);
  if (!p) return "un participant";
  return [p.name, [p.role, p.external ? "côté client" : undefined].filter(Boolean).join(", ")].filter(Boolean).join(" ") || p.name;
}

// ---------- The request ----------

export interface NotesRequest {
  title: string;
  client?: string;
  participants: MeetingPerson[];
  /** What is noted so far. */
  notes: LiveNotes;
  /** The last sentences already read, for the thread. */
  before: LiveLine[];
  /** The new sentences to read. */
  lines: LiveLine[];
}

function lineText(l: LiveLine, people: MeetingPerson[]): string {
  return `[${clock(l.at)} · ${Math.round(l.at)} s] ${whoLabel(l.who, people)} : ${l.text}`;
}

export function notesPrompt(r: NotesRequest): string {
  return `Tu es Speedway, l’assistant d’un cabinet de recrutement. Tu écoutes une réunion de cadrage entre un recruteur et son client${r.client ? ` (${r.client})` : ""}, transcrite au fil de l’eau, et tu remplis la fiche du besoin : le poste à pourvoir et la personne recherchée.

Rubriques de la fiche (clé : contenu) :
${NOTE_FIELDS.map((f) => `- ${f.key} : ${f.hint}`).join("\n")}

Sujets du guide de cadrage (id : sujet) :
${GUIDE_TOPICS.map((t) => `- ${t.id} : ${t.label}`).join("\n")}

Déjà noté : ${r.notes.facts.length ? r.notes.facts.map((f) => `${f.key} = « ${f.value} »`).join(" ; ") : "rien"}.
Sujets déjà couverts : ${r.notes.covers.length ? r.notes.covers.join(", ") : "aucun"}.

Règles :
- Lis seulement les NOUVELLES phrases. Ne renvoie une rubrique que si elles l’apportent ou la changent.
- Toute rubrique abordée est notée, même dite avec doute, au conditionnel ou comme un souhait : "value" garde alors les mots du doute ou du souhait. "covers" ne remplace jamais une rubrique.
- "value" reprend les mots dits, au plus près (une transcription a des hésitations : enlève-les, garde le sens et les chiffres), en 25 mots au plus. N’invente rien, ne déduis rien qui n’est pas dit.
- "at" = la seconde (le nombre « … s ») de la phrase d’où vient l’information.
- "headline" : le besoin en une phrase (« Un PO data pour piloter la migration vers Snowflake »), seulement s’il change.
- "covers" : les sujets du guide que les nouvelles phrases ont vraiment abordés.
- Esprit du Mom Test : les faits passés et les engagements valent plus que les qualités et les souhaits.
  - Un fait passé qui éclaire le besoin (la personne précédente est partie, un projet a échoué, ce que le manque a coûté) va dans "faits", avec ses détails.
  - Une qualité dite sans exemple (« autonome », « un vrai leadership », « bon relationnel ») n’est pas une exigence : ne la mets ni dans "nonNegociable" ni dans "competences" ; mets-la dans "clarify", avec la question qui la ramène à une situation concrète (« Sur quelle décision la personne devra-t-elle trancher seule le premier mois ? »).
  - Un souhait reste un souhait : « idéalement », « ce serait bien », « un plus » se recopient avec la valeur, et ne vont jamais dans "nonNegociable".
  - Un budget, un démarrage ou une décision dits avec incertitude (« on devrait pouvoir monter autour de 700, je pense que la direction suivra », « l’idéal ce serait janvier, on verra ») se notent QUAND MÊME dans leur rubrique, avec leurs mots d’incertitude (budget « Autour de 700 € par jour, si la direction suit »), ET vont dans "clarify" : qui valide, et quand. Un fait dit n’est jamais laissé de côté parce qu’il est aussi dans "clarify".
- "clarify" : une contradiction entre deux personnes ou deux moments, une question restée sans réponse, une qualité sans exemple ou un engagement incertain, avec la question à poser : UNE question courte (20 mots au plus), qui demande un fait ou une situation précise, pas un avis. Elle parle de « la personne », sans genre.
- La transcription peut contenir des erreurs de reconnaissance vocale : si une phrase est incompréhensible, ne la note pas. Une phrase claire où le client hésite ou doute (« je pense », « on verra ») se note, avec ses mots.
- Jamais de genre déduit pour la personne recherchée (« la personne »), jamais d’école.

Réponds uniquement en JSON :
{"headline": string | null, "facts": [{"key": une clé de la liste des rubriques, exactement, "value": string, "at": number}], "covers": [string], "clarify": [{"text": string, "ask": string, "at": [number]}]}`;
}

export function notesUser(r: NotesRequest): string {
  const before = r.before.length ? `Phrases précédentes (déjà lues) :\n${r.before.map((l) => lineText(l, r.participants)).join("\n")}\n\n` : "";
  return `${before}NOUVELLES phrases :\n${r.lines.map((l) => lineText(l, r.participants)).join("\n")}`;
}

// ---------- Checking the answer ----------

const norm = (s: string) =>
  s
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'");

/** The content words of a text (4 letters and more), or its numbers. */
function words(s: string): string[] {
  return norm(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 || /\d/.test(w));
}

/** Most words of the value were said in the new sentences (or around them): nothing made up. */
export function saidIn(value: string, lines: LiveLine[]): boolean {
  const heard = new Set(words(lines.map((l) => l.text).join(" ")).map((w) => w.slice(0, 5)));
  const wanted = words(value);
  if (wanted.length === 0) return false;
  const found = wanted.filter((w) => heard.has(w.slice(0, 5))).length;
  return found / wanted.length >= 0.6;
}

export interface NotesPatch {
  headline?: string;
  facts: LiveNote[];
  covers: TopicId[];
  clarify: LiveNotes["clarify"];
}

/** The model's answer, kept only where the transcript says it. */
export function parseNotes(raw: unknown, r: NotesRequest): NotesPatch {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const heard = [...r.before, ...r.lines];
  const first = r.lines[0]?.at ?? 0;
  const last = r.lines.at(-1)?.at ?? 0;
  const second = (v: unknown) => (typeof v === "number" && v >= first - 1 && v <= last + 1 ? v : first);
  const facts: LiveNote[] = [];
  for (const f of Array.isArray(o.facts) ? o.facts : []) {
    if (!f || typeof f !== "object") continue;
    const { key, value, at } = f as Record<string, unknown>;
    const field = typeof key === "string" ? FIELD.get(key) : undefined;
    if (!field || typeof value !== "string") continue;
    const v = value.replace(/\s+/g, " ").replace(/^[«"“]\s*|\s*[»"”]$/g, "").trim();
    if (!v || v.length > 200 || !saidIn(v, heard)) continue;
    facts.push({ key: field.key, label: field.label, value: v.charAt(0).toLocaleUpperCase("fr") + v.slice(1), at: second(at) });
  }
  const covers = (Array.isArray(o.covers) ? o.covers : []).filter((t): t is TopicId => typeof t === "string" && TOPICS.has(t));
  const clarify: LiveNotes["clarify"] = [];
  for (const c of Array.isArray(o.clarify) ? o.clarify : []) {
    if (!c || typeof c !== "object") continue;
    const { text, ask, at } = c as Record<string, unknown>;
    if (typeof text !== "string" || text.length < 10 || text.length > 300) continue;
    const ats = (Array.isArray(at) ? at : []).filter((x): x is number => typeof x === "number" && x >= 0 && x <= last + 1).slice(0, 3);
    clarify.push({ text: text.trim(), ...(typeof ask === "string" && ask.trim() ? { ask: ask.trim().slice(0, 200) } : {}), at: ats.length ? ats : [first] });
  }
  const headline = typeof o.headline === "string" && o.headline.trim().length >= 10 && o.headline.length <= 200 ? o.headline.trim() : undefined;
  return { ...(headline ? { headline } : {}), facts, covers, clarify };
}

/** The notes with a patch: a row said again is completed (its first second kept), new rows follow. */
export function mergeNotes(notes: LiveNotes, patch: NotesPatch, upTo: number): LiveNotes {
  const facts = [...notes.facts];
  for (const f of patch.facts) {
    const at = facts.findIndex((x) => x.key === f.key);
    if (at >= 0) facts[at] = { ...f, at: facts[at].at };
    else facts.push(f);
  }
  const order = (k: string) => NOTE_FIELDS.findIndex((f) => f.key === k);
  return {
    headline: patch.headline ?? notes.headline,
    facts: facts.sort((a, b) => order(a.key) - order(b.key)),
    covers: [...new Set([...notes.covers, ...patch.covers])],
    clarify: [...notes.clarify, ...patch.clarify.filter((c) => !notes.clarify.some((x) => norm(x.text) === norm(c.text)))].slice(0, 8),
    upTo: Math.max(notes.upTo, upTo),
  };
}

// ---------- The end: the need, and the brief for the assistant ----------

/** What the live meeting gives the need of its campaign (01e « Voici ce que j’ai retenu »). */
export function needOfLive(live: LiveMeeting): Partial<Need> {
  const { notes } = live;
  const lines: NeedLine[] = notes.facts
    .filter((f) => f.key !== "reussite")
    .map((f) => ({ key: f.key, label: f.label, value: f.value, provenance: "said", section: FIELD.get(f.key)?.section ?? "mission", at: f.at }));
  const success = notes.facts.find((f) => f.key === "reussite");
  const missing = GUIDE_TOPICS.filter((t) => !notes.covers.includes(t.id) && !notes.facts.some((f) => f.key === t.id));
  const toClarify = [
    ...notes.clarify.map((c) => ({ text: c.ask ? `${c.text} À demander : « ${c.ask} »` : c.text, at: c.at })),
    ...missing.slice(0, 3).map((t) => ({ text: `Pas abordé pendant la réunion : ${t.label.charAt(0).toLocaleLowerCase("fr")}${t.label.slice(1)}.` })),
  ];
  return {
    lines,
    ...(notes.headline ? { headline: notes.headline, summary: notes.headline } : {}),
    ...(success ? { success: { quote: success.value, at: success.at } } : {}),
    toClarify,
  };
}

/**
 * The first message of the scoping with the assistant (01): what the meeting said, row by row, in the
 * words retained. The planner reads it as a recruiter's description of the need.
 */
export function briefOf(live: LiveMeeting): string {
  const { notes } = live;
  const head = `Compte rendu de la réunion de cadrage${live.client ? ` avec ${live.client}` : ""}.`;
  const need = notes.headline ? ` ${notes.headline.replace(/[.!]*$/, ".")}` : "";
  const rows = notes.facts.map((f) => `${f.label} : ${f.value.replace(/[.!]*$/, "")}.`).join(" ");
  if (!rows && !need) {
    // Nothing retained: the transcript itself, the recruiter's words last.
    const said = live.transcript.map((l) => l.text).join(" ");
    return `${head} ${said}`.slice(0, 3500);
  }
  return `${head}${need} ${rows}`.trim().slice(0, 3500);
}
