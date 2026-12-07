import { fieldText, filledCount, firstName, isApproached, selectedCandidates } from "../../../../packages/socle/domaine/data/campaign";
import { FIELDS, type FieldKey } from "../../../../packages/socle/domaine/data/fields";
import { agendaMeeting } from "../../../../modules/scoping/domaine/data/meeting";
import { understoodCount, type NeedOrigin } from "../../../../modules/scoping/domaine/data/need";
import type { PipelineState } from "../../../../packages/socle/web/data/pipeline";
import type { Offer, OfferStatus } from "../../../../packages/socle/domaine/data/pipeline/types";
import { fullName, member } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, CampaignStatus } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/domaine/data/user";
import { dayDiff, formatWhen } from "../../../../packages/socle/domaine/dates";
import type { BaseCampaignRow, CampaignsSort, CampaignsState } from "../../../../modules/sourcing/domaine/base/types";
import { DEMO_DURATION } from "../../../../modules/scoping/domaine/reunion/script";
import { fold, formatNumber } from "../../../../packages/socle/domaine/transverse/text";
import { hasReusableNeed } from "../../../../modules/scoping/web/composants/arrivee/reuse";
import { campaignPath } from "../../../../packages/socle/web/composants/Sidebar";
import { capitalize, count, dayLabel, matchesTokens, ofName, whenLabel } from "./text";

// Speedway 00b « Campagnes »: one row of the table, whether the campaign lives in the store (the
// demo story, the campaigns created in this browser) or in the Speedway base (the team's 480
// campaigns). Store rows are derived here with the rules the base follows (server/base/campaigns.ts),
// so that both kinds read and sort alike.

/** The user of the POC: « Les miennes », and the owner of a campaign without `ownerId`. */
export const ME = "pierre";

export const PAGE = 50;

/** Cadrage · Recherche · Approche · Entretiens · Offre · Signature. */
export const STEP_LABELS = ["Cadrage", "Recherche", "Approche", "Entretiens", "Offre", "Signature"] as const;

export interface RowOwner {
  id: string;
  name: string;
  initials: string;
  me: boolean;
}

export interface RowStage {
  /** 0–5. In progress: the steps before are done, this one is current. Closed: every step up to this one is done. */
  step: number;
  /** « Entretiens », « Poste pourvu », « Arrêtée ». */
  label: string;
  detail: string;
}

export interface RowCounts {
  aPlayers: number;
  approached: number;
  replies: number;
  interviews: number;
}

export interface CampaignRow {
  /** « store:<id> » or « base:<id> ». */
  key: string;
  /** The campaign of the store behind the row: a local one, or a campaign of the base already opened. */
  campaignId?: string;
  /** Its id in data/speedway.db. */
  baseId?: string;
  title: string;
  summary: string;
  owner: RowOwner;
  status: CampaignStatus;
  /** « En cours » (cadrages included) or « Terminées ». */
  live: boolean;
  stage: RowStage;
  /** Undefined while scoping: « Les chiffres apparaîtront au lancement ». */
  counts?: RowCounts;
  /** « Entretien de Sarah » / « aujourd’hui 14 h ». */
  lastActivity: [string, string];
  activityAt: number;
  createdAt: number;
  /** In progress with at least one reply (« dont 3 avec des candidats en discussion »). */
  discussing: boolean;
  /** Folded text the search looks in. Never the diploma. */
  haystack: string;
  /** Where the title leads. */
  path: string;
  /** « Dupliquer » is offered: the campaign has a need to start from. */
  reusable: boolean;
  /** Can be closed or reopened from the menu (not a scoping draft). */
  launched: boolean;
  /** The row of the base, for a campaign of the base. */
  base?: BaseCampaignRow;
}

// ---------- Owner ----------
function ownerOf(id: string, known?: BaseCampaignRow["owner"]): RowOwner {
  if (id === ME) {
    // As in the sidebar: the name of Mon compte, so that a change there shows here.
    const typed = `${CURRENT_USER.firstName} ${CURRENT_USER.lastName}`.trim();
    const m = member(ME);
    const name = typed || fullName(m);
    const initials = `${CURRENT_USER.firstName[0] ?? ""}${CURRENT_USER.lastName[0] ?? ""}`.toLocaleUpperCase("fr") || `${m.firstName[0]}${m.lastName[0]}`;
    return { id, name, initials, me: true };
  }
  const m = member(id);
  // `member` answers Pierre for an id it does not know: the base knows the name then.
  if (m.id !== id) return { id, name: known?.name ?? "Membre de l’équipe", initials: known?.initials ?? "?", me: false };
  return { id, name: fullName(m), initials: `${m.firstName[0]}${m.lastName[0]}`.toLocaleUpperCase("fr"), me: false };
}

