// Speedway 00 · Accueil (ma journée): every sentence and figure of the home screen, derived from
// the campaign store and the pipeline (and, for « Recrutements du trimestre », from the Speedway
// base when it runs). Pure functions of (data, now); the components only lay them out.
// Reference: .reference/speedway/dc/17-00-Accueil-ma-journee.dc.html

import { filledCount, firstName, isApproached, selectedCandidates } from "../../../packages/socle/domaine/data/campaign";
import { FIELDS } from "../../../packages/socle/domaine/data/fields";
import { understoodCount } from "../../../modules/scoping/domaine/data/need";
import { stageOf, type PipelineState } from "../../../packages/socle/web/data/pipeline";
import type { CandidateRef, Interview, Offer, Relation, SlotProposal } from "../../../packages/socle/domaine/data/pipeline/types";
import { fullName, member, type TeamMember } from "../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../packages/socle/domaine/data/types";
import type { BaseCampaignRow, Stats } from "../../../modules/sourcing/domaine/base/types";
import { dayDiff, formatDayLong, formatDayMonthShort, formatTime, formatTimeShort, nextFollowUp } from "../../../packages/socle/domaine/dates";
import { dayMonthOrdinal, formatNumber, plural } from "../../../packages/socle/domaine/transverse/text";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** `Campaign.ownerId` is absent on the recruiter's own campaigns (types.ts: « Pierre when absent »). */
const DEFAULT_OWNER = "pierre";
/** A journey has three interviews (journey.ts). */
const ROUNDS = 3;

const WEEKDAY = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });

