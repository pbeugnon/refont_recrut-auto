// The need assistant of Speedway 01 (« Je challenge le besoin »), local. It reads the conversation,
// works out where the scoping stands (mission asked, challenge made, last question asked, need
// complete) and plans the next exchange with the domain catalogue:
//   1st reply  the mission question, three choices;
//   2nd reply  the challenge card, the ranked target profiles and the question that decides the order;
//   3rd reply  the profiles re-ranked and the last question;
//   4th reply  the need completed (tasks, evolution, common points) and the invitation to validate.
// Never stuck: a greeting or a question gets the question again, once, with why it matters; « Je ne
// sais pas » is an answer. A need reused from a past campaign or filled by a meeting is confirmed or
// adjusted. Pure (no React, no timer): stream.ts plays the plan as events.

import { emptyNeed, experienceLabel, FIT_LABEL, rankOrdinal, type CommonPoint, type ExperienceRange, type Need, type TargetProfile } from "../../data/need";
import type { OwnQuestion } from "../../data/myQuestions";
import type { Message } from "../../../../../packages/socle/domaine/data/types";
import { baseId, detectDomain, DOMAINS, trackById, trackOfTargets } from "./catalogue";
import { criteriaActive, criteriaPending, planCriteria, startCriteria } from "./criteria";
import { FREE_ANSWER, NO_ANSWER, UNKNOWN_ANSWER, type MessageReading, type PendingQuestion } from "./converse";
import { asks, conditionsLine, conditionsToClarify, line, target } from "./domains/shared";
import { cityIn, client as clientOfValue, mergeLanguages, mergeWords, techOf, wordsOf, type ClientInfo, type Requested } from "./extract";
import { generic, rolesOfWords, titleOf, titleOutsideBase } from "./generic";
import type { GroqChallenge } from "./groqChallenge";
import { planProbe, probeActive, probePending, startProbe } from "./probe";
import type { ProbeQuestion } from "../../data/need";
import { looksLikePosting, postingLines, postingMission, postingTasks, postingTitle } from "./posting";
import { rolesFor, yearsOf } from "./roles";
import { cap, clean, contains, isFiller, isQuestion, isUnknown, joinFr, lowerFirst, norm, numberWord, slug, stripMarks } from "./text";
import type {
  AnswerSpec,
  Ctx,
  DecideEffect,
  DomainSpec,
  LastEffect,
  LineDraft,
  MissionChoice,
  Plan,
  QuestionSpec,
  TargetOp,
  TargetSpec,
  TrackSpec,
} from "./types";

export interface ExchangeInput {
  /** The recruiter's new message, as typed. */
  text: string;
  history: Message[];
  need?: Need;
  /** The challenge Groq wrote for a mission outside the catalogue (groqChallenge.ts), already checked. */
  groq?: GroqChallenge;
  /** How the new message was read (converse.ts): taken instead of the patterns. */
  reading?: MessageReading;
  /** The recruiter's own questions, asked at the end of the brief (data/myQuestions.ts). */
  own?: OwnQuestion[];
  /** The questions on the mission a model wrote for this need (need/probe.ts), already checked. */
  probes?: ProbeQuestion[];
}

const ALL_DOMAINS: DomainSpec[] = [...DOMAINS, generic];

const DECIDE_LEAD = "Une question décide de l’ordre :";
const LAST_LEAD = "Dernier point :";
const UNKNOWN_HINT = "Si vous ne savez pas, répondez « Je ne sais pas » : je le noterai à vérifier avec le client.";

// ---------- Reading the conversation ----------

interface Turn {
  user: string;
  /** How it was read (converse.ts), when a model read it. */
  reading?: MessageReading;
  /** The assistant's finished reply to it, as the planner wrote it. */
  reply?: string;
}

/** The recruiter's messages and the finished replies; a message being retried is the new one. */
function turnsOf(history: Message[], text: string): Turn[] {
  const turns: Turn[] = [];
  const byId = new Map<string, Turn>();
  for (const m of history) {
    if (m.role === "user") {
      const turn: Turn = { user: m.text, ...(m.reading ? { reading: m.reading } : {}) };
      turns.push(turn);
      byId.set(m.id, turn);
    } else if (m.role === "assistant" && m.kind === "reply" && m.status === "done" && m.text.trim()) {
      const turn = byId.get(m.replyTo) ?? turns[turns.length - 1];
      if (turn && !turn.reply) turn.reply = m.canon ?? m.text;
    }
  }
  const last = turns[turns.length - 1];
  if (last && !last.reply && last.user.trim() === text.trim()) turns.pop();
  return turns;
}

/** A title read in a posting or a reused fiche: quoted, since it is not a phrase of the recruiter. */
function titleRequest(title: string): Requested {
  return { phrase: `un profil « ${title} »`, title, quote: title };
}

/** The first line of a posting, when it reads as a job title (not « Nous recherchons pour notre client »). */
function postedTitle(first: string): string | undefined {
  const title = postingTitle(first);
  return title && title.split(" ").length <= 6 && !/\b(recherch|cherch|recrut|nous|notre|vous|votre)/i.test(title) ? title : undefined;
}

function ctxOf(said: string[], need: Need, missionAnswer?: string): Ctx {
  const text = said[said.length - 1] ?? "";
  const first = said[0] ?? "";
  const words = mergeWords(said);
  // The title of a posting (first line) or of a reused fiche (« Poste » line) is the title asked;
  // the client and the tools of a reused fiche are known as well.
  const reused = need.origin === "reuse" ? need.lines.filter((l) => l.provenance === "said") : [];
  const posted = !words.requested && (need.origin === "jobPosting" || looksLikePosting(first)) ? postedTitle(first) : undefined;
  const title = words.requested ? undefined : (posted ?? reused.find((l) => l.key === "poste")?.value);
  const reusedClient = words.client ? undefined : reused.find((l) => l.key === "client")?.value;
  const reusedText = reused.map((l) => l.value).join("\n");
  return {
    ...words,
    ...(title ? { requested: titleRequest(title) } : {}),
    ...(reusedClient ? { client: clientOfValue(reusedClient) } : {}),
    ...(reusedText ? { tech: [...new Set([...words.tech, ...techOf(reusedText)])] } : {}),
    text,
    said,
    first,
    all: reusedText ? `${reusedText}\n${said.join("\n")}` : said.join("\n"),
    origin: need.origin,
    need,
    ...(missionAnswer ? { missionAnswer } : {}),
  };
}

type Topic =
  | { kind: "mission"; domain: DomainSpec }
  | { kind: "decide" | "last"; domain: DomainSpec; track: TrackSpec }
  | { kind: "final" }
  /** A reply the catalogue does not know (a legacy thread, a reply of Groq): did it ask something? */
  | { kind: "other"; asked: boolean };

interface State {
  domain?: DomainSpec;
  track?: TrackSpec;
  missionAnswer?: string;
  /** The answer to the deciding question, read when it was given. */
  decided?: { id: string; effect: DecideEffect };
  pending?: Topic;
  /** Replies in a row that asked the pending topic (2 = asked again once already). */
  asked: number;
  replies: number;
}

function missionAsked(domain: DomainSpec, reply: string): boolean {
  return [domain.mission.ask, ...(domain.mission.aliases ?? [])].some((a) => contains(reply, a));
}

function trackQuestion(domain: DomainSpec, track: TrackSpec, reply: string, ctx: Ctx): Topic | undefined {
  if (contains(reply, track.decide(ctx).ask)) return { kind: "decide", domain, track };
  if (contains(reply, track.last(ctx).ask)) return { kind: "last", domain, track };
  return undefined;
}

/** What a finished reply asked. */
function topicOf(reply: string, ctx: Ctx, s: State): Topic {
  if (s.domain && s.track) {
    const own = trackQuestion(s.domain, s.track, reply, ctx);
    if (own) return own;
  }
  // A challenge made at once (a posting, a reused fiche): the track of the profiles it proposed, since
  // the generic tracks ask the same question.
  const proposed = s.track ? undefined : trackOfTargets(ctx.need.targets, ctx, ALL_DOMAINS);
  const asked = proposed && trackQuestion(proposed.domain, proposed.track, reply, ctx);
  if (asked) return asked;
  const domains = s.domain ? [s.domain, ...ALL_DOMAINS.filter((d) => d !== s.domain)] : ALL_DOMAINS;
  for (const d of domains) if (missionAsked(d, reply)) return { kind: "mission", domain: d };
  for (const d of domains) {
    for (const t of d.tracks) {
      const found = trackQuestion(d, t, reply, ctx);
      if (found) return found;
    }
  }
  const n = norm(stripMarks(reply));
  if (s.domain && s.track) {
    if (n.includes(norm(DECIDE_LEAD).replace(/ :$/, ""))) return { kind: "decide", domain: s.domain, track: s.track };
    if (n.includes("dernier point")) return { kind: "last", domain: s.domain, track: s.track };
  }
  if (/vous pouvez valider|cochez au moins un profil/.test(n)) return { kind: "final" };
  return { kind: "other", asked: reply.includes("?") };
}

function sameTopic(a: Topic | undefined, b: Topic): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === "mission" && b.kind === "mission") return a.domain === b.domain;
  if ((a.kind === "decide" || a.kind === "last") && (b.kind === "decide" || b.kind === "last")) return a.track === b.track;
  return true;
}

// ---------- Answers ----------

function fallbackTrack(domain: DomainSpec): TrackSpec {
  return trackById(domain, domain.mission.fallback) ?? domain.tracks[0];
}

/** The mission choice said in a text: the earliest match. */
function choiceIn(domain: DomainSpec, text: string): MissionChoice | undefined {
  const n = norm(text);
  const exact = domain.mission.choices.find((c) => norm(c.label) === n);
  if (exact) return exact;
  let found: MissionChoice | undefined;
  let at = Infinity;
  for (const c of domain.mission.choices) {
    const m = n.match(c.match);
    if (m && (m.index ?? 0) < at) {
      at = m.index ?? 0;
      found = c;
    }
  }
  return found;
}

type MissionResult =
  | { kind: "reask" }
  /** The answer names another domain, whose mission question comes next. */
  | { kind: "switch"; domain: DomainSpec }
  | { kind: "track"; domain: DomainSpec; track: TrackSpec; how: "choice" | "free" | "unknown"; typed: boolean };