// ---------- Title and summary ----------
/** The name a campaign goes by in the table. A campaign of the base keeps the name the base gives it. */
export function rowTitle(c: Campaign): string {
  const title = capitalize(c.title);
  const name = capitalize(c.need?.name);
  return (c.baseId ? (name ?? title) : (title ?? name)) ?? "Sans titre";
}

const ORIGIN_TEXT: Record<NeedOrigin, string> = {
  written: "Conversation commencée",
  voice: "Besoin dicté",
  meeting: "Réunion de cadrage",
  jobPosting: "Fiche de poste importée",
  reuse: "Reprise d’un projet",
};

/** « Lyon · CDI · 8 à 12 ans d’expé, Python et SQL, secteur banque »: values as typed (REC-212). */
function summaryOf(c: Campaign, title: string): string {
  if (c.status === "scoping") {
    const origin = ORIGIN_TEXT[c.need?.origin ?? "written"];
    if (c.need) {
      const n = understoodCount(c.need);
      return n > 0 ? `${origin} · ${count(n, "élément compris", "éléments compris")}` : origin;
    }
    const n = filledCount(c);
    return `${origin} · ${count(n, "champ")} sur ${FIELDS.length} compris`;
  }
  const v = (k: FieldKey) => fieldText(c, k);
  const sector = v("sectors");
  const profile = [v("seniority"), v("skills"), sector && `secteur ${sector}`, v("companyTypes")].filter(Boolean).join(", ");
  const client = c.need?.client && !title.includes(c.need.client) ? c.need.client : undefined;
  return [client, v("location"), v("contract"), profile].filter(Boolean).join(" · ");
}

function haystackOf(c: Campaign, title: string, owner: RowOwner): string {
  const keys: FieldKey[] = ["location", "skills", "sectors", "contract", "seniority", "languages", "companyTypes"];
  return fold([title, c.title ?? "", c.need?.name ?? "", c.need?.client ?? "", ...keys.map((k) => fieldText(c, k) ?? ""), owner.name].join(" "));
}

// ---------- Stage ----------
const OFFER_RANK: Record<OfferStatus, number> = {
  refused: 0,
  draft: 1,
  changes_requested: 2,
  validation: 3,
  validated: 4,
  sent: 5,
  accepted: 6,
  signing: 7,
  hired: 8,
};

const OFFER_TEXT: Record<OfferStatus, (who: string, validator: string) => string> = {
  draft: (who) => `Offre ${ofName(who)} en rédaction`,
  changes_requested: (who) => `Modification demandée sur l’offre ${ofName(who)}`,
  validation: (who, validator) => `Offre ${ofName(who)} en validation chez ${validator}`,
  validated: (who) => `Offre ${ofName(who)} validée, à envoyer`,
  sent: (who) => `Offre envoyée à ${who}, réponse attendue`,
  accepted: (who) => `Offre acceptée par ${who}`,
  refused: (who) => `Offre refusée par ${who}`,
  signing: (who) => `Offre acceptée par ${who}, signature en cours`,
  hired: (who) => `Embauche ${ofName(who)} confirmée`,
};

/** Where the scoping of a campaign stands; for a scoping meeting (01c–01e), its state. Also used by 01·0 « Brouillons ». */
export function scopingDetail(c: Campaign, now: number): string {
  const m = c.meeting;
  if (!m) return "Pas encore lancée";
  // Played to its end in 01d (« Réunion terminée · 42:00 ») without « Terminer et préparer la fiche ».
  if ((m.status === "live" || m.status === "paused") && m.elapsed >= DEMO_DURATION) return "Réunion terminée · fiche à préparer";
  if (m.status === "live") return "Enregistrement en cours";
  if (m.status === "paused") return "Enregistrement en pause";
  if (m.status === "done") return m.sentForValidationAt ? "Fiche envoyée pour validation" : "Fiche pré-remplie · à valider";
  const at = m.scheduledAt ?? agendaMeeting(m.meetingId, now)?.start;
  return at ? `Réunion programmée · ${formatWhen(at)}` : "Pas encore lancée";
}