// ---------- Time ----------

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Calendar days (daylight saving time safe). */
function addDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Monday 00:00 of the week of `ts`. */
export function mondayOf(ts: number): number {
  const d = new Date(startOfDay(ts));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** The weeks of the mini-charts: the 7 complete weeks before this one, then this one (Mondays). */
export function chartWeeks(now: number): number[] {
  const monday = mondayOf(now);
  return Array.from({ length: 8 }, (_, i) => addDays(monday, (i - 7) * 7));
}

function within(ts: number | undefined, from: number, to: number): ts is number {
  return ts !== undefined && ts >= from && ts < to;
}

/** Header kicker: « jeudi 3 décembre · 13 h 35 » (capitals by CSS, so that it is not spelled out). */
export function clockLabel(now: number): string {
  return `${formatDayLong(now)} · ${formatTime(now)}`;
}

/**
 * When something happened, in words: « il y a 25 min », « ce matin », « hier », « mardi »,
 * « le 2 octobre » (Speedway spec §5.4).
 */
export function activityWhen(ts: number, now: number): string {
  const diff = dayDiff(ts, now);
  if (diff === 0) {
    // `now` is floored to the minute: what happened in the current minute is not in the future.
    if (ts > now) return ts - now < MIN ? "à l’instant" : `aujourd’hui ${formatTimeShort(ts)}`;
    const min = Math.floor((now - ts) / MIN);
    if (min < 1) return "à l’instant";
    if (min < 60) return `il y a ${min} min`;
    const h = new Date(ts).getHours();
    return h < 12 ? "ce matin" : h < 18 ? "cet après-midi" : "ce soir";
  }
  if (diff === -1) return "hier";
  if (diff === 1) return "demain";
  if (Math.abs(diff) < 7) return WEEKDAY.format(ts);
  const sameYear = new Date(ts).getFullYear() === new Date(now).getFullYear();
  return `le ${dayMonthOrdinal(ts)}${sameYear ? "" : ` ${new Date(ts).getFullYear()}`}`;
}

/** « aujourd’hui », « demain », « hier », « vendredi », « le 12 décembre ». */
function dayWord(ts: number, now: number): string {
  const diff = dayDiff(ts, now);
  if (diff === 0) return "aujourd’hui";
  if (diff === 1) return "demain";
  if (diff === -1) return "hier";
  if (diff > 1 && diff < 7) return WEEKDAY.format(ts);
  return `le ${dayMonthOrdinal(ts)}`;
}

/** « 8 h 10 » today, « hier 17 h 20 » the day before. */
function feedWhen(ts: number, now: number): string {
  const diff = dayDiff(ts, now);
  if (diff === 0) return formatTime(ts);
  if (diff === -1) return `hier ${formatTime(ts)}`;
  return `${formatDayMonthShort(ts)} ${formatTime(ts)}`;
}

/** « 45 min », « 1 h », « 1 h 30 ». */
function durationText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/**
 * When a live interview began: the candidate's answer to the recording request (`startedAt`, 08b),
 * which can come before the scheduled time; without it, the scheduled time once passed. Undefined
 * when nothing says it: the screens then write « en cours » with no time.
 */
function liveSince(i: Interview, now: number): number | undefined {
  if (i.startedAt !== undefined) return i.startedAt;
  return i.start <= now ? i.start : undefined;
}

/**
 * Kicker of the next interview, before its time: « dans 25 min · » 14 h 00, « dans 2 h 30 · » 16 h 30,
 * « en cours · depuis » 14 h 00 (capitals by CSS).
 */
function untilLead(i: Interview, now: number): string {
  if (i.status === "live") return liveSince(i, now) === undefined ? "en cours" : "en cours · depuis ";
  const m = Math.round((i.start - now) / MIN);
  if (m > 60) {
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return `dans ${h} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""} · `;
  }
  if (m > 0) return `dans ${m} min · `;
  if (m >= -5) return "maintenant · ";
  return "pas encore démarré · prévu à ";
}

// ---------- Words ----------

/** « 3 réponses », « 1 réponse », « 0 offre »: in French, 0 and 1 take the singular. */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${plural(n, one, many)}`;
}

const ELIDED = /^[aeiouàâäéèêëîïôöùûüœæhAEIOUÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆH]/;

/** « de Sarah Morel », « d’Inès Benali », « d’Hugo Martin ». */
export function ofName(name: string): string {
  return ELIDED.test(name) ? `d’${name}` : `de ${name}`;
}

/** A piece of a sentence, in bold when `strong`. */
export interface Piece {
  text: string;
  strong?: boolean;
}

/** A figure written large, its unit small: « 24 % », « 9 jours », « 6 h 40 ». */
export interface Figure {
  main: string;
  unit?: string;
  tail?: string;
}

export function figureText(f: Figure): string {
  return `${f.main}${f.unit ?? ""}${f.tail ?? ""}`;
}

/** « 45 min », « 6 h 40 », « 24 h » (whole hours from 10 h). */
function minutesFigure(minutes: number): Figure {
  const total = Math.round(minutes);
  if (total < 60) return { main: String(total), unit: " min" };
  if (total < 600) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m ? { main: String(h), unit: " h ", tail: String(m).padStart(2, "0") } : { main: String(h), unit: " h" };
  }
  return { main: formatNumber(Math.round(total / 60)), unit: " h" };
}

export function minutesText(minutes: number): string {
  return figureText(minutesFigure(minutes));
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// ---------- Scope: what « vos » covers ----------

export interface HomeScope {
  me: TeamMember;
  /** Floored to the minute (the page moves every minute). */
  now: number;
  /** The signed-in recruiter's campaigns of the store; campaigns opened from the base stay out. */
  mine: Campaign[];
  /** Every campaign of the store, by id (names of candidates and campaigns). */
  byId: Map<string, Campaign>;
  pipeline: PipelineState;
  /** Interviews of my campaigns, and the ones I run elsewhere. */
  interviews: Interview[];
  proposals: SlotProposal[];
  relations: Relation[];
  offers: Offer[];
}

/** One place decides what « vos campagnes » means (Q-3: the team, or mine). Today: mine. */
export function isMine(c: Campaign, me: TeamMember): boolean {
  return !c.baseId && (c.ownerId ?? DEFAULT_OWNER) === me.id;
}

export function homeScope(campaigns: Campaign[], pipeline: PipelineState, me: TeamMember, now: number): HomeScope {
  const mine = campaigns.filter((c) => isMine(c, me));
  const ids = new Set(mine.map((c) => c.id));
  const byId = new Map(campaigns.map((c) => [c.id, c]));
  return {
    me,
    now,
    mine,
    byId,
    pipeline,
    interviews: pipeline.interviews.filter((i) => byId.has(i.campaignId) && (ids.has(i.campaignId) || i.interviewerId === me.id)),
    proposals: pipeline.proposals.filter((p) => ids.has(p.campaignId)),
    relations: pipeline.relations.filter((r) => ids.has(r.campaignId)),
    offers: pipeline.offers.filter((o) => ids.has(o.campaignId)),
  };
}

/** Launched and still open: searching or active. */
export function liveCampaigns(s: HomeScope): Campaign[] {
  return s.mine.filter((c) => c.status === "searching" || c.status === "active");
}

function launchedCampaigns(s: HomeScope): Campaign[] {
  return s.mine.filter((c) => c.status !== "scoping");
}

export function campaignTitle(c: Campaign | undefined): string {
  return c?.title ?? c?.need?.name ?? "Sans titre";
}

function candidateOf(s: HomeScope, ref: CandidateRef): Candidate | undefined {
  return s.byId.get(ref.campaignId)?.candidates.find((x) => x.id === ref.candidateId);
}

function nameOf(s: HomeScope, ref: CandidateRef): string {
  return candidateOf(s, ref)?.name ?? "Candidat·e";
}

function unreadReplies(c: Campaign): Candidate[] {
  return selectedCandidates(c).filter((x) => x.status === "replied" && !x.conversation?.replyRead);
}

function draftsToReview(c: Campaign): Candidate[] {
  return selectedCandidates(c).filter((x) => x.status === "draft_ready" && x.draft && !x.draft.reviewed);
}

/** Who else sits in the interview: « avec Marc Dupuis », nothing when I run it alone. */
function withWhom(s: HomeScope, interviewerId: string): string | undefined {
  return interviewerId === s.me.id ? undefined : `avec ${fullName(member(interviewerId))}`;
}

/** When the interview ended (or should have). */
function endOf(i: Interview): number {
  return i.endedAt ?? i.start + (i.durationMin ?? i.minutes) * MIN;
}

/** Today's interviews still to hold (or in progress), soonest first. */
function remainingToday(s: HomeScope): Interview[] {
  return s.interviews
    .filter((i) => i.status !== "done" && dayDiff(i.start, s.now) === 0 && (i.status === "live" || i.start + i.minutes * MIN > s.now))
    .sort((a, b) => a.start - b.start);
}

/** « 2 intéressé·es, 1 « pas maintenant » »: the assistant's reading of unread replies. */
function readingsText(replies: Candidate[]): string {
  const single = replies.length === 1;
  const tally = { interested: 0, not_interested: 0, later: 0, reading: 0 };
  for (const x of replies) {
    const r = x.conversation?.reading;
    if (!r || r.status !== "done") tally.reading++;
    else tally[r.intent]++;
  }
  const parts: string[] = [];
  const say = (n: number, one: string, many: string) => {
    if (n) parts.push(single ? one : `${formatNumber(n)} ${n > 1 ? many : one}`);
  };
  say(tally.interested, "intéressé·e", "intéressé·es");
  say(tally.later, "« pas maintenant »", "« pas maintenant »");
  say(tally.not_interested, "pas intéressé·e", "pas intéressé·es");
  say(tally.reading, "en cours de lecture", "en cours de lecture");
  return parts.join(", ");
}

/** « 3 éléments compris », or for a campaign without need « 3 champs sur 11 compris ». */
function understoodText(c: Campaign): string {
  if (c.need) return count(understoodCount(c.need), "élément compris", "éléments compris");
  return `${count(filledCount(c), "champ")} sur ${FIELDS.length} compris`;
}

// ---------- Header sentence ----------

/**
 * The sentence under « Bonjour Pierre. », turned to the hour to come (spec §3.3). `todo`: the number
 * of rows of « À faire », so that the sentence never says « rien » above actions.
 */
export function headerSentence(s: HomeScope, todo: number): Piece[] {
  if (!s.mine.length) return [{ text: "Rien ne vous attend pour l’instant." }];
  const next = remainingToday(s)[0];
  if (next) {
    const name = nameOf(s, next);
    const m = Math.round((next.start - s.now) / MIN);
    if (next.status === "live") {
      const since = liveSince(next, s.now);
      return [{ text: since === undefined ? `Votre entretien avec ${name} est en cours.` : `Votre entretien avec ${name} a commencé à ${formatTime(since)}.` }];
    }
    if (m <= 0 && m >= -5) return [{ text: `Votre entretien avec ${name} commence ` }, { text: "maintenant", strong: true }, { text: "." }];
    if (m < -5) return [{ text: `Votre entretien avec ${name} devait commencer ` }, { text: `à ${formatTime(next.start)}`, strong: true }, { text: "." }];
    if (m <= 60) {
      const pieces: Piece[] = [{ text: `${name} arrive ` }, { text: `dans ${m} ${m > 1 ? "minutes" : "minute"}`, strong: true }, { text: "." }];
      if (m >= 10) pieces.push(...meanwhile(s, next));
      return pieces;
    }
  }
  return todaySentence(s, todo);
}

/** « D’ici là, vous avez le temps de lire les 3 réponses arrivées sur Directeur·rice financier. » */
function meanwhile(s: HomeScope, next: Interview): Piece[] {
  const live = liveCampaigns(s);
  const replies = live
    .map((c) => ({ c, unread: unreadReplies(c) }))
    .filter((x) => x.unread.length)
    .sort((a, b) => b.unread.length - a.unread.length)[0];
  if (replies) {
    const n = replies.unread.length;
    const title = campaignTitle(replies.c);
    if (n === 1)
      return [
        { text: " D’ici là, vous avez le temps de lire " },
        { text: "la réponse", strong: true },
        { text: ` ${ofName(replies.unread[0].name)}, arrivée sur ${title}.` },
      ];
    return [{ text: " D’ici là, vous avez le temps de lire les " }, { text: `${n} réponses`, strong: true }, { text: ` arrivées sur ${title}.` }];
  }
  const drafts = live
    .map((c) => ({ c, drafts: draftsToReview(c) }))
    .filter((x) => x.drafts.length)
    .sort((a, b) => b.drafts.length - a.drafts.length)[0];
  if (drafts) {
    const n = drafts.drafts.length;
    const title = campaignTitle(drafts.c);
    if (n === 1) return [{ text: " D’ici là, vous avez le temps de relire " }, { text: "le brouillon", strong: true }, { text: ` prêt sur ${title}.` }];
    return [{ text: " D’ici là, vous avez le temps de relire les " }, { text: `${n} brouillons`, strong: true }, { text: ` prêts sur ${title}.` }];
  }
  return next.questions.length ? [{ text: " La trame de l’entretien est prête." }] : [];
}

/**
 * The sentence of the former home (Campagnes.tsx, TodaySentence), word for word. Without replies
 * nor drafts, it counts the other actions of « À faire »: « rien ne vous attend » goes with an
 * empty list only (spec §3.11), and « vos campagnes avancent » with a campaign launched.
 */
function todaySentence(s: HomeScope, todo: number): Piece[] {
  const live = liveCampaigns(s);
  const replies = live.reduce((n, c) => n + unreadReplies(c).length, 0);
  const drafts = live.reduce((n, c) => n + draftsToReview(c).length, 0);
  const r: Piece = { text: count(replies, "réponse"), strong: true };
  const d: Piece = { text: count(drafts, "brouillon"), strong: true };
  const wait = replies > 1 ? " attendent votre lecture" : " attend votre lecture";
  const ready = drafts > 1 ? " sont prêts à relire" : " est prêt à relire";
  if (!replies && !drafts) {
    if (todo) return [{ text: "Aujourd’hui, " }, { text: count(todo, "action"), strong: true }, { text: todo > 1 ? " vous attendent." : " vous attend." }];
    return [{ text: live.length ? "Aujourd’hui, rien ne vous attend : vos projets avancent." : "Rien ne vous attend pour l’instant." }];
  }
  if (!drafts) return [{ text: "Aujourd’hui, " }, r, { text: `${wait}.` }];
  if (!replies) return [{ text: "Aujourd’hui, " }, d, { text: `${ready}.` }];
  return [{ text: "Aujourd’hui, " }, r, { text: `${wait} et ` }, d, { text: `${ready}.` }];
}

// ---------- À faire ----------

export type TodoTile = { kind: "count"; n: number } | { kind: "calendar" } | { kind: "clock" } | { kind: "scoping" };

export interface TodoItem {
  key: string;
  tile: TodoTile;
  title: string;
  context: string;
  /** The verb of the button (« Préparer », « Lire »…). */
  action: string;
  to: string;
}

/** Offers that wait for the recruiter (former home, Campagnes.tsx offerTodo). */
function offerTodo(o: Offer): { title: string; to: string } | undefined {
  if (o.status === "validated") return { title: "Offre validée à envoyer", to: `/offres/${o.id}/suivi` };
  if (o.status === "changes_requested") return { title: "Modification demandée sur l’offre", to: `/offres/${o.id}` };
  if (o.status === "refused" && !o.afterRefusal) return { title: "Offre refusée : la suite à choisir", to: `/offres/${o.id}/suivi` };
  if (o.status === "signing" && o.signature?.linkExpired && !o.signature.cancelled)
    return { title: "Lien de signature expiré", to: `/offres/${o.id}/signature` };
  return undefined;
}

/**
 * Everything that waits for the recruiter, by urgency (spec §3.5): today's next interview, blocked
 * offers, late decisions, replies to read, drafts to review, slots not chosen, candidates to resume
 * today, unfinished scopings. `pathOf` opens a campaign where it stands (Sidebar.tsx campaignPath);
 * `followUpTime` is the hour of the automatic follow-ups set in Mon compte (« 09:00 »).
 */
export function todoOf(s: HomeScope, pathOf: (c: Campaign) => string, followUpTime?: string): TodoItem[] {
  const items: TodoItem[] = [];
  const { now } = s;

  const next = remainingToday(s)[0];
  if (next) {
    const inProgress = next.status === "live";
    const name = nameOf(s, next);
    const when = inProgress ? liveSince(next, now) : next.start;
    const at = [when === undefined ? undefined : formatTime(when), withWhom(s, next.interviewerId)].filter(Boolean).join(" ");
    items.push({
      key: `interview-${next.id}`,
      tile: { kind: "calendar" },
      title: inProgress ? `Rejoindre l’entretien ${ofName(name)}` : `Préparer l’entretien ${ofName(name)}`,
      context: [
        campaignTitle(s.byId.get(next.campaignId)),
        at,
        inProgress ? "en cours" : next.questions.length ? "trame prête" : "trame en préparation",
      ]
        .filter(Boolean)
        .join(" · "),
      action: inProgress ? "Rejoindre" : "Préparer",
      to: inProgress ? `/entretiens/${next.id}/en-cours` : `/entretiens/${next.id}`,
    });
  }

  for (const o of s.offers) {
    const t = offerTodo(o);
    if (t)
      items.push({
        key: `offer-${o.id}`,
        tile: { kind: "count", n: 1 },
        title: t.title,
        context: `${nameOf(s, o)} · ${campaignTitle(s.byId.get(o.campaignId))}`,
        action: "Voir",
        to: t.to,
      });
  }

  // Decisions late after two days (the former home's rule).
  const late = s.interviews.filter((i) => i.status === "done" && !i.decision && now - endOf(i) > 2 * DAY).sort((a, b) => endOf(a) - endOf(b));
  for (const i of late) {
    const name = nameOf(s, i);
    items.push({
      key: `decision-${i.id}`,
      tile: { kind: "clock" },
      title: i.interviewerId === s.me.id ? `Décider de la suite pour ${name}` : `Décision de ${fullName(member(i.interviewerId))} en retard`,
      context: `${name} · Entretien ${i.n} · ${campaignTitle(s.byId.get(i.campaignId))}`,
      action: "Voir",
      to: `/entretiens/${i.id}/compte-rendu`,
    });
  }

  const live = liveCampaigns(s);
  const replies = live
    .map((c) => ({ c, unread: unreadReplies(c) }))
    .filter((x) => x.unread.length)
    .sort((a, b) => b.unread.length - a.unread.length);
  for (const { c, unread } of replies) {
    const n = unread.length;
    items.push({
      key: `replies-${c.id}`,
      tile: { kind: "count", n },
      title: n === 1 ? `Lire la réponse ${ofName(unread[0].name)}` : `Lire ${n} réponses`,
      context: `${campaignTitle(c)} · ${readingsText(unread)}`,
      action: "Lire",
      to: `/campagnes/${c.id}/messages/${unread[0].id}`,
    });
  }

  const drafts = live
    .map((c) => ({ c, drafts: draftsToReview(c) }))
    .filter((x) => x.drafts.length)
    .sort((a, b) => b.drafts.length - a.drafts.length);
  for (const { c, drafts: list } of drafts) {
    const n = list.length;
    items.push({
      key: `drafts-${c.id}`,
      tile: { kind: "count", n },
      title: n === 1 ? "Relire 1 brouillon d’approche" : `Relire ${n} brouillons d’approche`,
      context: `${campaignTitle(c)} · ${n === 1 ? "rédigé" : "rédigés"} par l’assistant`,
      action: "Relire",
      to: `/campagnes/${c.id}/approche/${list[0].id}`,
    });
  }

  // At the hour of Mon compte, working days only: on a Friday afternoon, « lundi ».
  const reminder = dayWord(nextFollowUp(now, followUpTime), now);
  const waiting = s.proposals.filter((p) => p.status === "sent" && p.slots.length).sort((a, b) => (a.sentAt ?? 0) - (b.sentAt ?? 0));
  for (const p of waiting) {
    items.push({
      key: `slots-${p.id}`,
      tile: { kind: "clock" },
      title: `${nameOf(s, p)} n’a pas encore choisi de créneau`,
      context: [
        campaignTitle(s.byId.get(p.campaignId)),
        p.sentAt ? `créneaux envoyés ${activityWhen(p.sentAt, now)}` : "créneaux envoyés",
        `relance automatique ${reminder}`,
      ].join(" · "),
      action: "Voir",
      to: "/rendez-vous",
    });
  }

  const due = s.relations.filter((r) => r.status === "active" && dayDiff(r.resumeAt, now) <= 0).sort((a, b) => a.resumeAt - b.resumeAt);
  for (const r of due) {
    items.push({
      key: `resume-${r.id}`,
      tile: { kind: "clock" },
      title: `Reprendre contact avec ${nameOf(s, r)}`,
      context: `${campaignTitle(s.byId.get(r.campaignId))} · reprise prévue ${dayWord(r.resumeAt, now)}`,
      action: "Voir",
      to: `/a-reprendre/${r.id}`,
    });
  }

  const scoping = s.mine.filter((c) => c.status === "scoping").sort((a, b) => b.createdAt - a.createdAt);
  for (const c of scoping) {
    items.push({
      key: `scoping-${c.id}`,
      tile: { kind: "scoping" },
      title: "Terminer le cadrage d’un projet",
      context: [campaignTitle(c), understoodText(c), `commencée ${activityWhen(c.createdAt, now)}`].join(" · "),
      action: "Reprendre",
      to: pathOf(c),
    });
  }

  return items;
}

// ---------- Aujourd’hui ----------

export interface NextInterview {
  id: string;
  /** « dans 25 min · », then the time « 14 h 00 » (capitals by CSS). */
  lead: string;
  /** Empty for a live interview whose start is not known (« EN COURS »). */
  time: string;
  /** The time shown: the scheduled start, or when a live interview began. */
  start: number;
  name: string;
  context: string;
  action: string;
  to: string;
}

export interface AgendaRow {
  key: string;
  /** « Demain », above the time. */
  day?: string;
  /** « 16 h 30 ». */
  time?: string;
  at?: number;
  title: string;
  context?: string;
  /** « Rien de planifié »: written in ink-2. */
  quiet?: boolean;
}

export interface Agenda {
  next?: NextInterview;
  today: AgendaRow[];
  tomorrow: AgendaRow[];
}

function agendaRow(s: HomeScope, i: Interview, day?: string): AgendaRow {
  return {
    key: i.id,
    day,
    time: formatTime(i.start),
    at: i.start,
    title: `${nameOf(s, i)} · Entretien ${i.n}`,
    context: [campaignTitle(s.byId.get(i.campaignId)), withWhom(s, i.interviewerId), durationText(i.minutes)].filter(Boolean).join(" · "),
  };
}

/** The next interview, the rest of the day, then tomorrow (spec §3.6). */
export function agendaOf(s: HomeScope): Agenda {
  const { now } = s;
  const [first, ...rest] = remainingToday(s);
  // A live interview shows when it began, which can be before its scheduled time.
  const since = first?.status === "live" ? liveSince(first, now) : first?.start;
  const next: NextInterview | undefined = first && {
    id: first.id,
    lead: untilLead(first, now),
    time: since === undefined ? "" : formatTime(since),
    start: since ?? first.start,
    name: nameOf(s, first),
    context: [`Entretien ${first.n} sur ${ROUNDS}`, campaignTitle(s.byId.get(first.campaignId)), withWhom(s, first.interviewerId)].filter(Boolean).join(" · "),
    action: first.status === "live" ? "Rejoindre l’entretien" : "Démarrer l’entretien",
    to: first.status === "live" ? `/entretiens/${first.id}/en-cours` : `/entretiens/${first.id}`,
  };
  const today = rest.map((i) => agendaRow(s, i));
  if (!first) {
    const held = s.interviews.some((i) => dayDiff(i.start, now) === 0);
    today.push({ key: "none", title: held ? "Aucun autre entretien aujourd’hui" : "Aucun entretien aujourd’hui", quiet: true });
  }

  const tomorrowInterviews = s.interviews.filter((i) => i.status !== "done" && dayDiff(i.start, now) === 1).sort((a, b) => a.start - b.start);
  let tomorrow: AgendaRow[];
  if (tomorrowInterviews.length) {
    tomorrow = tomorrowInterviews.map((i) => agendaRow(s, i, "Demain"));
  } else {
    // A slot of tomorrow the candidate can still choose (07 · Créneaux, sent and not chosen).
    const choice = s.proposals
      .filter((p) => p.status === "sent")
      .flatMap((p) => p.slots.filter((t) => dayDiff(t, now) === 1).map((t) => ({ p, t })))
      .sort((a, b) => a.t - b.t)[0];
    tomorrow = [
      {
        key: "tomorrow",
        day: "Demain",
        title: "Rien de planifié",
        quiet: true,
        context: choice ? `${firstName(nameOf(s, choice.p))} peut encore choisir ${WEEKDAY.format(choice.t)} ${formatTimeShort(choice.t)}` : undefined,
      },
    ];
  }
  return { next, today, tomorrow };
}

// ---------- Où en sont vos campagnes ----------

export const STAGES = ["Cadrage", "Recherche", "Approche", "Entretiens", "Offre", "Signature"] as const;

export interface CampaignDigest {
  campaign: Campaign;
  title: string;
  /** Index in STAGES. */
  stage: number;
  /** Every step done (a hire signed). */
  complete: boolean;
  /** « Entretiens · 3 candidats en cours ». */
  text: string;
}

/** Spec §5.2: scoping → Cadrage, searching → Recherche, then the furthest step reached by a candidate. */
function stageIndex(c: Campaign, p: PipelineState): { stage: number; complete: boolean } {
  if (c.status === "scoping") return { stage: 0, complete: false };
  if (c.status === "searching") return { stage: 1, complete: false };
  const offers = p.offers.filter((o) => o.campaignId === c.id);
  if (offers.some((o) => o.status === "hired")) return { stage: 5, complete: true };
  if (offers.some((o) => o.status === "signing")) return { stage: 5, complete: false };
  if (offers.some((o) => o.status !== "refused")) return { stage: 4, complete: false };
  const interviews = p.interviews.some((i) => i.campaignId === c.id) || p.proposals.some((x) => x.campaignId === c.id && x.status !== "cancelled");
  return { stage: interviews ? 3 : 2, complete: false };
}

function digestDetail(c: Campaign, stage: number, complete: boolean, p: PipelineState): string {
  const unread = unreadReplies(c).length;
  const selected = selectedCandidates(c);
  switch (stage) {
    case 0:
      return understoodText(c);
    case 1:
      return c.search?.total ? `${Math.round((100 * c.search.read) / c.search.total)} % des profils lus` : "Recherche en cours";
    case 2: {
      if (unread) return count(unread, "réponse à lire", "réponses à lire");
      const sent = selected.filter(isApproached).length;
      if (sent) return count(sent, "message envoyé", "messages envoyés");
      const drafts = draftsToReview(c).length;
      if (drafts) return count(drafts, "brouillon à relire", "brouillons à relire");
      return count(selected.length, "A Player à approcher", "A Players à approcher");
    }
    case 3: {
      if (unread) return count(unread, "réponse à lire", "réponses à lire");
      const going = selected.filter((x) => ["slots", "interview", "decision"].includes(stageOf(p, x.id).kind)).length;
      if (going) return count(going, "candidat·e en cours", "candidats en cours");
      const met = new Set(p.interviews.filter((i) => i.campaignId === c.id).map((i) => i.candidateId)).size;
      return count(met, "candidat·e rencontré·e", "candidats rencontrés");
    }
    case 4:
      return count(p.offers.filter((o) => o.campaignId === c.id && o.status !== "refused").length, "offre en cours", "offres en cours");
    default: {
      if (complete) return "Poste pourvu";
      const signers = p.offers.filter((o) => o.campaignId === c.id && o.status === "signing").flatMap((o) => o.signature?.signers ?? []);
      const signed = signers.filter((x) => x.status === "signed").length;
      return signers.length ? `${count(signed, "signature")} sur ${formatNumber(signers.length)}` : "Signature en cours";
    }
  }
}

/** The last thing that happened on a campaign (sorts « Où en sont vos campagnes »). */
export function lastActivityAt(c: Campaign, p: PipelineState, now: number): number {
  let t = Math.max(c.createdAt, c.launchedAt ?? 0);
  const bump = (x: number | undefined) => {
    if (x !== undefined && x <= now && x > t) t = x;
  };
  for (const x of c.candidates) {
    bump(x.conversation?.sentAt);
    bump(x.conversation?.reply?.at);
  }
  for (const v of c.versions) bump(v.at);
  for (const i of p.interviews) {
    if (i.campaignId !== c.id) continue;
    bump(i.start);
    bump(i.endedAt);
    bump(i.decision?.at);
  }
  for (const x of p.proposals) if (x.campaignId === c.id) bump(x.sentAt);
  for (const o of p.offers) {
    if (o.campaignId !== c.id) continue;
    for (const h of o.history) bump(h.at);
    bump(o.submittedAt);
    bump(o.sentAt);
    bump(o.reply?.at);
    bump(o.hiredAt);
  }
  for (const r of p.relations) if (r.campaignId === c.id) for (const st of r.steps) if (st.status === "sent") bump(st.at);
  return t;
}

/** Up to `max` campaigns: launched ones by last activity, then scopings (spec §3.7). */
export function campaignDigests(s: HomeScope, max = 3): CampaignDigest[] {
  const live = liveCampaigns(s)
    .map((c) => ({ c, at: lastActivityAt(c, s.pipeline, s.now) }))
    .sort((a, b) => b.at - a.at)
    .map((x) => x.c);
  const scoping = s.mine.filter((c) => c.status === "scoping").sort((a, b) => b.createdAt - a.createdAt);
  return [...live, ...scoping].slice(0, max).map((c) => {
    const { stage, complete } = stageIndex(c, s.pipeline);
    const detail = digestDetail(c, stage, complete, s.pipeline);
    return { campaign: c, title: campaignTitle(c), stage, complete, text: complete ? detail : `${STAGES[stage]} · ${detail}` };
  });
}

// ---------- Fait pour vous depuis hier ----------

export interface FeedItem {
  key: string;
  at: number;
  text: string;
  /** « 8 h 10 », « hier 17 h 20 ». */
  when: string;
}

/**
 * What the assistant did since yesterday 0 h, oldest first, the latest `max` (spec §3.8). Only what
 * the data dates: searches at launch, replies read, reports and offer letters written, follow-ups
 * sent. Drafts and interview guides carry no date in the POC.
 */
export function assistantFeed(s: HomeScope, max = 5): FeedItem[] {
  const { now } = s;
  const from = addDays(startOfDay(now), -1);
  const to = now + 1;
  const items: Omit<FeedItem, "when">[] = [];

  for (const c of s.mine) {
    if (!within(c.launchedAt, from, to)) continue;
    const n = selectedCandidates(c).length;
    if (n) items.push({ key: `search-${c.id}`, at: c.launchedAt, text: `${count(n, "nouvel A Player trouvé", "nouveaux A Players trouvés")} pour ${campaignTitle(c)}` });
  }

  // Replies read and sorted, one line per day.
  const readings = new Map<number, { at: number; names: string[]; later: number }>();
  for (const c of launchedCampaigns(s)) {
    for (const x of c.candidates) {
      const at = x.conversation?.reply?.at;
      const reading = x.conversation?.reading;
      if (!within(at, from, to) || reading?.status !== "done") continue;
      const day = startOfDay(at);
      const g = readings.get(day) ?? { at: 0, names: [], later: 0 };
      g.at = Math.max(g.at, at);
      g.names.push(x.name);
      if (reading.intent === "later" && s.pipeline.relations.some((r) => r.candidateId === x.id)) g.later++;
      readings.set(day, g);
    }
  }
  for (const [day, g] of readings) {
    const n = g.names.length;
    const later = g.later ? `${g.later} « pas maintenant » ${g.later > 1 ? "ajoutées" : "ajoutée"} à À reprendre` : "";
    const text =
      n === 1
        ? `Réponse ${ofName(g.names[0])} lue et classée${later ? ", « pas maintenant » ajoutée à À reprendre" : ""}`
        : `${count(n, "réponse lue et classée", "réponses lues et classées")}${later ? `, dont ${later}` : ""}`;
    items.push({ key: `readings-${day}`, at: g.at, text });
  }

  for (const i of s.interviews) {
    if (i.report?.status !== "ready") continue;
    const at = i.report.startedAt ?? endOf(i);
    if (!within(at, from, to)) continue;
    const notes = i.report.source === "notes" ? " à partir de vos notes" : "";
    items.push({ key: `report-${i.id}`, at, text: `Compte rendu de l’entretien ${ofName(nameOf(s, i))} rédigé${notes}` });
  }

  for (const o of s.offers) {
    if (within(o.letterAt, from, to)) items.push({ key: `letter-${o.id}`, at: o.letterAt, text: `Lettre d’offre ${ofName(nameOf(s, o))} rédigée` });
  }

  // Follow-ups leave by themselves at their date (10 · À reprendre).
  for (const r of s.relations) {
    for (const st of r.steps) {
      if (st.status === "sent" && within(st.at, from, to))
        items.push({ key: `follow-${r.id}-${st.id}`, at: st.at, text: `${st.label} envoyée à ${nameOf(s, r)}, comme prévu` });
    }
  }

  return items
    .sort((a, b) => a.at - b.at)
    .slice(-max)
    .map((x) => ({ ...x, when: feedWhen(x.at, now) }));
}

// ---------- Du profil à l’offre ----------

export interface FunnelStep {
  value: number;
  label: string;
  /** Share passing to the next step, in percent; null when it cannot be said (« — »). */
  rate?: number | null;
}

/** Totals of the campaigns in progress (spec §3.9). « en entretien » counts candidates, not interviews. */
export function funnelOf(s: HomeScope): FunnelStep[] {
  const live = liveCampaigns(s);
  const ids = new Set(live.map((c) => c.id));
  let studied = 0;
  let aPlayers = 0;
  let approached = 0;
  let replies = 0;
  for (const c of live) {
    studied += c.status === "searching" && c.search ? c.search.read : (c.eligible ?? c.search?.total ?? 0);
    const selected = selectedCandidates(c);
    aPlayers += selected.length;
    approached += selected.filter(isApproached).length;
    replies += selected.filter((x) => x.status === "replied").length;
  }
  const interviewed = new Set(s.pipeline.interviews.filter((i) => ids.has(i.campaignId)).map((i) => i.candidateId)).size;
  const offers = s.pipeline.offers.filter((o) => ids.has(o.campaignId) && o.sentAt !== undefined).length;
  const steps: FunnelStep[] = [
    { value: studied, label: plural(studied, "profil étudié", "profils étudiés") },
    { value: aPlayers, label: plural(aPlayers, "A Player", "A Players") },
    { value: approached, label: plural(approached, "approché·e", "approchés") },
    { value: replies, label: plural(replies, "réponse", "réponses") },
    { value: interviewed, label: "en entretien" },
    { value: offers, label: plural(offers, "offre", "offres") },
  ];
  return steps.map((step, i) => {
    const following = steps[i + 1];
    if (!following) return step;
    return { ...step, rate: step.value && following.value ? Math.round((100 * following.value) / step.value) : null };
  });
}

export interface WatchPoint {
  campaign: Campaign;
  title: string;
  messages: number;
  replies: number;
  /** Percent. */
  rate: number;
  /** Reply rate of all my campaigns in progress, percent. */
  average: number;
}

/** A campaign worth a look: enough messages, sent long enough ago, under half the average rate (Q-10). */
const WATCH_MIN_MESSAGES = 8;
const WATCH_MIN_AGE = 5 * DAY;

export function watchPointOf(s: HomeScope): WatchPoint | undefined {
  const rows = liveCampaigns(s).map((c) => {
    const sent = c.candidates.filter((x) => x.conversation?.sentAt !== undefined);
    return {
      c,
      messages: sent.length,
      replies: sent.filter((x) => x.conversation?.reply).length,
      first: Math.min(...sent.map((x) => x.conversation!.sentAt)),
    };
  });
  const messages = rows.reduce((n, r) => n + r.messages, 0);
  if (!messages) return undefined;
  const average = rows.reduce((n, r) => n + r.replies, 0) / messages;
  const worst = rows
    .filter((r) => r.messages >= WATCH_MIN_MESSAGES && s.now - r.first >= WATCH_MIN_AGE && r.replies / r.messages < average / 2)
    .sort((a, b) => a.replies / a.messages - b.replies / b.messages || b.messages - a.messages)[0];
  if (!worst) return undefined;
  return {
    campaign: worst.c,
    title: campaignTitle(worst.c),
    messages: worst.messages,
    replies: worst.replies,
    rate: Math.round((100 * worst.replies) / worst.messages),
    average: Math.round(100 * average),
  };
}

// ---------- Recrutements du trimestre ----------

/** « Trimestre » = the last 90 days, as the base (`periode=90`) and 19 · Monitoring count it. */
export const QUARTER_DAYS = 90;

export interface QuarterTile {
  key: string;
  value: string;
  label: string;
  /** Waiting for the base: the value is a placeholder of the same size. */
  pending?: boolean;
}

/**
 * The base, when it runs: my closed campaigns and my figures of the last 90 days. `undefined` while
 * it answers, `null` without base. `launchedAt` / `signedAt` are read when the rows carry them.
 */
export type QuarterBase = { rows: (BaseCampaignRow & { launchedAt?: number; signedAt?: number })[]; stats?: Stats } | null | undefined;

function funnelValue(stats: Stats | undefined, label: string): number {
  return stats?.funnel.find((f) => f.label === label)?.value ?? 0;
}

export function quarterTiles(s: HomeScope, base: QuarterBase): QuarterTile[] {
  const { now } = s;
  const from = now - QUARTER_DAYS * DAY;
  const to = now + 1;
  const pending = base === undefined;

  // Positions filled: hires of the store, campaigns of the base closed as filled.
  const filled: { title: string; at: number; days?: number }[] = [];
  for (const o of s.offers) {
    if (o.status !== "hired" || !within(o.hiredAt, from, to)) continue;
    const c = s.byId.get(o.campaignId);
    filled.push({ title: campaignTitle(c), at: o.hiredAt, days: c?.launchedAt ? (o.hiredAt - c.launchedAt) / DAY : undefined });
  }
  for (const r of base?.rows ?? []) {
    const end = r.signedAt ?? r.closedAt;
    if (r.outcome !== "pourvue" || !within(end, from, to)) continue;
    filled.push({ title: r.title, at: end, days: (end - (r.launchedAt ?? r.createdAt)) / DAY });
  }
  filled.sort((a, b) => b.at - a.at);
  const n = filled.length;
  const days = median(filled.flatMap((f) => (f.days === undefined ? [] : [f.days])));

  // Offers: accepted among those sent in the period (store), accepted among those made in the
  // period (base). Not the base's « Embauche »: it also counts signatures of offers made earlier,
  // which gave « 4 / 3 offres acceptées ».
  const sent = s.offers.filter((o) => within(o.sentAt, from, to));
  const accepted = sent.filter((o) => o.reply?.reading === "accepted" || o.status === "accepted" || o.status === "signing" || o.status === "hired").length;
  const baseMade = funnelValue(base?.stats, "Offre");
  const offersMade = sent.length + baseMade;
  const offersAccepted = accepted + Math.min(base?.stats?.offersAccepted ?? 0, baseMade);

  // Time to answer a candidate: from the reply to the slots sent or the setting aside (store only).
  // A set-aside at the very instant of the reply counts 0 (`>=`: a strict `>` dropped it when both
  // fell in the same millisecond, and the mean changed from one reseed to the next). What comes
  // after a first interview answers that interview, not the reply (« retour après l’entretien 2 »).
  const delays: number[] = [];
  for (const c of launchedCampaigns(s)) {
    for (const x of c.candidates) {
      const at = x.conversation?.reply?.at;
      if (!within(at, from, to)) continue;
      const met = Math.min(...s.pipeline.interviews.filter((i) => i.candidateId === x.id).map((i) => i.start));
      const answers = [
        ...s.pipeline.proposals.filter((p) => p.candidateId === x.id && p.sentAt !== undefined).map((p) => p.sentAt!),
        ...s.pipeline.relations.filter((r) => r.candidateId === x.id).map((r) => r.since),
      ].filter((t) => t >= at && t < met);
      if (answers.length) delays.push(Math.min(...answers) - at);
    }
  }
  const delay = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null;

  return [
    {
      key: "filled",
      value: formatNumber(n),
      // One title at most: tiles keep their height when the base answers.
      label: n === 0 ? "poste pourvu ce trimestre" : n === 1 ? `poste pourvu · ${filled[0].title}` : "postes pourvus",
      pending,
    },
    { key: "days", value: days === null ? "—" : `${formatNumber(Math.round(days))} j`, label: "du lancement à la signature", pending },
    offersMade
      ? {
          key: "offers",
          value: `${formatNumber(offersAccepted)} / ${formatNumber(offersMade)}`,
          label: offersAccepted > 1 ? "offres acceptées" : "offre acceptée",
          pending,
        }
      : { key: "offers", value: "0", label: "offre envoyée ce trimestre", pending },
    { key: "answer", value: delay === null ? "—" : answerDelay(delay), label: "pour répondre à un candidat, en moyenne" },
  ];
}

/** « 40 min », « 3 h », « 2 j ». */
function answerDelay(ms: number): string {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < 48 * HOUR) return `${Math.round(ms / HOUR)} h`;
  return `${Math.round(ms / DAY)} j`;
}

// ---------- Votre recrutement en chiffres ----------

export type Period = "week" | "30" | "90";

export const PERIODS: { id: Period; label: string; status: string; suffix: string; previous: string }[] = [
  { id: "week", label: "Cette semaine", status: "Chiffres de cette semaine", suffix: "cette semaine", previous: "la semaine dernière" },
  { id: "30", label: "30 derniers jours", status: "Chiffres des 30 derniers jours", suffix: "en 30 jours", previous: "les 30 jours précédents" },
  { id: "90", label: "Trimestre", status: "Chiffres du trimestre", suffix: "en 3 mois", previous: "les 3 mois précédents" },
];

export interface SeriesPoint {
  start: number;
  value: number | null;
  /** « Semaine du 12 oct. : 24 % ». */
  text: string;
}

export interface Kpi {
  id: "rate" | "delay" | "interviews" | "time";
  label: string;
  /** null: nothing to measure on the period (« — »). */
  figure: Figure | null;
  trend: { dir: "up" | "down" | null; text: string };
  chart: { kind: "line" | "bars"; label: string; points: SeriesPoint[] };
  note: string;
  /** The assistant's card (peach, brick for this week). */
  assistant?: boolean;
}

interface Range {
  from: number;
  to: number;
}

function rangesOf(period: Period, now: number): { cur: Range; prev: Range } {
  if (period === "week") {
    const monday = mondayOf(now);
    return { cur: { from: monday, to: now + 1 }, prev: { from: addDays(monday, -7), to: monday } };
  }
  const days = period === "30" ? 30 : QUARTER_DAYS;
  return { cur: { from: now - days * DAY, to: now + 1 }, prev: { from: now - 2 * days * DAY, to: now - days * DAY } };
}

const weekText = (start: number, value: string) => `Semaine du ${formatDayMonthShort(start)} : ${value}`;

/** Minimum sample for a comparison: below it, the card says so instead of an arrow. */
const MIN_MESSAGES = 5;
const MIN_CAMPAIGNS = 2;

/** Hypothesis of « Temps gagné » (Q-5): minutes the assistant saves per action. */
export const SAVED_MINUTES = { profileRead: 1, messageWritten: 4, followUp: 5 } as const;

export function kpisOf(s: HomeScope, period: Period): Kpi[] {
  const { now } = s;
  const p = PERIODS.find((x) => x.id === period) ?? PERIODS[1];
  const { cur, prev } = rangesOf(period, now);
  const weeks = chartWeeks(now);
  const weekRange = (w: number): Range => ({ from: w, to: addDays(w, 7) });
  const launched = launchedCampaigns(s);
  return [
    rateKpi(launched, cur, prev, weeks, weekRange, p.previous),
    delayKpi(s, launched, cur, prev, weeks, weekRange, p.previous),
    interviewsKpi(s, period, cur, weeks, weekRange, p.suffix),
    timeKpi(s, launched, period, cur, weeks, weekRange),
  ];
}

type WeekRange = (w: number) => Range;

function rateKpi(launched: Campaign[], cur: Range, prev: Range, weeks: number[], weekRange: WeekRange, previous: string): Kpi {
  // Cohort: approaches sent in the period, and how many of them got a reply.
  const sent = launched.flatMap((c) => c.candidates.flatMap((x) => (x.conversation ? [{ at: x.conversation.sentAt, replied: !!x.conversation.reply }] : [])));
  const inRange = (r: Range) => sent.filter((m) => within(m.at, r.from, r.to));
  const rate = (xs: { replied: boolean }[]) => (xs.length ? Math.round((100 * xs.filter((x) => x.replied).length) / xs.length) : null);
  const current = inRange(cur);
  const before = inRange(prev);
  const value = rate(current);
  const old = rate(before);
  const replied = current.filter((m) => m.replied).length;
  let trend: Kpi["trend"] = { dir: null, text: "Trop peu d’envois pour comparer" };
  if (value !== null && old !== null && current.length >= MIN_MESSAGES && before.length >= MIN_MESSAGES) {
    const word = value > old ? "En hausse" : value < old ? "En baisse" : "Stable";
    trend = { dir: value > old ? "up" : value < old ? "down" : null, text: `${word} · ${old} % ${previous}` };
  }
  return {
    id: "rate",
    label: "Taux de réponse aux approches",
    figure: value === null ? null : { main: String(value), unit: "%" },
    trend,
    chart: {
      kind: "line",
      label: "Taux de réponse par semaine, 8 dernières semaines",
      points: weeks.map((w) => {
        const v = rate(inRange(weekRange(w)));
        return { start: w, value: v, text: weekText(w, v === null ? "aucune approche" : `${v} %`) };
      }),
    },
    note: `${count(replied, "réponse")} sur ${count(current.length, "message envoyé", "messages envoyés")}`,
  };
}

function delayKpi(s: HomeScope, launched: Campaign[], cur: Range, prev: Range, weeks: number[], weekRange: WeekRange, previous: string): Kpi {
  // Per campaign: from the launch to its first interview held (or started).
  const firsts = launched.flatMap((c) => {
    if (!c.launchedAt) return [];
    const starts = s.pipeline.interviews.filter((i) => i.campaignId === c.id && i.start <= s.now).map((i) => i.start);
    if (!starts.length) return [];
    const at = Math.min(...starts);
    return [{ at, days: Math.max(0, (at - c.launchedAt) / DAY) }];
  });
  const inRange = (r: Range) => firsts.filter((f) => within(f.at, r.from, r.to)).map((f) => f.days);
  const daysText = (d: number) => count(Math.round(d), "jour");
  const current = inRange(cur);
  const before = inRange(prev);
  const value = median(current);
  const old = median(before);
  let trend: Kpi["trend"];
  if (value !== null && old !== null && current.length >= MIN_CAMPAIGNS && before.length >= MIN_CAMPAIGNS) {
    const a = Math.round(value);
    const b = Math.round(old);
    const word = a < b ? "Plus rapide" : a > b ? "Plus lent" : "Stable";
    trend = { dir: a < b ? "down" : a > b ? "up" : null, text: `${word} · ${daysText(old)} ${previous}` };
  } else if (current.length >= 2) {
    trend = { dir: null, text: `De ${Math.round(Math.min(...current))} à ${daysText(Math.max(...current))} selon le projet` };
  } else {
    trend = { dir: null, text: current.length ? "Trop peu de projets pour comparer" : "Aucun 1er entretien sur la période" };
  }
  const rounded = value === null ? null : Math.round(value);
  return {
    id: "delay",
    label: "Du lancement au 1er entretien",
    figure: rounded === null ? null : { main: formatNumber(rounded), unit: rounded > 1 ? " jours" : " jour" },
    trend,
    chart: {
      kind: "line",
      label: "Délai médian jusqu’au premier entretien par semaine, 8 dernières semaines",
      points: weeks.map((w) => {
        const v = median(inRange(weekRange(w)));
        return { start: w, value: v, text: weekText(w, v === null ? "aucun 1er entretien" : daysText(v)) };
      }),
    },
    note: current.length ? `Délai médian sur ${count(current.length, "projet")}` : "Délai médian des projets lancés",
  };
}

function interviewsKpi(s: HomeScope, period: Period, cur: Range, weeks: number[], weekRange: WeekRange, suffix: string): Kpi {
  const { now } = s;
  // Held and planned: the period runs to the end of this week, as the line under the figure says.
  const weekEnd = addDays(mondayOf(now), 7);
  const inPeriod = s.interviews.filter((i) => within(i.start, cur.from, weekEnd));
  const thisWeek = s.interviews.filter((i) => within(i.start, mondayOf(now), weekEnd));
  const past = thisWeek.filter((i) => i.status !== "confirmed" || i.start + i.minutes * MIN <= now).length;
  const coming = thisWeek.length - past;
  const split = `${count(past, "passé")}, ${formatNumber(coming)} à venir`;
  const line = period === "week" ? (thisWeek.length ? split : "Rien de prévu d’ici dimanche") : `${formatNumber(thisWeek.length)} cette semaine${thisWeek.length ? ` · ${split}` : ""}`;
  const people = new Set(inPeriod.map((i) => i.candidateId)).size;
  const campaigns = new Set(inPeriod.map((i) => i.campaignId)).size;
  return {
    id: "interviews",
    label: "Entretiens",
    figure: { main: formatNumber(inPeriod.length), unit: ` ${suffix}` },
    trend: { dir: null, text: line },
    chart: {
      kind: "bars",
      label: "Entretiens par semaine, 8 dernières semaines",
      points: weeks.map((w) => {
        const r = weekRange(w);
        const v = s.interviews.filter((i) => within(i.start, r.from, r.to)).length;
        return { start: w, value: v, text: weekText(w, count(v, "entretien")) };
      }),
    },
    note: inPeriod.length ? `Avec ${count(people, "candidat·e", "candidats")} sur ${count(campaigns, "projet")}` : "Aucun entretien sur la période",
  };
}

function timeKpi(s: HomeScope, launched: Campaign[], period: Period, cur: Range, weeks: number[], weekRange: WeekRange): Kpi {
  // What the assistant did, dated: profiles read at the launch, messages written (sent, or ready
  // and dated at the launch), follow-ups sent.
  const actions: { at: number; kind: keyof typeof SAVED_MINUTES; n: number }[] = [];
  for (const c of launched) {
    const at = c.launchedAt ?? c.createdAt;
    const read = c.status === "searching" && c.search ? c.search.read : (c.eligible ?? c.search?.total ?? 0);
    if (read) actions.push({ at, kind: "profileRead", n: read });
    for (const x of c.candidates) {
      if (x.conversation) actions.push({ at: x.conversation.sentAt, kind: "messageWritten", n: 1 });
      else if (x.draft?.status === "ready") actions.push({ at, kind: "messageWritten", n: 1 });
    }
  }
  for (const r of s.relations) for (const st of r.steps) if (st.status === "sent" && st.at !== undefined) actions.push({ at: st.at, kind: "followUp", n: 1 });

  const minutesIn = (r: Range) => actions.reduce((sum, a) => (within(a.at, r.from, r.to) ? sum + a.n * SAVED_MINUTES[a.kind] : sum), 0);
  const series = weeks.map((w) => minutesIn(weekRange(w)));
  const thisWeek = series[7];
  const lastWeek = series[6];
  const record = thisWeek > 0 && series.slice(0, 7).every((v) => thisWeek > v);
  const dir = thisWeek > lastWeek ? "up" : thisWeek < lastWeek ? "down" : null;
  const text =
    period === "week"
      ? record
        ? "Un record sur 8 semaines"
        : `${minutesText(lastWeek)} la semaine dernière`
      : `${minutesText(thisWeek)} cette semaine${record ? ", un record" : ""}`;
  const week = weekRange(weeks[7]);
  const nIn = (kind: keyof typeof SAVED_MINUTES) => actions.reduce((sum, a) => (a.kind === kind && within(a.at, week.from, week.to) ? sum + a.n : sum), 0);
  return {
    id: "time",
    label: "Temps gagné grâce à l’assistant",
    figure: minutesFigure(minutesIn(cur)),
    trend: { dir, text },
    chart: {
      kind: "bars",
      label: "Temps gagné par semaine, 8 dernières semaines",
      points: weeks.map((w, i) => ({ start: w, value: series[i], text: weekText(w, minutesText(series[i])) })),
    },
    note: `Cette semaine : ${count(nIn("profileRead"), "profil lu", "profils lus")}, ${count(nIn("messageWritten"), "message rédigé", "messages rédigés")}, ${count(nIn("followUp"), "relance")}`,
    assistant: true,
  };
}
