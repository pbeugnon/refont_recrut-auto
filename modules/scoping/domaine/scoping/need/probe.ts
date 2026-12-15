// The qualification of the mission (Speedway 01), between the profiles and the search criteria: a few
// questions on the mission itself, as a senior recruiter asks them before talking contract or place
// (The Mom Test, Rob Fitzpatrick: facts and figures, never opinions). The questions are those of THIS
// mission: a model writes them from what the recruiter said and adjusts them after every answer
// (api/scoping.ts, mode « probe »); this file checks them, and asks its own when no model answers,
// built from the tasks the recruiter listed. Every answer goes to the sheet; « Je ne sais pas » goes
// as a question for the client. Pure: the server, the browser and the tests share it.

import type { Need, Probe, ProbeQuestion } from "../../data/need";
import { FREE_ANSWER, NO_ANSWER, UNKNOWN_ANSWER, type MessageReading, type PendingQuestion } from "./converse";
import { line } from "./domains/shared";
import { cap, clean, isQuestion, isUnknown, joinFr, lowerFirst, norm, slug, stripMarks } from "./text";
import type { LineDraft, Plan } from "./types";

/** Questions on the mission, at most (the recruiter may skip them at any time). */
export const PROBE_MAX = 6;
export const SKIP_LABEL = "Passer aux critères";
const SKIP = /\b(passer|passons|on passe|allons|aller) (aux|a la|directement aux) (criteres|suite|conditions)\b|^(la )?suite$|^passons$|^on avance$/;

// ---------- The tasks the recruiter listed ----------

export interface MissionTask {
  /** « Standardisation », or the task itself when it has no name. */
  name: string;
  /** « Rédiger des standards de dev et d’utilisation ». */
  what: string;
}