interface Facts {
  c: Campaign;
  now: number;
  counts: RowCounts;
  who: (candidateId: string) => string;
  offers: Offer[];
  interviews: PipelineState["interviews"];
  proposals: PipelineState["proposals"];
  unread: number;
  drafts: number;
  interested: number;
}

function interviewsDetail(f: Facts): string {
  // Replies to read first, then the decision awaited (spec §4.7, as approachDetail).
  if (f.unread > 0) return `${count(f.unread, "réponse")} à lire`;
  const pending = f.interviews.filter((i) => i.status === "done" && !i.decision).sort((a, b) => b.start - a.start)[0];
  if (pending) return `Décision ${ofName(member(pending.interviewerId).firstName)} attendue`;
  const next = f.interviews.filter((i) => i.status !== "done" && i.start > f.now).sort((a, b) => a.start - b.start)[0];
  if (next) return `Prochain entretien ${whenLabel(next.start, f.now)}`;
  const slots = f.proposals.filter((p) => p.status === "sent");
  if (slots.length === 1) return `Créneaux proposés à ${f.who(slots[0].candidateId)}`;
  if (slots.length > 1) return `Créneaux proposés à ${slots.length} personnes`;
  return count(f.interviews.filter((i) => i.status === "done").length, "entretien mené", "entretiens menés");
}

function approachDetail(f: Facts): string {
  const { approached, replies, aPlayers } = f.counts;
  if (f.unread > 0) return `${count(f.unread, "réponse")} à lire`;
  if (f.drafts > 0) return `${count(f.drafts, "brouillon")} à relire`;
  if (approached > 0 && replies === 0) return `${count(approached, "message envoyé", "messages envoyés")}, pas encore de réponse`;
  if (replies > 0) return f.interested === 0 ? `${count(replies, "réponse")}, pas encore d’intérêt` : `${count(replies, "réponse")}, dont ${count(f.interested, "intéressé·e", "intéressé·es")}`;
  return `${count(aPlayers, "A Player")} à approcher`;
}

/** Furthest step the candidates reached (for a campaign stopped on the way). */
function reachedOf(f: Facts, known?: BaseCampaignRow): number {
  const local = f.offers.length ? 4 : f.interviews.length ? 3 : f.counts.approached > 0 ? 2 : f.c.launchedAt ? 1 : 0;
  // A campaign of the base: the interviews and offers the base knew are not in the store's pipeline.
  return Math.max(local, known?.step ?? 0);
}

function localStage(f: Facts, filledOffer: Offer | undefined, known?: BaseCampaignRow): RowStage {
  const { c, now } = f;
  if (c.status === "scoping") return { step: 0, label: "Cadrage", detail: scopingDetail(c, now) };
  if (c.status === "closed") {
    if (filledOffer) return { step: 5, label: "Poste pourvu", detail: filledOffer.hiredAt ? `Offre signée ${dayLabel(filledOffer.hiredAt, now)}` : "Offre signée" };
    return { step: reachedOf(f, known), label: "Arrêté", detail: "Projet arrêté" };
  }
  if (c.status === "searching") {
    const s = c.search;
    return { step: 1, label: "Recherche", detail: s ? `${formatNumber(s.read)} profils lus sur ${formatNumber(s.total)}` : "Recherche en cours" };
  }
  const best = f.offers.filter((o) => o.status !== "refused").sort((a, b) => OFFER_RANK[b.status] - OFFER_RANK[a.status])[0];
  if (best) {
    const text = OFFER_TEXT[best.status](f.who(best.candidateId), member(best.validatorId).firstName);
    return best.status === "signing" || best.status === "hired" ? { step: 5, label: "Signature", detail: text } : { step: 4, label: "Offre", detail: text };
  }
  if (f.interviews.length || f.proposals.some((p) => p.status === "sent")) return { step: 3, label: "Entretiens", detail: interviewsDetail(f) };
  return { step: 2, label: "Approche", detail: approachDetail(f) };
}