function resolveMission(domain: DomainSpec, text: string, asked: number, reading?: MessageReading): MissionResult {
  const read = readMission(domain, text, asked, reading);
  if (read) return read;
  if (domain === generic) {
    const other = detectDomain([text]);
    if (other) {
      const choice = choiceIn(other, text);
      const track = choice && trackById(other, choice.track);
      return track ? { kind: "track", domain: other, track, how: "choice", typed: true } : { kind: "switch", domain: other };
    }
  }
  if (isUnknown(text)) return { kind: "track", domain, track: fallbackTrack(domain), how: "unknown", typed: false };
  const clicked = domain.mission.choices.find((c) => norm(c.label) === norm(text));
  const choice = clicked ?? choiceIn(domain, text);
  const track = choice && trackById(domain, choice.track);
  if (track) return { kind: "track", domain, track, how: "choice", typed: !clicked };
  if (isFiller(text) || isQuestion(text)) {
    return mayAskAgain(text, asked) ? { kind: "reask" } : { kind: "track", domain, track: fallbackTrack(domain), how: "unknown", typed: false };
  }
  return { kind: "track", domain, track: fallbackTrack(domain), how: "free", typed: true };
}

/** The mission as a model read it: an offered answer (of this domain or another), free words, or none. */
function readMission(domain: DomainSpec, text: string, asked: number, reading?: MessageReading): MissionResult | undefined {
  const answer = reading?.answer;
  if (!answer) return undefined;
  if (answer === UNKNOWN_ANSWER) return { kind: "track", domain, track: fallbackTrack(domain), how: "unknown", typed: false };
  if (answer === NO_ANSWER) return mayAskAgain(text, asked) ? { kind: "reask" } : { kind: "track", domain, track: fallbackTrack(domain), how: "unknown", typed: false };
  if (answer === FREE_ANSWER) return { kind: "track", domain, track: fallbackTrack(domain), how: "free", typed: true };
  for (const d of [domain, ...ALL_DOMAINS.filter((x) => x !== domain)]) {
    const choice = d.mission.choices.find((c) => norm(c.label) === norm(answer));
    const track = choice && trackById(d, choice.track);
    // Typed in the recruiter's own words: they are the mission as said (« Objet »).
    if (track) return { kind: "track", domain: d, track, how: "choice", typed: norm(text) !== norm(answer) && text.trim().split(/\s+/).length >= 3 };
  }
  return undefined;
}

/** A greeting gets the question once more, a question (« pourquoi ? ») twice; then it is « Je ne sais pas ». */
function mayAskAgain(text: string, asked: number): boolean {
  return asked < (isQuestion(text) ? 3 : 2);
}

type AnswerResult<E> = { kind: "reask" } | { kind: "answer"; id: string; effect: E; how: "choice" | "free" | "unknown" };

function pickAnswer<E>(q: QuestionSpec<E>, text: string): AnswerSpec<E> | undefined {
  const n = norm(text);
  if (isUnknown(text)) return q.answers.find((a) => a.unknown);
  const clicked = q.answers.find((a) => norm(a.label) === n);
  if (clicked) return clicked;
  let found: AnswerSpec<E> | undefined;
  let at = Infinity;
  for (const a of q.answers) {
    if (a.unknown || !a.match) continue;
    const m = n.match(a.match);
    if (m && (m.index ?? 0) < at) {
      at = m.index ?? 0;
      found = a;
    }
  }
  return found;
}

/** Words of a text, for a whole-word search. */
function wordLine(text: string): string {
  return ` ${norm(text).replace(/[^a-z0-9]+/g, " ").trim()} `;
}

/**
 * An answer of the question the recruiter already gave in their own words (« Flutter » before
 * « native ou multiplateforme ? »): it is proposed, not asked blind. A label of a few letters, a yes or
 * a no, « Personne » are never taken from the conversation.
 */