/** « Référencement : recensement de tous les agents » or « - Rédiger les standards », one per line. */
export function tasksOfMessage(text: string): MissionTask[] {
  const out: MissionTask[] = [];
  for (const raw of text.split(/\n+/)) {
    const l = raw.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "").trim();
    const named = l.match(/^([\p{L}’' -]{3,40}?)\s*:\s*(.{8,})$/u);
    if (named) out.push({ name: cap(named[1].trim()), what: clean(named[2]) });
    else if (raw.trim() !== l && l.length >= 8) out.push({ name: cap(l.split(/\s+/).slice(0, 4).join(" ")), what: clean(l) });
  }
  return out.slice(0, 5);
}

// ---------- The questions of the planner, when no model writes them ----------

function q(key: string, label: string, ask: string, choices: string[] = []): ProbeQuestion {
  return { key, label, ask, choices };
}

/** One question for a task, from what kind of work it is. */
function taskQuestion(t: MissionTask): ProbeQuestion {
  const n = norm(`${t.name} ${t.what}`);
  const what = t.what.replace(/[.!]+$/, "");
  const key = slug(t.name).slice(0, 24);
  if (/recens|inventaire|referenc|cartograph|audit|etat des lieux|diagnostic/.test(n))
    return q(`existant-${key}`, `${t.name} · existant`, `Sur « ${what} », qu’existe-t-il déjà aujourd’hui, et à quelle échelle ?`, ["Rien n’existe encore", "Un premier état existe"]);
  if (/standard|norme|regle|gouvernance|bonnes pratiques|charte|doctrine|process|methode/.test(n))
    return q(`validation-${key}`, `${t.name} · qui valide`, `Sur « ${what} », qui validera ce travail, et la personne devra-t-elle aussi le faire appliquer ?`, ["Elle rédige, un comité valide", "Elle doit aussi le faire adopter"]);
  if (/manag|encadr|equipe|diriger|lead\b|animer/.test(n))
    return q(`equipe-${key}`, `${t.name} · équipe`, "Combien de personnes compte l’équipe à piloter, et sont-elles internes ou prestataires ?", ["Moins de 5, internes", "Plus de 5, en partie prestataires"]);
  if (/develop|outil|plateforme|livr|construi|mettre a dispo|mise a dispo|deploi|produit/.test(n))
    return q(`livre-${key}`, `${t.name} · déjà livré`, `Sur « ${what} », qu’est-ce qui est déjà livré aujourd’hui, et sur quelle technologie ?`, ["Une première version tourne", "Tout est à construire"]);
  return q(`etat-${key}`, `${t.name} · état`, `Sur « ${what} », qu’est-ce qui est déjà fait, et qu’est-ce qui reste à faire ?`, ["Tout est à faire", "C’est déjà lancé"]);
}

/** The planner's own questions on this mission: why now, each task listed, the time, the manager, success. */
export function localProbes(need: Need, said: string[]): ProbeQuestion[] {
  const tasks = said.flatMap(tasksOfMessage).slice(0, 4);
  const has = (re: RegExp) => need.lines.some((l) => re.test(norm(`${l.key} ${l.label}`)));
  const out: ProbeQuestion[] = [];
  if (!has(/declench|contexte|pourquoi/)) out.push(q("declencheur", "Déclencheur", "Qu’est-ce qui a déclenché ce besoin maintenant, plutôt qu’il y a six mois ?", ["Un projet qui démarre", "Un départ à remplacer"]));
  out.push(...tasks.slice(0, 3).map(taskQuestion));
  if (tasks.length >= 2) {
    const names = tasks.slice(0, 3).map((t) => lowerFirst(t.name));
    out.push(q("repartition", "Répartition du temps", `Comment le temps de la personne se répartira-t-il entre ${joinFr(names)} ?`, [`Surtout ${names[0]}`, "À parts égales"]));
  } else if (!has(/equipe/)) {
    out.push(q("equipe", "Équipe autour", "Avec qui la personne travaillera-t-elle chaque jour, et combien sont-ils ?"));
  }
  out.push(q("reussite", "Réussite à six mois", "Dans six mois, à quoi le client verra-t-il que la mission est réussie ?"));
  if (!has(/rattach|manager|n\+1/)) out.push(q("rattachement", "Rattachement", "À qui la personne rendra-t-elle compte au quotidien ?", ["À la DSI", "À une direction métier"]));
  return out.slice(0, PROBE_MAX);
}

// ---------- The questions a model writes (checked here) ----------

/** What the mission questions never ask: the criteria and the conditions come after. */
const OFF_TOPIC = /\b(contrat|cdi|cdd|freelance|portage|t[ée]l[ée]travail|remote|hybride|salaire|tjm|r[ée]mun[ée]ration|budget|tarif|localis|bas[ée]e?|sur site|langues?|anglais|dipl[ôo]me|[ée]cole|s[ée]niorit[ée]|ann[ée]es d['’]exp[ée]rience|date de d[ée]marrage|quand (?:doit|peut)[- ].*commencer)\b/iu;
/** Opinions and hypotheses: the Mom Test asks for facts. */
const OPINION = /\b(pensez[- ]vous|seriez[- ]vous|trouvez[- ]vous|aimeriez|souhaiteriez|id[ée]alement|selon vous)\b/iu;
const GENDER = /\b(il|elle) (devra|doit|aura|sera|saura|pourra)\b|\b(le·la|il ou elle|elle ou il)\b/iu;

function stemsOf(s: string): Set<string> {
  return new Set(norm(stripMarks(s)).split(/[^a-z0-9]+/).filter((w) => w.length >= 5).map((w) => w.slice(0, 6)));
}

/** The same question as one already asked: most of its words are there. */
function repeats(ask: string, before: string[]): boolean {
  const a = stemsOf(ask);
  if (a.size === 0) return false;
  return before.some((b) => {
    const s = stemsOf(b);
    return [...a].filter((w) => s.has(w)).length / a.size >= 0.6;
  });
}

function short(v: unknown, max: number): string | undefined {
  return typeof v === "string" && v.trim() && v.trim().length <= max ? clean(v.trim()) : undefined;
}

/** The questions of a model, checked one by one; the bad ones are dropped, never repaired. */
export function validateProbes(raw: unknown, asked: string[] = [], max = PROBE_MAX): ProbeQuestion[] {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { questions?: unknown }).questions) ? (raw as { questions: unknown[] }).questions : [];
  const out: ProbeQuestion[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const ask = short(o.ask, 190);
    const label = short(o.label, 40);
    if (!ask || !label || ask.length < 15 || !ask.endsWith("?") || (ask.match(/\?/g) ?? []).length > 1) continue;
    if (OFF_TOPIC.test(ask) || OPINION.test(ask) || GENDER.test(ask)) continue;
    if (repeats(ask, [...asked, ...out.map((x) => x.ask)])) continue;
    const choices = (Array.isArray(o.choices) ? o.choices : [])
      .map((c) => short(c, 40))
      // A figure offered as an answer is a guess of the model (« 10 internes », « ≈ 60 % »): the recruiter types the real one.
      .filter((c): c is string => !!c && !c.includes("?") && !/\d/.test(c) && !isUnknown(c) && !SKIP.test(norm(c)))
      .slice(0, 2);
    out.push({ key: slug(short(o.key, 40) ?? label).slice(0, 32) || `q${out.length + 1}`, label: cap(label), ask, choices });
    if (out.length >= max) break;
  }
  return out;
}

export interface ProbeRequest {
  /** The recruiter's messages, as typed. */
  said: string[];
  /** The sheet as it stands (« Objet : … »). */
  sheet: string[];
  /** The profiles proposed, in order. */
  profiles: string[];
  /** The mission questions asked so far, with their answers. */
  asked: { ask: string; answer: string }[];
  /** The questions the planner means to ask next (the model may keep, reword, reorder or drop them). */
  planned: ProbeQuestion[];
  /** How many questions may still come. */
  left: number;
}

export function probePrompt(r: ProbeRequest): string {
  const asked = r.asked.length
    ? r.asked.map((a, i) => `${i + 1}. « ${a.ask} » → « ${a.answer} »`).join("\n")
    : "aucune encore";
  return `Tu es chargé·e de recrutement senior dans un cabinet de conseil. Un·e recruteur·se te décrit le besoin d’un client. Avant de parler de contrat, de lieu ou de salaire, tu qualifies LA MISSION : tu veux comprendre ce que la personne fera vraiment, dans quel contexte, avec qui, et à quoi on verra que c’est réussi. Tu suis l’esprit de « The Mom Test » (Rob Fitzpatrick) : des faits, des chiffres, ce qui existe déjà, ce qui s’est passé, qui décide — jamais une opinion ni une hypothèse.

Ce que la personne a dit :
"""
${r.said.join("\n---\n")}
"""

La fiche, telle qu’elle est (« déduit » = une hypothèse de l’assistant, pas un fait ; en cas d’écart, les mots de la personne priment) : ${r.sheet.length ? r.sheet.join(" ; ") : "vide"}.
Profils envisagés : ${r.profiles.length ? r.profiles.join(" ; ") : "aucun encore"}.

Questions sur la mission déjà posées, et leurs réponses :
${asked}

${
  r.asked.length
    ? `Dernière réponse, à lire de près : « ${r.asked[r.asked.length - 1].answer} ». Aucune question ne porte sur ce qu’elle établit, même en partie ou par une estimation (« on pense qu’il y en a une centaine » règle « combien y en a-t-il ? », sans « nombre exact ») ; si elle ouvre un point, creuse-le en premier.

Thèmes pas encore abordés (des noms de thèmes, pas des questions : formule-les toi-même, à partir de ce qui vient d’être dit, ou laisse-les si la conversation les a réglés) : ${r.planned.map((p) => p.label).join(" ; ") || "aucun"}.`
    : `Pistes génériques de l’assistant (à remplacer par mieux) :\n${r.planned.map((p) => `- ${p.ask}`).join("\n") || "aucune"}`
}

Écris les ${r.left} prochaines questions au plus, dans l’ordre où tu les poserais, en JSON :
{ "acquis": ["ce que les réponses ont déjà établi, en quelques mots chacun"], "questions": [ { "key": "mot-cle-court", "label": "nom de la ligne de la fiche, 2 à 5 mots", "ask": "la question", "choices": ["réponse probable courte", "autre réponse probable courte"] } ] }

Règles :
- Remplis d’abord "acquis" : chaque fait que la conversation a déjà établi, même approximatif (« environ une centaine d’agents », « aucun inventaire n’existe »). Aucune question ne redemande un acquis, ni « plus précisément » ni « le nombre exact ».
- Chaque question est propre à CETTE mission : elle reprend ses mots (les tâches, le client, les outils, ce qui vient d’être répondu). Une question qui irait à n’importe quel poste ne vaut rien.
- Commence par ce qui changerait le plus le profil à chercher. Si la mission liste plusieurs tâches, chacune mérite au moins une question (son ampleur en chiffres, ce qui existe déjà, qui valide, qui la fait aujourd’hui).
- Si la DERNIÈRE réponse ouvre un point (un chiffre flou, « rien n’existe », « ça dépend », un départ, un conflit, un nouvel acteur, un délai qui dérape), ta première question le creuse, avec ses mots (« ça se passe mal avec le CSE » → « Que s’est-il passé avec le CSE depuis le départ de la RRH ? »).
- N’invente rien : ni contexte, ni projet, ni site, ni outil que la personne n’a pas cités.
- Ne repose jamais ce que la fiche ou une réponse dit déjà. Une réponse « Je ne sais pas » ferme la question : n’y reviens pas.
- Des faits : « combien », « qu’existe-t-il déjà », « qui », « que s’est-il passé la dernière fois », « à quoi verra-t-on ». Jamais « pensez-vous », « seriez-vous prêt », « idéalement ».
- Hors sujet ici (posé après) : contrat, freelance ou CDI, lieu, télétravail, salaire, TJM, budget, date de démarrage, années d’expérience, langues, diplôme.
- UNE seule question par entrée, sur UNE seule chose, 25 mots au plus, qui finit par « ? ». Vouvoiement. La personne recherchée n’a pas de genre : « la personne », jamais « il » ou « elle ».
- "choices" : zéro, une ou deux réponses probables de 6 mots au plus, que la personne cliquerait (jamais « Je ne sais pas », il est déjà proposé) ; aucune si la réponse attendue est un chiffre ou un nom.
- Si la mission est assez comprise pour chercher, renvoie moins de questions, ou aucune : { "questions": [] }.`;
}

/** The sheet as the model reads it: the mission, not the conditions (asked later); deductions marked. */
function sheetOf(need: Need): string[] {
  return need.lines
    .filter((l) => l.provenance !== "asking" && l.section !== "conditions" && !/^(duree|lieu|duree-lieu|conditions)$/.test(l.key) && !/^(Durée|Lieu)/.test(l.label))
    .map((l) => `${l.label} : ${l.value}${l.provenance === "deduced" ? " (déduit)" : l.provenance === "unclear" ? " (à demander au client)" : ""}`)
    .slice(0, 20);
}

// ---------- The exchanges ----------

const TURN_ACKS = ["Noté.", "Je le garde dans la fiche.", "C’est précieux pour la recherche."];

function questionLine(p: ProbeQuestion): LineDraft {
  return line(`mission:${p.key}`, p.label, "Question en cours", "asking");
}

function choicesOf(p: ProbeQuestion): string[] {
  return [...p.choices.slice(0, 2), UNKNOWN_ANSWER, SKIP_LABEL];
}

function askPlan(probe: Probe, lead: string, lines: LineDraft[]): Plan {
  const p = probe.queue[0];
  return {
    stage: "probe",
    lines: [...lines, questionLine(p)],
    patch: { probe: { ...probe, pending: p, queue: probe.queue.slice(1) } },
    lead,
    question: p.ask,
    choices: choicesOf(p),
    topic: `probe.${p.key}`,
    confident: true,
  };
}

/** The mission qualification can start: its first question, after `lead` (« J’ai complété la fiche… »). */
export function startProbe(need: Need, said: string[], lead: string, written?: ProbeQuestion[]): Plan | undefined {
  const queue = written?.length ? written : localProbes(need, said);
  if (!queue.length) return undefined;
  const probe: Probe = { queue, asked: [], source: written?.length ? "model" : "local" };
  const intro = "Avant les critères de recherche, j’aimerais **comprendre la mission** comme le client la vit : quelques questions précises, vous pouvez passer à tout moment.";
  return askPlan(probe, `${lead}\n\n${intro}`, []);
}

export function probeActive(need: Need): boolean {
  return !!need.probe && !need.probe.done && !!need.probe.pending;
}

/** What the planner has in mind next, for the model that rewrites it. */
export function probeRequest(need: Need, said: string[], text: string): ProbeRequest | undefined {
  const probe = need.probe;
  if (!probe?.pending) return undefined;
  const answer = answerOf(text, probe.pending);
  const asked = [...probe.asked, { ask: probe.pending.ask, answer: answer.value }];
  const left = PROBE_MAX - asked.length;
  if (left <= 0 || answer.skip) return undefined;
  return {
    said,
    sheet: sheetOf(need),
    profiles: need.targets.filter((t) => t.checked).map((t) => t.title),
    asked,
    planned: probe.queue.slice(0, left),
    left,
  };
}

/** The request that starts the qualification (no question asked yet). */
export function probeStartRequest(need: Need, said: string[]): ProbeRequest {
  return {
    said,
    sheet: sheetOf(need),
    profiles: need.targets.filter((t) => t.checked).map((t) => t.title),
    asked: [],
    planned: localProbes(need, said),
    left: PROBE_MAX,
  };
}

function answerOf(text: string, p: ProbeQuestion, reading?: MessageReading): { value: string; unknown?: boolean; skip?: boolean; none?: boolean } {
  const n = norm(text);
  if (norm(SKIP_LABEL) === n || SKIP.test(n)) return { value: "", skip: true };
  const chosen = p.choices.find((c) => norm(c) === n) ?? (reading?.answer && reading.answer !== FREE_ANSWER && reading.answer !== NO_ANSWER ? p.choices.find((c) => c === reading.answer) : undefined);
  if (reading?.answer === UNKNOWN_ANSWER || isUnknown(text)) return { value: UNKNOWN_ANSWER, unknown: true };
  if (chosen) return { value: chosen };
  if (reading?.answer === NO_ANSWER && (reading.asks || isQuestion(text))) return { value: "", none: true };
  return { value: clean(text).slice(0, 240) };
}

/**
 * One exchange of the qualification: the answer goes to the sheet, then the next question (`written`:
 * the questions a model rewrote after this answer), or the end (`done`: the criteria come next).
 */
export function planProbe(need: Need, text: string, reading?: MessageReading, written?: ProbeQuestion[]): { plan: Plan; done: boolean } {
  const probe = need.probe!;
  const p = probe.pending!;
  const answer = answerOf(text, p, reading);
  // A question back (« pourquoi ? »): the same question, once.
  if (answer.none && !probe.reasked) {
    const why = "Ce que la mission demande vraiment décide du profil : c’est ce qui évite de chercher sur le seul intitulé.";
    return {
      done: false,
      plan: { stage: "probe", lines: [], patch: { probe: { ...probe, reasked: true } }, lead: `${why} Si vous ne savez pas, répondez « Je ne sais pas » : je le noterai à demander au client.`, question: p.ask, choices: choicesOf(p), topic: `probe.${p.key}`, confident: true },
    };
  }
  const lines: LineDraft[] = answer.skip
    ? [line(`mission:${p.key}`, p.label, `À demander au client : ${p.ask}`, "unclear")]
    : answer.unknown || answer.none
      ? [line(`mission:${p.key}`, p.label, `À demander au client : ${p.ask}`, "unclear")]
      : [line(`mission:${p.key}`, p.label, answer.value, "said")];
  const asked = [...probe.asked, { key: p.key, ask: p.ask, answer: answer.skip ? "" : answer.value }];
  // A model that finds the mission clear stops the questions, but not before the third.
  const source = written && (written.length || asked.length >= 3) ? written : probe.queue;
  const queue = source.filter((x) => !asked.some((a) => a.key === x.key)).slice(0, PROBE_MAX - asked.length);
  const after: Probe = { ...probe, asked, queue, pending: undefined, reasked: false, ...(written ? { source: "model" as const } : {}) };
  const turn = asked.length % TURN_ACKS.length;
  const ack = answer.skip
    ? "Entendu, on passe à la suite : je note la question pour le client."
    : answer.unknown
      ? "Je le note comme une question à poser au client."
      : TURN_ACKS[turn];
  if (answer.skip || queue.length === 0) {
    return { done: true, plan: { stage: "probe", lines, patch: { probe: { ...after, done: true } }, lead: `${ack} La mission est mieux cernée, la fiche est à jour.`, confident: true } };
  }
  return { done: false, plan: askPlan(after, ack, lines) };
}

/** The question the qualification waits on, for the reading of the next message. */
export function probePending(need: Need): PendingQuestion {
  const p = need.probe!.pending!;
  return { kind: "probe", ask: p.ask, choices: [...p.choices, SKIP_LABEL], why: "Comprendre ce que la mission demande vraiment, avant les critères de recherche." };
}