/** The stage of a store campaign; for a campaign of the base, reconciled with what the base knew. */
function stageOf(f: Facts, filledOffer: Offer | undefined, known?: BaseCampaignRow): RowStage {
  const local = localStage(f, filledOffer, known);
  if (!known) return local;
  const base = { step: known.step, label: known.stepLabel, detail: known.stepDetail };
  if (f.c.status === "closed") return known.status === "closed" && !filledOffer ? base : local;
  if (known.status === "closed") {
    // Closed in the base, reopened here.
    const step = Math.min(5, Math.max(1, reachedOf(f, known)));
    return { step, label: STEP_LABELS[step], detail: "Projet rouvert" };
  }
  // In progress on both sides: the base may know interviews and offers the store does not.
  return known.status === f.c.status && known.step > local.step ? base : local;
}

// ---------- Last activity ----------
type EventKind =
  | "reply"
  | "approach"
  | "followUp"
  | "slots"
  | "removed"
  | "refined"
  | "interview"
  | "offerCreated"
  | "offerSent"
  | "offerSigned"
  | "offerRefused"
  | "launched"
  | "created"
  | "meeting";

interface CampaignEvent {
  at: number;
  kind: EventKind;
  who?: string;
}

const EVENT_TEXT: Record<EventKind, (who: string, n: number) => string> = {
  reply: (who, n) => (n > 1 ? `${n} réponses` : `Réponse ${ofName(who)}`),
  approach: (who, n) => (n > 1 ? "Messages envoyés" : `Message envoyé à ${who}`),
  followUp: (who, n) => (n > 1 ? `${n} relances envoyées` : `Relance envoyée à ${who}`),
  slots: (who, n) => (n > 1 ? `Créneaux proposés à ${n} personnes` : `Créneaux proposés à ${who}`),
  removed: (who, n) => (n > 1 ? `${n} profils retirés` : `Profil ${ofName(who)} retiré`),
  refined: () => "Portrait affiné avec l’assistant",
  interview: (who, n) => (n > 1 ? `${n} entretiens` : `Entretien ${ofName(who)}`),
  offerCreated: (who) => `Offre rédigée pour ${who}`,
  offerSent: (who) => `Offre envoyée à ${who}`,
  offerSigned: (who) => `Offre signée par ${who}`,
  offerRefused: (who) => `Offre refusée par ${who}`,
  launched: () => "Lancé",
  created: () => "Commencé",
  meeting: () => "Réunion de cadrage",
};

function eventsOf(c: Campaign, p: PipelineState, who: (candidateId: string) => string): CampaignEvent[] {
  const events: CampaignEvent[] = [{ at: c.createdAt, kind: "created" }];
  if (c.launchedAt) events.push({ at: c.launchedAt, kind: "launched" });
  if (c.meeting?.startedAt) events.push({ at: c.meeting.startedAt, kind: "meeting" });
  for (const x of c.candidates) {
    const name = firstName(x.name);
    if (x.removedAt) events.push({ at: x.removedAt, kind: "removed", who: name });
    if (x.conversation) {
      events.push({ at: x.conversation.sentAt, kind: "approach", who: name });
      if (x.conversation.reply) events.push({ at: x.conversation.reply.at, kind: "reply", who: name });
    }
  }
  for (const v of c.versions) if (v.origin === "assistant") events.push({ at: v.at, kind: "refined" });
  for (const s of p.proposals) if (s.campaignId === c.id && s.sentAt && s.status !== "cancelled") events.push({ at: s.sentAt, kind: "slots", who: who(s.candidateId) });
  for (const i of p.interviews) if (i.campaignId === c.id && i.status === "done") events.push({ at: i.start, kind: "interview", who: who(i.candidateId) });
  for (const r of p.relations)
    if (r.campaignId === c.id) for (const s of r.steps) if (s.status === "sent" && s.at) events.push({ at: s.at, kind: "followUp", who: who(r.candidateId) });
  for (const o of p.offers) {
    if (o.campaignId !== c.id) continue;
    const name = who(o.candidateId);
    if (o.history[0]) events.push({ at: o.history[0].at, kind: "offerCreated", who: name });
    if (o.sentAt) events.push({ at: o.sentAt, kind: "offerSent", who: name });
    if (o.hiredAt) events.push({ at: o.hiredAt, kind: "offerSigned", who: name });
    if (o.reply?.reading === "refused") events.push({ at: o.reply.at, kind: "offerRefused", who: name });
  }
  return events.sort((a, b) => b.at - a.at);
}

// ---------- Store row ----------
export interface StoreRowContext {
  pipeline: PipelineState;
  now: number;
  /** When the campaign was closed from this screen (memo.ts). */
  closedAt?: number;
  /** For a campaign of the base: its row as the base last gave it. */
  known?: BaseCampaignRow;
}