function givenAnswer<E>(q: QuestionSpec<E>, ctx: Ctx): AnswerSpec<E> | undefined {
  const said = wordLine(ctx.said.join(" "));
  const found = q.answers.filter((a) => {
    const label = norm(a.label);
    return !a.unknown && label.length >= 4 && !/^(oui|non|je |personne|un |une |aucun|plutot|d'|toute?s? |pas )/.test(label) && (said.includes(wordLine(a.label)) || techOf(a.label).some((t) => techOf(ctx.said.join(" ")).includes(t)));
  });
  return found.length === 1 ? found[0] : undefined;
}

/** « Oui » to a question whose answer was proposed from the conversation: that answer. */
function withGiven<E>(q: QuestionSpec<E>, text: string, ctx: Ctx, reading?: MessageReading): MessageReading | undefined {
  if (reading?.answer && reading.answer !== NO_ANSWER && reading.answer !== FREE_ANSWER) return reading;
  if (!/^(oui|ouais|exact|exactement|c'est (bien )?ca|yes|ok|tout a fait|absolument|je confirme|confirme|voila)\b/.test(norm(text.trim()))) return reading;
  const given = givenAnswer(q, ctx);
  return given ? { ...reading, answer: given.label } : reading;
}

/** The choices of a question, the answer already given first; and the sentence that proposes it. */
function proposedChoices<E>(q: QuestionSpec<E>, ctx: Ctx): { choices: string[]; hint?: string } {
  const given = givenAnswer(q, ctx);
  if (!given) return { choices: labels(q) };
  return {
    choices: [given.label, ...q.answers.filter((a) => a !== given).map((a) => a.label)].slice(0, 3),
    hint: `D’après ce que vous m’avez dit, je pencherais pour **${given.label}** : un clic suffit pour le confirmer.`,
  };
}

function resolveAnswer<E>(q: QuestionSpec<E>, text: string, asked: number, reading?: MessageReading): AnswerResult<E> {
  const answer = reading?.answer;
  if (answer) {
    const unknown = q.answers.find((a) => a.unknown);
    const offered = answer === UNKNOWN_ANSWER ? unknown : q.answers.find((a) => norm(a.label) === norm(answer));
    if (offered) return { kind: "answer", id: offered.id, effect: offered.effect, how: offered.unknown ? "unknown" : "choice" };
    if (answer === FREE_ANSWER) return { kind: "answer", id: "free", effect: q.free(text), how: "free" };
    if (answer === NO_ANSWER) {
      if (mayAskAgain(text, asked) || !unknown) return { kind: "reask" };
      return { kind: "answer", id: unknown.id, effect: unknown.effect, how: "unknown" };
    }
  }
  const picked = pickAnswer(q, text);
  if (picked) return { kind: "answer", id: picked.id, effect: picked.effect, how: picked.unknown ? "unknown" : "choice" };
  if (isFiller(text) || isQuestion(text)) {
    const unknown = q.answers.find((a) => a.unknown);
    if (mayAskAgain(text, asked) || !unknown) return { kind: "reask" };
    return { kind: "answer", id: unknown.id, effect: unknown.effect, how: "unknown" };
  }
  return { kind: "answer", id: "free", effect: q.free(text), how: "free" };
}

/** Where the conversation stands after its finished replies. */
function replay(turns: Turn[], need: Need): State {
  let s: State = { asked: 0, replies: 0 };
  const said: string[] = [];
  for (const turn of turns) {
    said.push(turn.user);
    const ctx = ctxOf(said, need, s.missionAnswer);
    s = absorb(s, turn.user, ctx, turn.reading);
    if (!turn.reply) continue;
    const topic = topicOf(turn.reply, ctx, s);
    s = { ...s, asked: sameTopic(s.pending, topic) ? s.asked + 1 : 1, pending: topic, replies: s.replies + 1 };
    if (topic.kind === "mission") s = { ...s, domain: topic.domain };
    if (topic.kind === "decide" || topic.kind === "last") s = { ...s, domain: topic.domain, track: topic.track };
  }
  return s;
}

/**
 * The context the pending question was asked in: without the answer. A question built from what was
 * said (« s’agit-il d’une mission, ou d’un poste en CDI ? » while the contract is unknown) must not
 * turn into another one because the answer says it (« Un CDI »).
 */
function asAsked(ctx: Ctx): Ctx {
  return ctx.said.length > 1 ? ctxOf(ctx.said.slice(0, -1), ctx.need, ctx.missionAnswer) : ctx;
}

/** A message of the recruiter answers the pending question (or not: it is asked again). */
function absorb(s: State, text: string, ctx: Ctx, reading?: MessageReading): State {
  const p = s.pending;
  if (!p) return s;
  if (p.kind === "mission" || (p.kind === "other" && p.asked && !s.track && ctx.need.targets.length === 0)) {
    const domain = p.kind === "mission" ? p.domain : (s.domain ?? detectDomain(ctx.said) ?? generic);
    const r = resolveMission(domain, text, s.asked, reading);
    if (r.kind === "reask" || infoOnly(r, text, s.asked, reading)) return s;
    if (r.kind === "switch") return { ...s, domain: r.domain };
    return { ...s, domain: r.domain, track: r.track, missionAnswer: r.typed ? text : undefined };
  }
  if (p.kind === "decide") {
    const q = p.track.decide(asAsked(ctx));
    const r = resolveAnswer(q, text, s.asked, withGiven(q, text, asAsked(ctx), reading));
    return r.kind === "reask" || infoOnly(r, text, s.asked, reading) ? s : { ...s, decided: { id: r.id, effect: r.effect } };
  }
  // The last answer completes the need: the reply that follows says so (« Vous pouvez valider »).
  return s;
}

/** The message brings something for the sheet (technology, team, gap, client, conditions, languages). */
function informative(text: string): boolean {
  const w = wordsOf(text);
  return w.tech.length > 0 || !!w.team || !!w.missing || !!w.client || w.conditions.length > 0 || w.languages.length > 0;
}

/**
 * A typed message that answers none of the choices but brings information: the sheet takes it and
 * the question is asked again, once (« Leur entrepôt… » after a click on « L’entrepôt de données »).
 */
function infoOnly(r: MissionResult | AnswerResult<unknown>, text: string, asked: number, reading?: MessageReading): boolean {
  // A model read the answer as an answer in the recruiter's own words: it is one.
  if (reading?.answer === FREE_ANSWER) return false;
  if (asked >= 2 || !informative(text)) return false;
  if (r.kind === "track") return r.how === "free" && r.domain !== generic;
  return r.kind === "answer" && r.how === "free";
}

// ---------- Targets ----------

function rankLabel(rank: number, t: TargetProfile): string {
  return `${rankOrdinal(rank)} choix · ${FIT_LABEL[t.fit].toLocaleLowerCase("fr")}${/\brare\b/i.test(t.risk) ? ", rare" : ""}`;
}

/** « 1er choix · très adapté » on the 01b cards: the rank among the checked profiles. */
function withRanks(targets: TargetProfile[]): TargetProfile[] {
  let rank = 0;
  return targets.map((t, i) => {
    const r = t.checked ? ++rank : i + 1;
    return t.card ? { ...t, card: { ...t.card, rankLabel: rankLabel(r, t) } } : t;
  });
}

function profileOf(t: TargetSpec): TargetProfile {
  return {
    id: t.id,
    title: t.title,
    pitch: t.pitch,
    risk: t.risk,
    fit: t.fit,
    inBase: t.inBase,
    total: t.total,
    checked: t.checked,
    ...(t.tag ? { tag: t.tag } : {}),
    minYears: t.minYears,
    typicalYears: t.typicalYears,
    query: t.query,
    ...(t.card ? { card: { ...t.card, rankLabel: "" } } : {}),
  };
}

/** The literal title asked is listed only when it was asked for. */
function trackTargets(ctx: Ctx, track: TrackSpec): TargetSpec[] {
  return track.targets(ctx).filter((t) => !t.naive || (!!t.alias && asks(ctx, t.alias)));
}

/** « Chef·fe de projet » → « chef de projet »: the inclusive endings do not count when the recruiter names a profile. */
function plainName(s: string): string {
  return norm(stripMarks(s))
    .replace(/·(?:e|fe|se|rice|ère|ere|le)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * The title asked when no profile of the track is it (« chef de projet » for a data migration): never
 * dropped silently, it is listed last, unchecked and discouraged, with the reason.
 */
function requestedTarget(ctx: Ctx, track: TrackSpec, specs: TargetSpec[]): TargetSpec | undefined {
  const asked = ctx.requested;
  // « un renfort », « un profil »: words for a need, not a job title.
  if (!asked || !titleOf(ctx)) return undefined;
  const wanted = plainName(asked.title);
  const named = (t: TargetSpec) => {
    const title = plainName(t.title);
    const head = plainName(t.title.split(",")[0]);
    return title.includes(wanted) || (head.length > 1 && ` ${wanted} `.includes(` ${head} `));
  };
  if (!wanted || specs.some((t) => (!!t.alias && asks(ctx, t.alias)) || named(t))) return undefined;
  const roles = rolesFor(asked.title);
  const [lo, hi] = yearsOf(roles);
  const inBase = Math.max(4, Math.round((hi - lo + 4) * 2));
  return target({
    id: `demande-${slug(asked.title)}`,
    title: cap(asked.title),
    pitch: "Le titre demandé au départ.",
    risk: `Risque : ${lowerFirst(track.why(ctx))}`,
    fit: 1,
    roles: roles.length ? roles : [cap(asked.title)],
    min: lo,
    typical: [lo, hi],
    count: [inBase, inBase * 8],
    checked: false,
    tag: { kind: "discouraged", text: "déconseillé" },
    naive: true,
  });
}

const GROQ_SLOTS = ["core", "senior", "alt", "planB"] as const;
const GROQ_FITS = [4, 3, 3, 2] as const;

/**
 * The profiles Groq proposed, in the slots of the generic flow (g-projet-core…): the answers that
 * follow re-rank them as they re-rank the local ones. Counted in the base by their roles only.
 */
function groqTargets(kind: string, g: GroqChallenge): TargetSpec[] {
  return g.targets.slice(0, 4).map((t, i) => {
    const slot = GROQ_SLOTS[i];
    const [lo, hi] = yearsOf(t.roles);
    // Mockup scale, as for the local profiles; the sheet counts them in the live base.
    const inBase = Math.max(4, Math.round(((hi - lo + 4) * (slot === "planB" ? 3 : 2)) / (slot === "senior" ? 2 : 1)));
    const caveat = cap(t.risk.replace(/^risques?\s*:\s*/i, "").replace(/\.$/, ""));
    return target({
      id: `g-${kind}-${slot}`,
      title: t.title,
      pitch: t.pitch,
      risk: t.risk,
      fit: GROQ_FITS[i],
      roles: t.roles,
      min: t.minYears,
      typical: [lo, hi],
      count: [inBase, inBase * 8],
      ...(slot === "planB" ? { planB: true as const } : {}),
      card: t.card
        ? [t.card.experience, t.card.mustKnow, t.card.caveat]
        : [`${t.minYears} ans et plus`, t.pitch.replace(/\.$/, ""), caveat],
    });
  });
}

/** The tasks of the job posting the conversation started from, as written (REC-212). */
function postedTasks(ctx: Ctx): string[] {
  return ctx.origin === "jobPosting" || looksLikePosting(ctx.first) ? postingTasks(ctx.first) : [];
}

/** After the challenge: the posting's tasks, the challenge's for a generic mission (Groq's, maybe), or the track's. */
function tasksOf(ctx: Ctx, domain: DomainSpec, track: TrackSpec, decided?: string): string[] {
  const posted = postedTasks(ctx);
  if (posted.length) return posted;
  // The generic tasks do not depend on the answers: those written with the challenge stay.
  if (domain === generic && ctx.need.tasks?.length) return ctx.need.tasks;
  return track.tasks(ctx, decided);
}

/** « po-data-engineer-r2 »: a new id, so that the store takes the new checkbox (it keeps the recruiter's for a known id). */
function reId(id: string): string {
  const n = id.match(/-r(\d+)$/);
  return `${baseId(id)}-r${n ? Number(n[1]) + 1 : 1}`;
}

function applyOps(targets: TargetProfile[], ops: TargetOp[] | undefined): TargetProfile[] {
  const list = targets.map((t) => ({ ...t }));
  for (const op of ops ?? []) {
    const i = list.findIndex((t) => baseId(t.id) === op.id);
    if (i < 0) continue;
    const t: TargetProfile = { ...list[i] };
    if (op.fit) t.fit = op.fit;
    if (op.tag === null) delete t.tag;
    else if (op.tag) t.tag = op.tag;
    if (op.pitch) t.pitch = op.pitch;
    if (op.risk) t.risk = op.risk;
    if (op.title) t.title = op.title;
    if (op.query) t.query = op.query;
    if (op.inBase !== undefined) t.inBase = op.inBase;
    if (op.total !== undefined) t.total = op.total;
    // A profile raised is searched; a profile discouraged or put in plan B is not (unless the op says).
    const checked = op.checked ?? (op.tag?.kind === "raised" ? true : op.tag?.kind === "discouraged" || op.tag?.kind === "planB" ? false : undefined);
    if (checked !== undefined && checked !== t.checked) {
      t.checked = checked;
      t.id = reId(t.id);
    }
    list.splice(i, 1);
    const to = op.to ? Math.min(Math.max(op.to - 1, 0), list.length) : i;
    list.splice(to, 0, t);
  }
  return list;
}

function sameTargets(a: TargetProfile[], b: TargetProfile[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------- Lines, need parts ----------

function lineChanged(need: Need, l: LineDraft): boolean {
  const old = need.lines.find((x) => x.key === l.key);
  return !old || old.value !== l.value || old.provenance !== l.provenance || old.label !== l.label;
}

/** Keeps the last line of each key, and only what changes the need. */
function freshLines(need: Need, lines: (LineDraft | undefined)[]): LineDraft[] {
  const byKey = new Map<string, LineDraft>();
  for (const l of lines) if (l && l.value.trim()) byKey.set(l.key, l);
  return [...byKey.values()].filter((l) => lineChanged(need, l));
}

/** A condition inside a sentence: « 6 mois », « Lyon » (a place keeps its capital). */
function conditionInSentence(c: { key: string; value: string }): string {
  return c.key === "lieu" ? c.value : lowerFirst(c.value);
}

/**
 * The conditions said in a message. The unclear « Durée et lieu » of 01 takes what was said: both
 * (« 6 mois, à Lyon »), or the half still unknown (« Lieu : Non abordé ») beside the line said.
 */
function conditionLines(need: Need, text: string): LineDraft[] {
  const said = wordsOf(text).conditions.map((c) => line(c.key, c.label, c.value, "said", "conditions"));
  const vague = need.lines.find((l) => l.key === "dureeLieu" && l.provenance === "unclear");
  if (!vague) return said;
  const duration = said.find((l) => l.key === "duree" || l.key === "echeance");
  const place = said.find((l) => l.key === "lieu" || l.key === "rythme");
  if (duration && place) {
    const where = place.key === "lieu" ? `à ${place.value}` : lowerFirst(place.value);
    return [
      ...said.filter((l) => l !== duration && l !== place),
      line("dureeLieu", "Durée et lieu", `${duration.value}, ${where}`, "said", vague.section),
    ];
  }
  if (duration) return [...said, line("dureeLieu", "Lieu", "Non abordé", "unclear", vague.section)];
  if (place) return [...said, line("dureeLieu", "Durée", "Non abordée", "unclear", vague.section)];
  return said;
}

/** What the recruiter says beside the answer: client, conditions, languages. */
function newsLines(ctx: Ctx, text: string): LineDraft[] {
  const w = wordsOf(text);
  const out: LineDraft[] = [];
  if (w.client) out.push(line("client", "Client", w.client.value, "said"));
  out.push(...conditionLines(ctx.need, text));
  if (w.languages.length) out.push(line("langues", "Langues", mergeLanguages(saidLanguages(ctx.need), w.languages), "said"));
  return out;
}

/** The languages already on the sheet, as the recruiter said them. */
function saidLanguages(need: Need): string | undefined {
  return need.lines.find((l) => l.key === "langues" && l.provenance === "said")?.value;
}

function experienceOf(ctx: Ctx, track: TrackSpec): ExperienceRange | undefined {
  const current = ctx.need.experience;
  if (current && !current.byAssistant) return undefined;
  const said = ctx.conditions.find((c) => c.key === "experience");
  if (ctx.years && said) {
    return {
      min: Math.min(ctx.years.min, 20),
      max: Math.max(Math.min(ctx.years.max, 20), Math.min(ctx.years.min, 20)),
      byAssistant: true,
      note: `Vous avez demandé ${lowerFirst(said.value)} : je l’ai repris. ${track.experience.note.replace(/^J’ai proposé [^:]+: /, "Pour repère, ")}`,
    };
  }
  return { min: track.experience.min, max: track.experience.max, byAssistant: true, note: track.experience.note };
}

/** « Commun aux N profils », with the point of the last answer where it belongs. */
function commonOf(ctx: Ctx, track: TrackSpec, last?: LastEffect): CommonPoint[] {
  const seen = new Set<string>();
  const list = track.common(ctx).filter((p) => !seen.has(norm(p.text)) && !!seen.add(norm(p.text)));
  const add = last?.common;
  if (!add) return list;
  const rest = list.filter((p) => norm(p.text) !== norm(add.point.text));
  const firstUnclear = rest.findIndex((p) => p.kind === "toClarify");
  const at =
    add.point.kind === "toClarify"
      ? rest.length
      : add.at === "afterFirst"
        ? Math.min(1, rest.length)
        : add.at === "beforeAppreciated"
          ? (() => {
              const i = rest.findIndex((p) => p.kind === "appreciated" || p.kind === "toClarify");
              return i < 0 ? rest.length : i;
            })()
          : firstUnclear < 0
            ? rest.length
            : firstUnclear;
  rest.splice(at, 0, add.point);
  return rest;
}

/** The recruiter's first words, when short enough to be quoted (« Quelqu’un pour reprendre une équipe data… »). */
function firstQuote(ctx: Ctx): string | undefined {
  if (ctx.requested) return `« ${ctx.requested.quote ?? cap(ctx.requested.phrase)} »`;
  if (ctx.origin === "jobPosting") return undefined;
  // The first message about the job, not one that only gives conditions (« 5 ans minimum, à Bordeaux… »).
  const said = ctx.said.find((m) => wordsOf(m, false).conditions.length === 0 && !isFiller(m) && !isUnknown(m));
  const first = said && clean(said);
  if (!first || first.split(" ").length > 14) return undefined;
  return `« ${cap(first)} »`;
}

/** « Comment le besoin a évolué » (01b). */
function evolutionOf(ctx: Ctx, track: TrackSpec, targets: TargetProfile[], decide?: DecideEffect, last?: LastEffect): { from: string; to: string }[] {
  const rows: { from: string; to: string }[] = [];
  const n = targets.filter((t) => t.checked).length;
  const from = firstQuote(ctx);
  const can = decide?.can ?? track.can;
  if (from && n > 0) rows.push({ from, to: `**${n} profil${n > 1 ? "s" : ""}** ${n > 1 ? can : can.replace(/\bcapables\b/, "capable")}` });
  if (decide?.evolution) rows.push(decide.evolution);
  if (last?.evolution) rows.push(last.evolution);
  return rows;
}

function toClarifyOf(need: Need, ...texts: (string | undefined)[]): { text: string }[] | undefined {
  const add = texts.filter((t): t is string => !!t && !need.toClarify.some((x) => norm(x.text) === norm(t)));
  return add.length ? [...need.toClarify, ...add.map((text) => ({ text }))] : undefined;
}

/** « Vous pouvez valider les **3 profils cibles** : PO Data, … ». */
function validateLine(targets: TargetProfile[]): string {
  const checked = targets.filter((t) => t.checked);
  if (!checked.length) return "Cochez au moins un profil à droite : la recherche part des profils cochés.";
  const titles = joinFr(checked.map((t) => t.title));
  return checked.length === 1
    ? `Vous pouvez valider le **profil cible** : ${titles}.`
    : `Vous pouvez valider les **${checked.length} profils cibles** : ${titles}. Décochez dans la fiche ceux qui ne vous parlent pas.`;
}

function labels<E>(q: QuestionSpec<E>): string[] {
  return q.answers.slice(0, 3).map((a) => a.label);
}

// ---------- The exchanges ----------

interface MissionOptions {
  /** Said before the mission question (« C’est noté : … »). */
  prefix?: string;
  extraLines?: LineDraft[];
  reask?: "why" | "again";
  confident: boolean;
}

function conditionsAck(text: string): string | undefined {
  const values = wordsOf(text).conditions.map(conditionInSentence);
  return values.length ? `C’est noté : ${joinFr(values)}.` : undefined;
}

function planMission(ctx: Ctx, domain: DomainSpec, o: MissionOptions): Plan {
  const need = ctx.need;
  const m = domain.mission;
  const lead =
    o.reask === "why"
      ? (m.lead?.(ctx) ?? "C’est la mission qui dira qui peut la tenir : le titre seul ne suffit pas à choisir les bons profils.")
      : o.reask === "again"
        ? "Je reprends ma question : c’est la mission qui dira qui peut la tenir."
        : (m.lead?.(ctx) ??
          (ctx.requested
            ? `Avant de chercher ${ctx.requested.phrase}, aidez-moi à comprendre la mission : c’est elle qui dira qui peut la tenir.`
            : "Aidez-moi d’abord à comprendre la mission : c’est elle qui dira qui peut la tenir."));
  const lines = o.reask
    ? []
    : freshLines(need, [
        ...(o.extraLines ?? []),
        o.extraLines?.some((l) => l.key === "objet") ? undefined : line("objet", "Objet", m.pending, "asking"),
        ctx.client ? line("client", "Client", ctx.client.value, "said") : undefined,
        ...(domain.firstLines?.(ctx) ?? []),
        ctx.team ? line("equipe", "Équipe en place", ctx.team.value, "said") : undefined,
        ctx.missing ? line("manque", "Ce qui manque", ctx.missing.value, "said") : undefined,
        ...ctx.conditions.map((c) => line(c.key, c.label, c.value, "said", "conditions")),
        conditionsLine(ctx),
      ]);
  const name = need.name ? undefined : domain.name(ctx);
  const headline = domain.draftHeadline(ctx);
  return {
    stage: o.reask ? "reask" : "mission",
    ...(name ? { name } : {}),
    ...(headline !== need.headline && !o.reask ? { headline } : {}),
    lines,
    lead: [o.prefix, lead, o.reask ? UNKNOWN_HINT.replace("je le noterai à vérifier avec le client", "je partirai de l’hypothèse la plus courante") : undefined]
      .filter(Boolean)
      .join(" "),
    question: m.ask,
    choices: m.choices.map((c) => c.label),
    topic: `${domain.id}.mission`,
    confident: o.confident,
  };
}

interface ChallengeOptions {
  /** « posting »: read in a job posting; « reuse »: a reused fiche without target profiles (01·0). */
  how: "choice" | "free" | "unknown" | "posting" | "reuse";
  /** Said before the challenge (« J’ai lu la fiche de poste… »). */
  prefix?: string;
  extraLines?: LineDraft[];
  tasks?: string[];
  /** Written by Groq for a mission outside the catalogue: reason, profiles and tasks. */
  groq?: GroqChallenge;
  confident: boolean;
}

function challengeLead(ctx: Ctx, domain: DomainSpec, track: TrackSpec, targets: TargetSpec[], counted: number, groqWhy?: string): string {
  const why = groqWhy ? lowerFirst(groqWhy) : track.why(ctx);
  const outside = domain === generic ? titleOutsideBase(ctx) : undefined;
  if (outside) {
    return `Votre base ne compte pas de profil « ${outside} » : ${why} Je vous propose **${numberWord(counted).toLocaleLowerCase("fr")} profils voisins** de votre base, à ajuster avec vous, classés à droite.`;
  }
  // A team to reinforce or to lead, and nothing of the base named: the profiles proposed are only a start.
  if (domain === generic && track.id !== "projet" && !titleOf(ctx) && rolesOfWords(ctx).length === 0) {
    return `Je ne sais pas encore quel métier de votre base fait ce travail : ${why} Je vous propose **${numberWord(counted).toLocaleLowerCase("fr")} profils voisins** pour commencer, à ajuster avec vous, classés à droite.`;
  }
  const ranked = `**${numberWord(counted)} profils** peuvent tenir ce rôle, je les ai classés à droite.`;
  const naive = targets.find((t) => t.naive);
  const asked = ctx.requested ? targets.find((t) => !t.naive && t.alias && asks(ctx, t.alias)) : undefined;
  if (ctx.requested && naive) {
    const lead = track.naiveLead?.(ctx.requested.phrase) ?? `${cap(ctx.requested.phrase)} **classique** risque de ne pas suffire`;
    return `${lead} : ${why} ${ranked}`;
  }
  if (ctx.requested && asked) return `${cap(ctx.requested.phrase)} est une bonne piste, mais pas la seule : ${why} ${ranked}`;
  if (ctx.requested) return `Avant de chercher ${ctx.requested.phrase}, regardons qui peut tenir la mission : ${why} ${ranked}`;
  return `${cap(why)} ${ranked}`;
}

function planChallenge(ctx: Ctx, domain: DomainSpec, track: TrackSpec, o: ChallengeOptions): Plan {
  const need = ctx.need;
  const groq = domain === generic ? o.groq : undefined;
  const own = groq ? groqTargets(track.id, groq) : trackTargets(ctx, track);
  const asked = domain === generic ? undefined : requestedTarget(ctx, track, own);
  const specs = asked ? [...own, asked] : own;
  const targets = withRanks(specs.map(profileOf));
  const decide = track.decide(ctx);
  const counted = specs.filter((t) => !t.naive).length;
  // The track's wording of the mission is said only when the recruiter chose it; read in a posting, it is deduced.
  const objet =
    o.extraLines?.find((l) => l.key === "objet") ??
    line("objet", "Objet", track.objet(ctx), o.how === "choice" || (o.how === "free" && domain === generic) ? "said" : "deduced");
  const trackLines = track.lines?.(ctx) ?? [];
  const domainLines = domain.firstLines?.(ctx) ?? [];
  // « Objet » right after « Poste » when a posting gives both.
  const extra = o.extraLines ?? [];
  const head = extra.findIndex((l) => l.key === "poste") + 1;
  const lines = freshLines(need, [
    ...extra.slice(0, head),
    objet,
    ...extra.slice(head),
    ctx.client ? line("client", "Client", ctx.client.value, "said") : undefined,
    ...domainLines,
    ...trackLines,
    // A team said (« il y a 3 personnes côté infra ») stays on the sheet when nothing else writes it.
    ctx.team && ![...(o.extraLines ?? []), ...domainLines, ...trackLines].some((l) => l.key === "equipe")
      ? line("equipe", "Équipe en place", ctx.team.value, "said")
      : undefined,
    ctx.missing && !trackLines.some((l) => l.key === "manque") ? line("manque", "Ce qui manque", ctx.missing.value, "said") : undefined,
    ...ctx.conditions.map((c) => line(c.key, c.label, c.value, "said", "conditions")),
    conditionsLine(ctx),
    decide.line,
  ]);
  const hypothesis =
    o.how === "reuse"
      ? `La fiche reprise ne dit pas encore qui peut tenir le poste : je pars de l’hypothèse la plus courante, **${lowerFirst(track.objet(ctx))}**, à confirmer.`
      : domain === generic && o.how !== "unknown"
      ? undefined
      : o.how === "unknown"
      ? `D’accord, je pars de l’hypothèse la plus courante : **${lowerFirst(track.objet(ctx))}**, à confirmer.`
      : o.how === "free"
        ? `C’est noté. Je pars de la piste la plus proche : **${lowerFirst(track.objet(ctx))}**, à confirmer.`
        : undefined;
  const proposed = proposedChoices(decide, ctx);
  const lead = [o.prefix, hypothesis, challengeLead(ctx, domain, track, specs, counted, groq?.why), proposed.hint]
    .filter(Boolean)
    .join(" ");
  const name = need.name ? undefined : (track.name?.(ctx) ?? domain.name(ctx));
  const experience = experienceOf(ctx, track);
  return {
    stage: "challenge",
    ...(name ? { name } : {}),
    headline: track.headline(ctx),
    lines,
    targets,
    ...(experience ? { experience } : {}),
    patch: {
      summary: track.summary(ctx),
      tasks: groq?.tasks ?? (o.tasks?.length ? o.tasks : postedTasks(ctx).length ? postedTasks(ctx) : track.tasks(ctx)),
      evolution: evolutionOf(ctx, track, targets),
      common: commonOf(ctx, track),
    },
    challenge: true,
    lead,
    questionLead: DECIDE_LEAD,
    question: decide.ask,
    choices: proposed.choices,
    topic: decide.id,
    confident: o.confident,
  };
}

/** The targets of the need, or the track's when the need has none (a thread from before). */
function currentTargets(ctx: Ctx, track: TrackSpec): TargetProfile[] {
  return ctx.need.targets.length ? ctx.need.targets : withRanks(trackTargets(ctx, track).map(profileOf));
}

function planRerank(ctx: Ctx, domain: DomainSpec, track: TrackSpec, decided: { id: string; effect: DecideEffect }, text: string): Plan {
  const need = ctx.need;
  const effect = decided.effect;
  const before = currentTargets(ctx, track);
  const targets = withRanks(applyOps(before, effect.ops));
  const last = track.last(ctx);
  const proposed = proposedChoices(last, ctx);
  const lines = freshLines(need, [...(effect.lines ?? []), ...newsLines(ctx, text), last.line]);
  const toClarify = toClarifyOf(need, effect.toClarify);
  return {
    stage: "rerank",
    headline: `${track.headline(ctx)}${effect.headlineSuffix ?? ""}`,
    lines,
    ...(sameTargets(targets, need.targets) ? {} : { targets }),
    patch: {
      summary: track.summary(ctx, decided.id),
      tasks: tasksOf(ctx, domain, track, decided.id),
      evolution: evolutionOf(ctx, track, targets, effect),
      common: commonOf(ctx, track),
      ...(toClarify ? { toClarify } : {}),
    },
    lead: [effect.reply, proposed.hint].filter(Boolean).join(" "),
    questionLead: LAST_LEAD,
    question: last.ask,
    choices: proposed.choices,
    topic: last.id,
    confident: domain !== generic,
  };
}

function planFinal(
  ctx: Ctx,
  domain: DomainSpec,
  track: TrackSpec,
  last: QuestionSpec<LastEffect>,
  decided: { id: string; effect: DecideEffect } | undefined,
  answered: { effect: LastEffect },
  text: string,
  probes?: ProbeQuestion[],
): Plan {
  const need = ctx.need;
  // « Oui, fin mars au plus tard »: the answer already gives what the effect would leave to clarify.
  const given = last.line && answered.effect.toClarify ? wordsOf(text).conditions.find((c) => c.key === last.line!.key) : undefined;
  const effect: LastEffect = given
    ? {
        ...answered.effect,
        ack: `C’est noté : **${conditionInSentence(given)}**.`,
        line: { value: given.value, provenance: "said" },
        toClarify: undefined,
      }
    : answered.effect;
  const targets = withRanks(applyOps(currentTargets(ctx, track), effect.ops));
  const answerLine = last.line && effect.line ? { ...last.line, value: effect.line.value, provenance: effect.line.provenance } : undefined;
  const lines = freshLines(need, [answerLine, ...(effect.lines ?? []), ...newsLines(ctx, text)]);
  const toClarify = toClarifyOf(need, decided?.effect.toClarify, effect.toClarify);
  const final: Plan = {
    stage: "final",
    lines,
    ...(sameTargets(targets, need.targets) ? {} : { targets }),
    patch: {
      summary: track.summary(ctx, decided?.id),
      tasks: tasksOf(ctx, domain, track, decided?.id),
      evolution: evolutionOf(ctx, track, targets, decided?.effect, effect),
      common: commonOf(ctx, track, effect),
      ...(toClarify ? { toClarify } : {}),
    },
    lead: `${effect.ack}\n\nJ’ai complété la fiche : ce que la personne devra faire, comment le besoin a évolué et ce qui est commun aux profils.`,
    topic: "final",
    complete: true,
    confident: domain !== generic,
  };
  // Then the mission itself (probe.ts), then the search criteria (criteria.ts).
  return withProbe(final, ctx, targets, probes);
}

/**
 * Qualifies the mission at the end of `plan` (the need just completed), before the criteria: its first
 * question replaces the one of the criteria. No profile kept, or nothing to ask: the criteria at once.
 */
function withProbe(plan: Plan, ctx: Ctx, targets: TargetProfile[], probes?: ProbeQuestion[]): Plan {
  if (!targets.some((t) => t.checked) || ctx.need.probe) return withCriteria(plan, ctx, targets);
  const started = startProbe(needAfter(ctx.need, plan), ctx.said, plan.lead, probes);
  if (!started) return withCriteria(plan, ctx, targets);
  return {
    ...plan,
    lines: [...plan.lines, ...started.lines],
    patch: { ...plan.patch, ...started.patch },
    lead: started.lead,
    question: started.question,
    questionLead: undefined,
    choices: started.choices,
    topic: started.topic,
  };
}

/** The need as it will be once `plan` is played (for the criteria to read what it just wrote). */
function needAfter(need: Need, plan: Plan): Need {
  const lines = [...need.lines];
  for (const l of plan.lines) {
    const at = lines.findIndex((x) => x.key === l.key);
    const full = { ...l, section: l.section ?? "mission" };
    if (at >= 0) lines[at] = full;
    else lines.push(full);
  }
  return { ...need, ...plan.patch, lines, targets: plan.targets ?? need.targets, ...(plan.experience ? { experience: plan.experience } : {}) };
}

/**
 * Starts the qualification of the criteria at the end of `plan` (the need just completed, or a need
 * taken over and confirmed): its question replaces the invitation to validate.
 */
function withCriteria(plan: Plan, ctx: Ctx, targets: TargetProfile[]): Plan {
  if (!targets.some((t) => t.checked)) return { ...plan, lead: `${plan.lead} ${validateLine(targets)}`.trim() };
  const started = startCriteria(needAfter(ctx.need, plan), ctx.said, plan.lead, validateLine(targets), ctx.readings, ctx.own);
  return {
    ...plan,
    patch: { ...plan.patch, ...started.patch },
    lead: started.lead,
    question: started.question,
    questionLead: undefined,
    choices: started.choices,
    topic: started.topic,
  };
}

interface InfoQuestion {
  kind: "mission" | "decide" | "last";
  ask: string;
  choices: string[];
  topic: string;
}

/** The information of a message that did not answer: in the sheet, then the question again. */
function planInfo(ctx: Ctx, domain: DomainSpec, track: TrackSpec | undefined, q: InfoQuestion, decided: { id: string; effect: DecideEffect } | undefined, text: string): Plan {
  const need = ctx.need;
  const drafts: (LineDraft | undefined)[] = [];
  if (track) {
    const objet = track.objet(ctx);
    // An Objet deduced (read in a posting, a hypothesis) stays « déduit » until the recruiter says it.
    const was = need.lines.find((l) => l.key === "objet")?.provenance;
    drafts.push(line("objet", "Objet", objet, was === "deduced" ? "deduced" : "said"), ...(track.lines?.(ctx) ?? []));
    // A team said beside the answer (« il y a 3 personnes côté infra ») when the track has no line for it.
    if (ctx.team && !drafts.some((l) => l?.key === "equipe")) drafts.push(line("equipe", "Équipe en place", ctx.team.value, "said"));
  } else {
    drafts.push(...(domain.firstLines?.(ctx) ?? []));
    if (ctx.team) drafts.push(line("equipe", "Équipe en place", ctx.team.value, "said"));
    if (ctx.client) drafts.push(line("client", "Client", ctx.client.value, "said"));
  }
  const gap = need.lines.find((l) => l.key === "manque");
  if (ctx.missing && !drafts.some((l) => l?.key === "manque") && gap?.provenance !== "deduced") drafts.push(line("manque", "Ce qui manque", ctx.missing.value, "said"));
  drafts.push(...newsLines(ctx, text));
  const experience = track && wordsOf(text).years ? experienceOf(ctx, track) : undefined;
  const headline = track ? `${track.headline(ctx)}${decided?.effect.headlineSuffix ?? ""}` : domain.draftHeadline(ctx);
  const lead =
    q.kind === "mission"
      ? "C’est noté, je l’ai ajouté à la fiche. Il me manque encore l’essentiel :"
      : q.kind === "decide"
        ? "C’est noté, j’ai complété la fiche. Pour l’ordre des profils, il me manque encore une réponse :"
        : "C’est noté, j’ai complété la fiche. Il me reste un dernier point :";
  return {
    stage: "reask",
    ...(headline !== need.headline ? { headline } : {}),
    lines: freshLines(need, drafts),
    ...(experience ? { experience } : {}),
    ...(track
      ? {
          patch: {
            summary: track.summary(ctx, decided?.id),
            tasks: tasksOf(ctx, domain, track, decided?.id),
            evolution: evolutionOf(ctx, track, need.targets, decided?.effect),
            common: commonOf(ctx, track),
          },
        }
      : {}),
    lead,
    question: q.ask,
    choices: q.choices,
    topic: q.topic,
    confident: domain !== generic,
  };
}

function planReask<E>(q: QuestionSpec<E>, text: string, decide: boolean, confident: boolean, reading?: MessageReading): Plan {
  const lead = isQuestion(text) || reading?.asks
    ? (q.why ?? "Votre réponse change l’ordre des profils.")
    : decide
      ? "Je reprends ma question : elle décide de l’ordre des profils."
      : "Je reprends ma question : c’est le dernier point qui change la recherche.";
  return {
    stage: "reask",
    lines: [],
    lead: `${lead} ${UNKNOWN_HINT}`,
    question: q.ask,
    choices: labels(q),
    topic: q.id,
    confident,
  };
}

// ---------- After the need is complete, and for a need taken over ----------

const NO_CHANGE = /\b(rien( de plus| ne change| a (ajouter|changer)|$)|pareil|identique|aucun changement|meme chose|tel quel|telle quelle|comme avant|ne change pas|c'est tout|ca me va|ca me convient|parfait|on valide|valide)\b/;
/** A short agreement (« C’est bon pour moi », « Oui, ça me convient »): nothing to add to the sheet. */
const AGREES =
  /^(oui|ok|okay|d'accord|parfait|tres bien|super|top|nickel|exact|exactement|valide|confirme|c'est (bon|ca|correct|juste|parfait|ok|valide|confirme)|tout est (bon|ok|juste|correct)|ca (me va|me convient|marche|roule)|(je|on) (confirme|valide|garde (tout|ca))|on part (la-dessus|la dessus|sur ca))\b/;
const BUT = /\b(mais|sauf|par contre|en revanche|cependant|toutefois|plutot|pas (tout a fait|d'accord|vraiment|exactement|du tout|tout|bon|correct|juste|ca))\b/;

/** Nothing changes: « rien de plus », « tel quel », or a short agreement without a « mais ». */
function keeps(text: string): boolean {
  const t = norm(text);
  return NO_CHANGE.test(t) || (AGREES.test(t) && !BUT.test(t) && words(text) <= 10);
}

/** The target profile a message names: by its title, its title before the comma or one of its roles (the longest name wins). */
function namedTarget(need: Need, text: string): TargetProfile | undefined {
  const hay = ` ${plainName(text)} `;
  let best: { t: TargetProfile; length: number } | undefined;
  for (const t of need.targets) {
    for (const name of [t.title, t.title.split(",")[0], ...(t.query?.roles ?? [])]) {
      const needle = plainName(name);
      if (needle.length > 1 && hay.includes(` ${needle} `) && (!best || needle.length > best.length)) best = { t, length: needle.length };
    }
  }
  return best?.t;
}

/** A question about one of the target profiles: what it brings, what to watch. */
function aboutTarget(need: Need, text: string): string | undefined {
  const t = namedTarget(need, text);
  if (!t) return undefined;
  const risk = lowerFirst(t.risk.replace(/^risques?\s*:\s*/iu, "").replace(/\.$/, ""));
  const choose = "Vous pouvez le cocher ou le décocher à droite.";
  if (t.tag?.kind === "discouraged") return `Je déconseille le profil **${t.title}** : ${risk}. ${choose}`;
  if (t.tag?.kind === "planB") {
    const brings = /titre demandé/i.test(t.pitch) ? "" : `, ${lowerFirst(t.pitch.replace(/\.$/, ""))}`;
    return `J’ai mis le profil **${t.title}** en plan B : ${FIT_LABEL[t.fit].toLocaleLowerCase("fr")} pour cette mission${brings}, mais ${risk}. ${choose}`;
  }
  const pitch = /titre demandé/i.test(t.pitch) ? "" : ` : ${lowerFirst(t.pitch.replace(/\.$/, ""))}`;
  return `Le profil **${t.title}** est ${FIT_LABEL[t.fit].toLocaleLowerCase("fr")} pour cette mission${pitch}. Point de vigilance : ${risk}. ${choose}`;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** At the start of the text or of a sentence. */
function sentenceStart(text: string, at: number): boolean {
  return at === 0 || /[.!?]\s*$/.test(text.slice(0, at));
}

/** « Sur site à Lyon, télétravail le vendredi » → « Lyon »; a « Localisation » line is the city itself. */
function cityOfLine(value: string): string | undefined {
  return cityIn(value) ?? cityIn(`à ${value.trim()}`);
}

/** `from` replaced by `to` where the text says it (a place keeps its capital). */
function swapIn(text: string | undefined, from: string, to: string, proper: boolean): string | undefined {
  if (!text || !from.trim() || norm(from) === norm(to)) return text;
  return text.replace(new RegExp(`(?<![\\p{L}])${escapeRe(from.trim())}(?![\\p{L}])`, "giu"), (_m, at: number) =>
    sentenceStart(text, at) ? cap(to) : proper ? to : lowerFirst(to),
  );
}

/** « Studio Hirondelle cherche… de Studio Hirondelle » → « Une banque cherche… d’une banque ». */
function swapClient(text: string | undefined, from: string, to: ClientInfo): string | undefined {
  if (!text || !from.trim()) return text;
  return text.replace(new RegExp(`(\\bde\\s+|\\bd['’]\\s*)?(?<![\\p{L}])${escapeRe(from.trim())}(?![\\p{L}])`, "giu"), (_m, of: string | undefined, at: number) =>
    of ? to.of : sentenceStart(text, at) ? to.value : to.inSentence,
  );
}

/**
 * A new place replaces the city of the line that gave it (« Sur site à Lyon, … » → « … à Lille, … »,
 * « Localisation · Lyon » → « Lille »), instead of a second place beside it. Changes `drafts`.
 */
function movePlace(need: Need, drafts: LineDraft[]): { place?: LineDraft; oldCity?: string } {
  const place = drafts.find((l) => l.key === "lieu" && l.provenance === "said");
  const placed = place && need.lines.find((l) => ["rythme", "dureeLieu", "location"].includes(l.key) && l.provenance !== "unclear" && cityOfLine(l.value));
  const oldCity = placed ? cityOfLine(placed.value) : undefined;
  if (!place || !placed || !oldCity || norm(oldCity) === norm(place.value)) return {};
  drafts.splice(drafts.indexOf(place), 1, { ...placed, value: swapIn(placed.value, oldCity, place.value, true)!, provenance: "said" });
  return { place, oldCity };
}

/** « Mission migration Snowflake · Studio Hirondelle (reprise) » without its former client. */
function nameWithout(name: string | undefined, client: string): string | undefined {
  if (!name) return name;
  const bare = name.replace(new RegExp(`\\s*·\\s*${escapeRe(client.trim())}(?![\\p{L}])`, "iu"), "");
  return bare.trim() ? bare : name;
}

function planAdjust(ctx: Ctx, text: string, stage: "confirm" | "refine"): Plan {
  const need = ctx.need;
  const w = wordsOf(text);
  const drafts: LineDraft[] = [];
  const acks: string[] = [];
  if (w.client && !need.lines.some((l) => l.key === "client" && norm(l.value) === norm(w.client!.value))) {
    drafts.push(line("client", "Client", w.client.value, "said"));
    acks.push(w.client.inSentence);
  }
  for (const l of conditionLines(need, text)) {
    drafts.push(l);
    if (l.provenance === "said") acks.push(conditionInSentence(l));
  }
  const { place, oldCity } = movePlace(need, drafts);
  for (const t of w.tech) {
    const key = `tech:${slug(t)}`;
    if (need.lines.some((l) => l.key === key && l.provenance === "said")) continue;
    drafts.push(line(key, t, "Demandé par vous", "said"));
    acks.push(t);
  }
  if (w.languages.length) {
    drafts.push(line("langues", "Langues", mergeLanguages(saidLanguages(need), w.languages), "said"));
    acks.push(...w.languages.map(lowerFirst));
  }
  const yearsSaid = w.conditions.find((c) => c.key === "experience");
  const experience: ExperienceRange | undefined =
    w.years && yearsSaid && (!need.experience || need.experience.byAssistant)
      ? { min: Math.min(w.years.min, 20), max: Math.min(Math.max(w.years.max, w.years.min), 20), byAssistant: true, note: `Vous avez demandé ${lowerFirst(yearsSaid.value)} : je l’ai repris.` }
      : undefined;

  // « Commun aux N profils »: languages added, « Durée et lieu à préciser » brought up to date.
  let common: CommonPoint[] | undefined;
  const newClient = drafts.some((l) => l.key === "client");
  if (need.common.length && (w.languages.length || newClient || drafts.some((l) => l.section === "conditions"))) {
    const merged = { ...ctx, need: { ...need, lines: [...need.lines.filter((l) => !drafts.some((d) => d.key === l.key)), ...drafts.map((d) => ({ ...d, section: d.section ?? "mission" }))] } } as Ctx;
    // A language said replaces the default one (« Anglais professionnel », a plus).
    const kept = need.common.filter(
      (p) =>
        !(p.kind === "toClarify" && /dur[ée]e|lieu/i.test(p.text)) &&
        !(w.languages.length && p.kind === "appreciated" && /^(anglais|allemand|espagnol|italien|n[ée]erlandais)\b/i.test(p.text)),
    );
    const langs = w.languages.filter((l) => !kept.some((p) => norm(p.text) === norm(l))).map((text) => ({ text }));
    // A new client brings its sector (« Secteur assurance · apprécié » instead of banque).
    const sector = newClient ? w.client?.sector : undefined;
    const points = kept
      .filter((p) => p.kind !== "toClarify")
      .flatMap((p): CommonPoint[] =>
        newClient && /^secteur\s/i.test(p.text) ? (sector ? [{ text: `Secteur ${sector} · apprécié`, kind: "appreciated" }] : []) : [p],
      );
    if (sector && !points.some((p) => /^secteur\s/i.test(p.text))) points.push({ text: `Secteur ${sector} · apprécié`, kind: "appreciated" });
    common = [...points, ...langs, ...kept.filter((p) => p.kind === "toClarify"), ...conditionsToClarify(merged)];
  }

  // What the need said with the old client, place or duration (headline, summary, name) now says the new one.
  const oldClient = need.lines.find((l) => l.key === "client")?.value ?? need.client;
  const clientNow = newClient && w.client && oldClient && norm(oldClient) !== norm(w.client.value) ? w.client : undefined;
  const swaps: [string, string, boolean][] = [];
  if (oldCity && place) swaps.push([oldCity, place.value, true]);
  for (const d of drafts) {
    const old = need.lines.find((l) => l.key === d.key && (d.key === "duree" || d.key === "echeance" || d.key === "demarrage"));
    if (old && old.provenance !== "unclear") swaps.push([old.value, d.value, false]);
  }
  const rewrite = (s: string | undefined) => {
    let out = clientNow ? swapClient(s, oldClient!, clientNow) : s;
    for (const [from, to, proper] of swaps) out = swapIn(out, from, to, proper);
    return out;
  };
  const headline = rewrite(need.headline);
  const summary = rewrite(need.summary);
  const name = clientNow ? nameWithout(need.name, oldClient!) : undefined;
  const patch = {
    ...(common ? { common } : {}),
    ...(summary !== need.summary ? { summary } : {}),
    ...(clientNow ? { client: clientNow.value } : {}),
  };

  const lines = freshLines(need, drafts);
  const intro = stage === "confirm" ? (need.origin === "meeting" ? "Le reste vient de la réunion de cadrage." : "Le reste du besoin repris tient toujours.") : "";
  let lead: string;
  if (acks.length || experience) {
    lead = `C’est noté : **${joinFr(acks.length ? acks : [experienceLabel(experience)!])}**. ${intro} ${validateLine(need.targets)}`;
  } else if (isQuestion(text)) {
    lead = `${aboutTarget(need, text) ?? "Je ne sais pas répondre à cette question dans cette version de démonstration."} ${validateLine(need.targets)}`;
  } else if (isFiller(text) || isUnknown(text) || keeps(text)) {
    const kept = stage === "confirm" ? (need.origin === "meeting" ? "le besoin de la réunion de cadrage" : "le besoin repris") : "le besoin";
    const hello = isFiller(text) ? greeting(text) : undefined;
    lead = hello ? `${hello} ${cap(kept)} est à droite. ${validateLine(need.targets)}` : `D’accord, je garde ${kept} tel quel. ${validateLine(need.targets)}`;
  } else {
    // Kept exactly as typed (REC-212), for the recruiter and for the client.
    lines.push(line(`precision:${need.lines.filter((l) => l.key.startsWith("precision:")).length + 1}`, "Précision", text.trim(), "said"));
    lead = `C’est noté, je l’ajoute à la fiche tel quel. ${intro} ${validateLine(need.targets)}`;
  }
  return {
    stage,
    ...(name && name !== need.name ? { name } : {}),
    ...(headline && headline !== need.headline ? { headline } : {}),
    lines,
    ...(experience ? { experience } : {}),
    ...(Object.keys(patch).length ? { patch } : {}),
    lead: `${lead.replace(/\s+/g, " ").trim()}${stage === "confirm" ? " Ou dites-moi ce qui change encore." : ""}`,
    topic: "final",
    confident: acks.length > 0 || !!experience || keeps(text) || isFiller(text) || isUnknown(text),
  };
}

// ---------- First message ----------

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** The domain a reading names (its id), when the planner knows it. */
function domainOfReading(reading?: MessageReading): DomainSpec | undefined {
  const id = reading?.domain;
  return id ? ALL_DOMAINS.find((d) => d.id === id) : undefined;
}

/** The mission choice a reading names, in the given domain. */
function readChoice(domain: DomainSpec, reading?: MessageReading): MissionChoice | undefined {
  const a = reading?.answer;
  return a ? domain.mission.choices.find((c) => norm(c.label) === norm(a)) : undefined;
}

function planFirst(ctx: Ctx, text: string, reading?: MessageReading): Plan {
  const need = ctx.need;
  // A model read the message: it says whether it is a posting pasted as is (a long, chatty brief is not).
  const posting = need.origin === "jobPosting" || (reading?.posting !== undefined ? reading.posting && looksLikePosting(text) : looksLikePosting(text));
  if (posting) {
    const domain = domainOfReading(reading) ?? detectDomain([text]);
    const extra = postingLines(ctx, text);
    const tasks = postingTasks(text);
    const choice = readChoice(domain ?? generic, reading) ?? choiceIn(domain ?? generic, text);
    // The posting says the mission (« Mission : piloter la refonte… »): straight to the challenge.
    const said = postingMission(text);
    const track = choice ? trackById(domain ?? generic, choice.track) : said ? fallbackTrack(domain ?? generic) : undefined;
    const plan =
      track && (domain || said)
        ? planChallenge(ctx, domain ?? generic, track, { how: "posting", extraLines: extra, tasks, confident: !!domain })
        : planMission(ctx, domain ?? generic, { extraLines: extra, confident: !!domain });
    // « J’en ai tiré N éléments »: the lines this reply writes, said or deduced.
    const n = plan.lines.filter((l) => l.provenance === "said" || l.provenance === "deduced").length;
    if (!n) return plan;
    const count = n === 1 ? "un élément" : `${numberWord(n).toLocaleLowerCase("fr")} éléments`;
    return { ...plan, lead: `J’ai lu la fiche de poste et j’en ai tiré **${count}**, à droite. ${plan.lead}` };
  }
  const domain = domainOfReading(reading) ?? detectDomain([text]);
  const prefix = [greeting(text), conditionsAck(text)].filter(Boolean).join(" ") || undefined;
  // The mission said at once (read by a model, or a long message that names it): straight to the challenge.
  const read = domain && readChoice(domain, reading);
  if (domain && (read || words(text) >= 20)) {
    const choice = read ?? choiceIn(domain, text);
    const track = choice && trackById(domain, choice.track);
    if (track) return planChallenge(ctx, domain, track, { how: "choice", prefix, confident: true });
  }
  return planMission(ctx, domain ?? generic, { prefix, confident: !!domain });
}

/**
 * A reused fiche without target profiles (a CDI of the base, 01·0 « Reprendre »): its lines are
 * kept and the challenge comes at once, from its « Poste » and its words, instead of asking the
 * mission again as if nothing was known. A mission choice typed now is taken; otherwise the most
 * common mission of the domain, deduced and to confirm.
 */
function planReuse(ctx: Ctx, text: string): Plan {
  const domain = detectDomain([ctx.all]) ?? generic;
  const r = resolveMission(domain, text, 2);
  const chosen = r.kind === "track" && r.how === "choice" ? r : undefined;
  const d = chosen?.domain ?? (r.kind === "switch" ? r.domain : domain);
  const track = chosen?.track ?? fallbackTrack(d);
  const objet = ctx.need.lines.find((l) => l.key === "objet" && l.provenance === "said");
  const said = newsLines(ctx, text);
  // « à Lille » replaces the « Localisation » of the fiche instead of a second place.
  const moved = movePlace(ctx.need, said).place ? { ...ctx, conditions: ctx.conditions.filter((c) => c.key !== "lieu") } : ctx;
  return planChallenge(chosen?.typed ? { ...moved, missionAnswer: text } : moved, d, track, {
    how: chosen ? "choice" : "reuse",
    prefix: conditionsAck(text),
    extraLines: [...(objet ? [objet] : []), ...said],
    confident: d !== generic,
  });
}

/** « Bonjour » at the start of the conversation is answered in kind. */
function greeting(text: string): string | undefined {
  const t = norm(text);
  if (!/^(bonjour|bonsoir|salut|hello|coucou)\b/.test(t)) return undefined;
  return t.startsWith("bonsoir") ? "Bonsoir !" : "Bonjour !";
}

// ---------- Entry point ----------

/** The next exchange of the scoping conversation of 01. */
export function planExchange(input: ExchangeInput): Plan {
  const need = input.need ?? emptyNeed();
  const r = input.reading;
  const planned = planTurn(input);
  // A contract the patterns saw in passing (« le DAF fait l’intérim RH ») is dropped when the model,
  // which read the whole message, found none.
  const first = !input.history.some((m) => m.role === "assistant" && m.kind === "reply");
  const plan =
    first && r && !r.criteria?.contract && planned.lines.some((l) => l.key === "contrat" && !need.lines.some((n) => n.key === "contrat"))
      ? { ...planned, lines: planned.lines.filter((l) => l.key !== "contrat") }
      : planned;
  // The start date and the budget, read by a model when the code's patterns miss them (« le 5 janvier »).
  const extra = freshLines(need, [
    r?.start && !plan.lines.some((l) => l.key === "demarrage") ? line("demarrage", "Démarrage", r.start, "said", "conditions") : undefined,
    r?.budget && !plan.lines.some((l) => l.key === "budget") ? line("budget", "Budget", r.budget, "said", "conditions") : undefined,
    ...vagueLines(need, r),
  ]);
  const withExtra = extra.length ? { ...plan, lines: [...plan.lines, ...extra] } : plan;
  const engaged = plan.complete ? freshLines(need, commitmentLines(need, withExtra.lines)) : [];
  return engaged.length ? { ...withExtra, lines: [...withExtra.lines, ...engaged] } : withExtra;
}

// ---------- The Mom Test (Rob Fitzpatrick) ----------
// What the client really needs shows in facts and commitments, not in qualities and wishes. A quality
// said without an example (« autonome ») goes to the sheet with the concrete question to ask the
// client, never as a criterion; at the end of the mission, the commitments not given (the budget,
// the start, who decides) go to the sheet as questions too.

/** « autonome » read in the message → « « autonome » · à éclaircir : Sur quelle décision… ? ». */
function vagueLines(need: Need, r: ExchangeInput["reading"]): LineDraft[] {
  return (r?.vague ?? [])
    .filter((v) => !need.lines.some((l) => l.key === `flou:${norm(v.said)}`))
    .map((v) => line(`flou:${norm(v.said)}`, `« ${v.said} »`, `Dit sans exemple. À demander au client : ${v.ask}`, "unclear"));
}

/** The commitments the mission does not say yet: money, time and the decision, asked of the client. */
function commitmentLines(need: Need, planned: LineDraft[]): LineDraft[] {
  const has = (key: string) => need.lines.some((l) => l.key === key) || planned.some((l) => l.key === key);
  return [
    has("budget") ? undefined : line("budget", "Budget", "Pas encore donné. À demander au client : le budget est-il validé, et par qui ?", "unclear", "conditions"),
    has("demarrage") ? undefined : line("demarrage", "Démarrage", "Pas encore donné. À demander au client : la date est-elle ferme, et qu’est-ce qui la fixe ?", "unclear", "conditions"),
    has("decideur") ? undefined : line("decideur", "Décision", "À demander au client : qui choisit parmi les profils proposés, et quel temps cette personne donne-t-elle aux entretiens ?", "unclear", "conditions"),
  ].filter((l): l is LineDraft => !!l);
}

function planTurn(input: ExchangeInput): Plan {
  const need = input.need ?? emptyNeed();
  const text = input.text;
  const turns = turnsOf(input.history, text);
  const said = [...turns.map((t) => t.user), text];
  const reading = input.reading;
  const s = replay(turns, need);
  const ctx: Ctx = { ...ctxOf(said, need, s.missionAnswer), readings: [...turns.map((t) => t.reading), reading], own: input.own };
  const p = s.pending;

  // The mission is being qualified (probe.ts): the message answers it; at its end, the criteria.
  if (probeActive(need)) {
    const { plan, done } = planProbe(need, text, reading, input.probes);
    if (!done) return plan;
    return withCriteria(plan, ctx, need.targets);
  }

  // The search criteria are being qualified (criteria.ts): the message answers them.
  if (criteriaActive(need)) {
    // The conditions said meanwhile (« 6 mois à Lyon ») are also written in the mission, as before.
    const plan = planCriteria(need, text, validateLine(need.targets), reading, input.own);
    return { ...plan, lines: [...plan.lines, ...freshLines(need, conditionLines(need, text))] };
  }

  // A need taken over (01·0 « Reprendre », 01e réunion): the first exchange confirms or adjusts it,
  // then the criteria are qualified as for a need built here.
  if (!p && need.targets.length > 0) {
    const confirmed = planAdjust(ctx, text, "confirm");
    if (need.criteria) return confirmed;
    const lead = confirmed.lead.replace(validateLine(need.targets), "").replace(" Ou dites-moi ce qui change encore.", "").replace(/\s+/g, " ").trim();
    return withCriteria({ ...confirmed, lead }, ctx, confirmed.targets ?? need.targets);
  }
  if (!p && need.origin === "reuse" && need.lines.some((l) => l.provenance === "said")) return planReuse(ctx, text);
  if (!p) return planFirst(ctx, text, reading);

  // The recruiter says the track is wrong (« non, c’est un poste RH ») : the mission of the right domain, again.
  const moved = domainOfReading(reading);
  const current = p.kind === "mission" || p.kind === "decide" || p.kind === "last" ? p.domain : s.domain;
  if (moved && moved !== current && moved !== generic && !readChoice(current ?? generic, reading)) {
    const choice = readChoice(moved, reading);
    const track = choice && trackById(moved, choice.track);
    const restart = "Pardon, mauvaise piste de ma part : je reprends.";
    if (track) return { ...planChallenge(ctx, moved, track, { how: "choice", prefix: restart, confident: true }) };
    return { ...planMission(ctx, moved, { prefix: restart, confident: true }), targets: [] };
  }

  if (p.kind === "mission" || (p.kind === "other" && p.asked && !s.track && need.targets.length === 0)) {
    const domain = p.kind === "mission" ? p.domain : (s.domain ?? detectDomain(said) ?? generic);
    const r = resolveMission(domain, text, s.asked, reading);
    if (r.kind === "reask") return planMission(ctx, domain, { reask: isQuestion(text) || reading?.asks ? "why" : "again", confident: domain !== generic });
    if (r.kind === "switch") return planMission(ctx, r.domain, { prefix: "C’est noté.", confident: true });
    if (infoOnly(r, text, s.asked, reading)) {
      const m = domain.mission;
      return planInfo(ctx, domain, undefined, { kind: "mission", ask: m.ask, choices: m.choices.map((c) => c.label), topic: `${domain.id}.mission` }, undefined, text);
    }
    const mctx = r.typed ? { ...ctx, missionAnswer: text } : ctx;
    return planChallenge(mctx, r.domain, r.track, { how: r.how, groq: input.groq, confident: r.domain !== generic && p.kind === "mission" });
  }

  if (p.kind === "decide") {
    const q = p.track.decide(asAsked(ctx));
    const r = resolveAnswer(q, text, s.asked, withGiven(q, text, asAsked(ctx), reading));
    if (r.kind === "reask") return planReask(q, text, true, p.domain !== generic, reading);
    if (infoOnly(r, text, s.asked, reading)) return planInfo(ctx, p.domain, p.track, { kind: "decide", ask: q.ask, choices: labels(q), topic: q.id }, undefined, text);
    return planRerank(ctx, p.domain, p.track, r, text);
  }

  if (p.kind === "last") {
    const then = asAsked(ctx);
    const q = p.track.last(then);
    const r = resolveAnswer(q, text, s.asked, withGiven(q, text, then, reading));
    if (r.kind === "reask") return planReask(q, text, false, p.domain !== generic, reading);
    const decided = s.decided;
    if (infoOnly(r, text, s.asked, reading)) return planInfo(ctx, p.domain, p.track, { kind: "last", ask: q.ask, choices: labels(q), topic: q.id }, decided, text);
    return planFinal(ctx, p.domain, p.track, q, decided, r, text, input.probes);
  }

  // After the need is complete, or a thread the catalogue does not follow.
  if (need.targets.length === 0) {
    const domain = s.domain ?? detectDomain(said) ?? generic;
    return planMission(ctx, domain, { prefix: conditionsAck(text), confident: false });
  }
  const adjusted = planAdjust(ctx, text, "refine");
  return { ...adjusted, confident: p.kind === "final" && adjusted.confident };
}

/** What each domain is about, for the reading of an answer that describes another mission. */
const DOMAIN_ABOUT: Record<string, string> = {
  migration: "piloter ou mener une migration vers le cloud (données, applications, infrastructure)",
  dataLead: "prendre la tête d’une équipe data (lead, head of data)",
  daf: "structurer la fonction finance (DAF, RAF, clôtures, consolidation)",
  controle: "du contrôle de gestion (contrôleur de gestion, coûts, budget)",
  hr: "les ressources humaines (RRH, HRBP, relations sociales)",
  sales: "développer les ventes (commercial, business developer, account manager)",
  delivery: "renforcer ou faire livrer une équipe de développement logiciel (développeurs web ou mobile, chef de projet, scrum master)",
  product: "porter la vision d’un produit numérique (product manager, product owner ; pas un développeur)",
  generic: "une mission hors de ces domaines",
};

/**
 * What the last finished reply asked, for the reading of the new message (converse.ts): the question,
 * every answer the planner knows for it, and why it is asked.
 */
export function pendingOf(input: ExchangeInput): PendingQuestion {
  const need = input.need ?? emptyNeed();
  if (probeActive(need)) return probePending(need);
  if (criteriaActive(need)) return criteriaPending(need);
  const turns = turnsOf(input.history, input.text);
  const s = replay(turns, need);
  const p = s.pending;
  const domains = ALL_DOMAINS.filter((d) => d !== generic).map((d) => ({ id: d.id, about: DOMAIN_ABOUT[d.id] ?? d.id }));
  if (!p) {
    if (need.targets.length > 0) return { kind: "done", choices: [] };
    // The first message: its domain, and its mission when it says one (the labels of every domain).
    return { kind: "first", choices: [...new Set(ALL_DOMAINS.flatMap((d) => d.mission.choices.map((c) => c.label)))], domains };
  }
  const said = [...turns.map((t) => t.user), input.text];
  const ctx = asAsked(ctxOf(said, need, s.missionAnswer));
  if (p.kind === "mission" || (p.kind === "other" && p.asked && !s.track && need.targets.length === 0)) {
    const domain = p.kind === "mission" ? p.domain : (s.domain ?? detectDomain(said) ?? generic);
    const others = ALL_DOMAINS.filter((d) => d !== domain).flatMap((d) => d.mission.choices.map((c) => ({ label: c.label, about: `${DOMAIN_ABOUT[d.id] ?? d.id}, « ${d.mission.ask} »` })));
    return { kind: "mission", ask: domain.mission.ask, choices: domain.mission.choices.map((c) => c.label), others, domains, domain: domain.id };
  }
  if (p.kind === "decide" || p.kind === "last") {
    const q = p.kind === "decide" ? p.track.decide(ctx) : p.track.last(ctx);
    return { kind: p.kind, ask: q.ask, choices: q.answers.filter((a) => !a.unknown).map((a) => a.label), domains, domain: p.domain.id, ...(q.why ? { why: q.why } : {}) };
  }
  return { kind: "done", choices: [] };
}

/** The track a need follows (for the Groq prompt and the tests): its domain and track ids. */
export function trackOfNeed(need: Need): { domain: string; track: string } | undefined {
  const ctx = ctxOf([""], need);
  const found = trackOfTargets(need.targets, ctx);
  return found ? { domain: found.domain.id, track: found.track.id } : undefined;
}