export function storeRow(c: Campaign, ctx: StoreRowContext): CampaignRow {
  const { pipeline, now, known } = ctx;
  const title = rowTitle(c);
  const owner = ownerOf(c.ownerId ?? known?.owner.id ?? ME, known?.owner);
  const byId = new Map(c.candidates.map((x) => [x.id, x]));
  const who = (candidateId: string) => firstName(byId.get(candidateId)?.name ?? "");
  const selected = selectedCandidates(c);
  const interviews = pipeline.interviews.filter((i) => i.campaignId === c.id);
  const proposals = pipeline.proposals.filter((s) => s.campaignId === c.id && s.status !== "cancelled");
  const offers = pipeline.offers.filter((o) => o.campaignId === c.id);
  const replied = selected.filter((x) => x.status === "replied");
  const counts: RowCounts = {
    aPlayers: selected.length,
    approached: selected.filter(isApproached).length,
    replies: replied.length,
    interviews: Math.max(new Set(interviews.map((i) => i.candidateId)).size, known?.counts.interviews ?? 0),
  };
  const facts: Facts = {
    c,
    now,
    counts,
    who,
    offers,
    interviews,
    proposals,
    unread: replied.filter((x) => !x.conversation?.replyRead).length,
    drafts: selected.filter((x) => x.status === "draft_ready" && x.draft && !x.draft.reviewed).length,
    interested: replied.filter((x) => x.conversation?.reading?.status === "done" && x.conversation.reading.intent === "interested").length,
  };
  const filledOffer = offers.find((o) => o.status === "hired");
  const stage = stageOf(facts, filledOffer, known);
  const live = c.status !== "closed";

  const events = eventsOf(c, pipeline, who);
  const past = events.filter((e) => e.at <= now);
  const latest = past[0]?.at ?? c.createdAt;
  const upcoming = interviews
    .filter((i) => i.status !== "done" && i.start > now && dayDiff(i.start, now) === 0)
    .sort((a, b) => a.start - b.start)[0];

  let lastActivity: [string, string];
  let activityAt = latest;
  if (!live && known?.status === "closed" && !filledOffer && ctx.closedAt === undefined) {
    // Closed in the base: the base knows when.
    lastActivity = known.lastActivity;
    activityAt = known.lastActivityAt;
  } else if (!live) {
    const closedAt = ctx.closedAt ?? filledOffer?.hiredAt ?? latest;
    lastActivity = [filledOffer ? "Clôturé" : "Archivé", dayLabel(closedAt, now)];
    activityAt = Math.max(closedAt, latest);
  } else if (c.status === "scoping") {
    const met = past.find((e) => e.kind === "meeting");
    lastActivity = met ? ["Réunion de cadrage", whenLabel(met.at, now)] : ["Commencé", whenLabel(c.createdAt, now)];
  } else if (upcoming) {
    // An interview still to come today is the campaign's news, and sorts as « now ».
    lastActivity = [`Entretien ${ofName(who(upcoming.candidateId))}`, whenLabel(upcoming.start, now)];
    activityAt = now;
  } else if (past[0]) {
    const e = past[0];
    let n = 1;
    for (let j = 1; j < past.length && past[j].kind === e.kind && dayDiff(past[j].at, e.at) === 0; j++) n++;
    lastActivity = [EVENT_TEXT[e.kind](e.who ?? "", n), whenLabel(e.at, now)];
  } else {
    lastActivity = ["Commencé", whenLabel(c.createdAt, now)];
  }

  return {
    key: `store:${c.id}`,
    campaignId: c.id,
    ...(c.baseId ? { baseId: c.baseId } : {}),
    title,
    summary: summaryOf(c, title),
    owner,
    status: c.status,
    live,
    stage,
    ...(c.status === "scoping" ? {} : { counts }),
    lastActivity,
    activityAt,
    createdAt: c.createdAt,
    discussing: live && counts.replies > 0,
    haystack: haystackOf(c, title, owner),
    path: campaignPath(c),
    // As in 01·0 « Reprendre une campagne »: a need to start from, and a name (not a « Sans titre »
    // draft). A campaign of the base always has one: its need, or its fiche (needFromFields).
    reusable: c.baseId ? c.status !== "scoping" : hasReusableNeed(c) && !!(c.title?.trim() || c.need?.name?.trim()),
    launched: c.status !== "scoping",
    ...(known ? { base: known } : {}),
  };
}

// ---------- Base row ----------
/** A row as the base sends it, with `search`: the folded text the server looked in (server/base/campaigns.ts). */
export type SearchedBaseRow = BaseCampaignRow & { search?: string };

/** A row of the base as the table shows it; `opened` is the store copy when it was opened already. */
export function baseRowView(r: SearchedBaseRow, opened?: Campaign): CampaignRow {
  const live = r.status !== "closed";
  return {
    key: `base:${r.id}`,
    ...(opened ? { campaignId: opened.id } : {}),
    baseId: r.id,
    title: r.title,
    summary: r.summary,
    owner: { ...r.owner, me: r.owner.id === ME },
    status: r.status,
    live,
    stage: { step: r.step, label: r.stepLabel, detail: r.stepDetail },
    ...(r.status === "scoping" ? {} : { counts: r.counts }),
    lastActivity: r.lastActivity,
    activityAt: r.lastActivityAt,
    createdAt: r.createdAt,
    discussing: live && r.counts.replies > 0,
    // What the server searched: a row shown in place of this one is taken off the base's counts
    // (`tally`) exactly when the base counted it. Rebuilt from the row for a row kept from before.
    haystack: r.search ?? fold([r.title, r.summary, r.owner.name, r.client ?? ""].join(" ")),
    // GET /campagnes/:id gives the store id « base-<id> », without a meeting: cadrage or candidats.
    path: opened ? campaignPath(opened) : `/campagnes/base-${r.id}/${r.status === "scoping" ? "cadrage" : "candidats"}`,
    // As in 01·0: a mission of the base carries its need, a CDI its fiche (needFromFields).
    reusable: r.status !== "scoping",
    launched: r.status !== "scoping",
    base: r,
  };
}

// ---------- Order, filters, counts ----------
export type RowComparator = (a: CampaignRow, b: CampaignRow) => number;

/** The orders of the base (server/base/campaigns.ts SORTS), inside each group. */
export function comparator(sort: CampaignsSort): RowComparator {
  const tie = (a: CampaignRow, b: CampaignRow) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  if (sort === "created") return (a, b) => b.createdAt - a.createdAt || tie(a, b);
  if (sort === "title") return (a, b) => a.title.localeCompare(b.title, "fr") || tie(a, b);
  return (a, b) => b.activityAt - a.activityAt || tie(a, b);
}

export interface ListFilters {
  state: CampaignsState;
  /** "all", or a member id (« Les miennes » = ME). */
  owner: string;
  q: string;
  sort: CampaignsSort;
}

export function inState(state: CampaignsState, live: boolean): boolean {
  return state === "all" || (state === "live") === live;
}

export function rowMatches(r: CampaignRow, f: ListFilters, tokens: string[]): boolean {
  return inState(f.state, r.live) && (f.owner === "all" || r.owner.id === f.owner) && matchesTokens(r.haystack, tokens);
}

export interface Counts {
  all: number;
  live: number;
  closed: number;
  /** With the state filter, without the owner filter (« Les miennes · 5 »). */
  mine: number;
  /** Among `live`: at least one reply. */
  discussing: number;
}

export const NO_COUNTS: Counts = { all: 0, live: 0, closed: 0, mine: 0, discussing: 0 };

/** What `rows` add to the counts of the filters, counted as the base counts (CampaignsResponse.counts). */
export function tally(rows: CampaignRow[], f: Pick<ListFilters, "state" | "owner">, tokens: string[]): Counts {
  const c = { ...NO_COUNTS };
  for (const r of rows) {
    if (!matchesTokens(r.haystack, tokens)) continue;
    if (r.owner.id === ME && inState(f.state, r.live)) c.mine++;
    if (f.owner !== "all" && r.owner.id !== f.owner) continue;
    c.all++;
    if (r.live) {
      c.live++;
      if (r.discussing) c.discussing++;
    } else c.closed++;
  }
  return c;
}

/** `a + sign × b`, never below 0 (a guard: a count of the filters is never negative). */
export function addCounts(a: Counts, b: Counts, sign = 1): Counts {
  const add = (x: number, y: number) => Math.max(0, x + sign * y);
  return {
    all: add(a.all, b.all),
    live: add(a.live, b.live),
    closed: add(a.closed, b.closed),
    mine: add(a.mine, b.mine),
    discussing: add(a.discussing, b.discussing),
  };
}
