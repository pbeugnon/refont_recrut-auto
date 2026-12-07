import type { FieldValues } from "../../../../packages/socle/domaine/data/fields";
import type { Need } from "../../../scoping/domaine/data/need";
import type { Campaign, Candidate, CandidateStatus, Conversation, Intent, PortraitVersion, Score } from "../../../../packages/socle/domaine/data/types";
import type { BaseCampaignDetail, BaseCampaignRow, CampaignsResponse, CampaignsSort, CampaignsState } from "../../domaine/base/types";
import { fold, formatNumber, joinFr } from "../../../../packages/socle/domaine/transverse/text";
import { profilesWithRole } from "./count";
import { NotFound, intParam, moveDays, moveMaybe, perSnapshot, withDb, type Snapshot } from "./shared";
import { count, dayLabel, dayOffset, firstWord, initialsOf, ofName, unique, whenLabel } from "./text";

// GET /campagnes?etat=all|live|closed&responsable=all|<id>&q=&tri=activity|created|title&decalage=0&limite=50&masquees=<id>,<id>
//   (masquees: campaigns deleted on the recruiter's computer, left out of rows and counts)
//   → CampaignsResponse: 00b « Campagnes », « Toute l’équipe » and « Les miennes », with the base.
// GET /campagnes/:id → BaseCampaignDetail: a campaign of the base shaped for the store (opened
//   from 00b, or reused from 01·0): its fiche, its need, its A Players and their conversations.
//
// The facts of the 480 campaigns are read once per snapshot; the words that depend on the time
// of the request (« il y a 20 min », « aujourd’hui 14 h ») are written for each request, for the
// page only.

/** The user of the POC: « Les miennes » when the whole team is shown. */
const ME = "pierre";

const STEP_LABELS = ["Cadrage", "Recherche", "Approche", "Entretiens", "Offre", "Signature"] as const;

const FIELD_COUNT = 11;

type EventKind =
  | "reply"
  | "approach"
  | "followUp"
  | "slots"
  | "draft"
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
  /** First name of the candidate concerned. */
  who?: string;
}

interface OpenOffer {
  status: "validation" | "envoyee" | "signature";
  who: string;
  validator: string;
}

interface CampaignFacts {
  id: string;
  name: string;
  title: string;
  kind: "cdi" | "mission";
  client?: string;
  owner: { id: string; name: string; initials: string };
  status: Campaign["status"];
  outcome?: "pourvue" | "arretee";
  stopReason?: string;
  origin: string;
  city: string;
  skills: string[];
  fields: FieldValues;
  eligible: number;
  readCount: number;
  createdAt: number;
  launchedAt?: number;
  closedAt?: number;
  lastActivityAt: number;
  counts: BaseCampaignRow["counts"];
  interested: number;
  interviewsHeld: number;
  /** Interviewer whose decision is awaited (an interview « à revoir » of a candidate still in interviews). */
  pendingDecision?: string;
  upcoming: { at: number; who: string }[];
  offer?: OpenOffer;
  anyOffer: boolean;
  signedAt?: number;
  /** First name of the candidate who signed the latest signed offer. */
  signedBy?: string;
  /** Latest events first. */
  events: CampaignEvent[];
  haystack: string;
}

// ---------- Facts, once per snapshot ----------
interface CampaignRowDb {
  id: string;
  name: string;
  title: string;
  kind: "cdi" | "mission";
  status: Campaign["status"];
  outcome: "pourvue" | "arretee" | null;
  stop_reason: string | null;
  origin: string;
  city: string;
  skills: string;
  fields_json: string;
  eligible: number;
  read_count: number;
  created_ms: number;
  launched_ms: number | null;
  closed_ms: number | null;
  last_activity_ms: number;
  owner_id: string;
  first_name: string;
  last_name: string;
  client: string | null;
}

const OFFER_RANK: Record<OpenOffer["status"], number> = { validation: 1, envoyee: 2, signature: 3 };

const EVENTS_KEPT = 40;


const factsOf = perSnapshot<Map<string, CampaignFacts>>((snap) =>
  withDb((db) => {
    const shift = snap.shiftDays;
    const all = <T>(sql: string) => db.prepare(sql).all() as unknown as T[];
    const facts = new Map<string, CampaignFacts>();
    const events = new Map<string, CampaignEvent[]>();
    const push = (campaignId: string, e: CampaignEvent) => {
      const list = events.get(campaignId);
      if (list) list.push(e);
      else events.set(campaignId, [e]);
    };

    for (const r of all<CampaignRowDb>(
      `SELECT c.id, c.name, c.title, c.kind, c.status, c.outcome, c.stop_reason, c.origin, c.city, c.skills, c.fields_json, c.eligible,
              c.read_count, c.created_ms, c.launched_ms, c.closed_ms, c.last_activity_ms, c.owner_id, t.first_name, t.last_name,
              co.name AS client
       FROM campaigns c JOIN team t ON t.id = c.owner_id LEFT JOIN companies co ON co.id = c.client_id`,
    )) {
      const owner = { id: r.owner_id, name: `${r.first_name} ${r.last_name}`, initials: initialsOf(r.first_name, r.last_name) };
      const skills = unique(JSON.parse(r.skills) as string[]);
      // The fiche exactly as typed (REC-212).
      const fields = JSON.parse(r.fields_json) as FieldValues;
      const createdAt = moveDays(r.created_ms, shift);
      const launchedAt = moveMaybe(r.launched_ms, shift);
      push(r.id, { at: createdAt, kind: "created" });
      if (launchedAt !== undefined) push(r.id, { at: launchedAt, kind: "launched" });
      facts.set(r.id, {
        id: r.id,
        name: r.name,
        title: r.title,
        kind: r.kind,
        ...(r.client ? { client: r.client } : {}),
        owner,
        status: r.status,
        ...(r.outcome ? { outcome: r.outcome } : {}),
        ...(r.stop_reason ? { stopReason: r.stop_reason } : {}),
        origin: r.origin,
        city: r.city,
        skills,
        fields,
        eligible: r.eligible,
        readCount: r.read_count,
        createdAt,
        launchedAt,
        closedAt: moveMaybe(r.closed_ms, shift),
        lastActivityAt: moveDays(r.last_activity_ms, shift),
        counts: { aPlayers: 0, approached: 0, replies: 0, interviews: 0 },
        interested: 0,
        interviewsHeld: 0,
        upcoming: [],
        anyOffer: false,
        events: [],
        // Name and client, title, location, skills, contract, seniority, sectors, owner (as the store's rows).
        haystack: fold(
          [r.name, r.title, r.client ?? "", r.city, fields.location ?? "", owner.name, ...skills, fields.contract ?? "", fields.seniority ?? "", fields.sectors ?? ""].join(" "),
        ),
      });
    }

    // A Players, approached, replies (the removed ones are not counted, as in the store).
    for (const r of all<{ campaign_id: string; a_players: number; approached: number; replies: number; interested: number }>(
      `SELECT campaign_id, count(*) AS a_players, coalesce(sum(approached_ms IS NOT NULL), 0) AS approached,
              coalesce(sum(replied_ms IS NOT NULL), 0) AS replies, coalesce(sum(intent = 'interested'), 0) AS interested
       FROM campaign_candidates WHERE removed_ms IS NULL GROUP BY campaign_id`,
    )) {
      const f = facts.get(r.campaign_id);
      if (!f) continue;
      f.counts.aPlayers = r.a_players;
      f.counts.approached = r.approached;
      f.counts.replies = r.replies;
      f.interested = r.interested;
    }

    // Interviews: candidates met, decisions awaited, the next ones.
    const interviewed = new Map<string, Set<string>>();
    const pending = new Map<string, { at: number; interviewer: string }>();
    for (const r of all<{ campaign_id: string; candidate_id: string; status: string; decision: string | null; scheduled_ms: number; stage: string; who: string; interviewer: string }>(
      `SELECT i.campaign_id, i.candidate_id, i.status, i.decision, i.scheduled_ms, cc.stage, p.first_name AS who, t.first_name AS interviewer
       FROM interviews i JOIN campaign_candidates cc ON cc.id = i.candidate_id JOIN profiles p ON p.id = cc.profile_id
       JOIN team t ON t.id = i.interviewer_id`,
    )) {
      const f = facts.get(r.campaign_id);
      if (!f || r.status === "annule") continue;
      const at = moveDays(r.scheduled_ms, shift);
      const met = interviewed.get(r.campaign_id) ?? new Set<string>();
      met.add(r.candidate_id);
      interviewed.set(r.campaign_id, met);
      if (r.status === "prevu") {
        f.upcoming.push({ at, who: r.who });
        continue;
      }
      f.interviewsHeld++;
      push(r.campaign_id, { at, kind: "interview", who: r.who });
      if (r.decision === "a_revoir" && r.stage === "entretien" && (pending.get(r.campaign_id)?.at ?? -Infinity) < at) pending.set(r.campaign_id, { at, interviewer: r.interviewer });
    }
    for (const [id, met] of interviewed) {
      const f = facts.get(id);
      if (f) f.counts.interviews = met.size;
    }
    for (const [id, p] of pending) {
      const f = facts.get(id);
      if (f) f.pendingDecision = p.interviewer;
    }

    // Offers.
    for (const r of all<{ campaign_id: string; status: string; created_ms: number; sent_ms: number | null; decided_ms: number | null; who: string; validator: string }>(
      `SELECT o.campaign_id, o.status, o.created_ms, o.sent_ms, o.decided_ms, p.first_name AS who, t.first_name AS validator
       FROM offers o JOIN campaign_candidates cc ON cc.id = o.candidate_id JOIN profiles p ON p.id = cc.profile_id
       JOIN team t ON t.id = o.validator_id`,
    )) {
      const f = facts.get(r.campaign_id);
      if (!f) continue;
      f.anyOffer = true;
      push(r.campaign_id, { at: moveDays(r.created_ms, shift), kind: "offerCreated", who: r.who });
      if (r.sent_ms !== null) push(r.campaign_id, { at: moveDays(r.sent_ms, shift), kind: "offerSent", who: r.who });
      if (r.decided_ms !== null && (r.status === "signee" || r.status === "refusee")) {
        const at = moveDays(r.decided_ms, shift);
        push(r.campaign_id, { at, kind: r.status === "signee" ? "offerSigned" : "offerRefused", who: r.who });
        if (r.status === "signee" && (f.signedAt ?? -Infinity) < at) {
          f.signedAt = at;
          f.signedBy = r.who;
        }
      }
      if (r.status === "validation" || r.status === "envoyee" || r.status === "signature") {
        if (!f.offer || OFFER_RANK[f.offer.status] < OFFER_RANK[r.status]) f.offer = { status: r.status, who: r.who, validator: r.validator };
      }
    }

    // Messages: approaches, follow-ups, slots, replies.
    const MESSAGE_EVENT: Record<string, EventKind> = { approche: "approach", relance: "followUp", creneaux: "slots", reponse: "reply" };
    for (const r of all<{ campaign_id: string; kind: string; sent_ms: number; who: string }>(
      `SELECT m.campaign_id, m.kind, m.sent_ms, p.first_name AS who
       FROM messages m JOIN campaign_candidates cc ON cc.id = m.candidate_id JOIN profiles p ON p.id = cc.profile_id`,
    )) {
      const kind = MESSAGE_EVENT[r.kind];
      if (kind) push(r.campaign_id, { at: moveDays(r.sent_ms, shift), kind, who: r.who });
    }

    // Drafts written by the assistant, profiles removed by the recruiter, portraits refined.
    for (const r of all<{ campaign_id: string; stage: string; last_activity_ms: number; removed_ms: number | null; who: string }>(
      `SELECT cc.campaign_id, cc.stage, cc.last_activity_ms, cc.removed_ms, p.first_name AS who
       FROM campaign_candidates cc JOIN profiles p ON p.id = cc.profile_id
       WHERE cc.stage = 'brouillon' OR cc.removed_ms IS NOT NULL`,
    )) {
      if (r.removed_ms !== null) push(r.campaign_id, { at: moveDays(r.removed_ms, shift), kind: "removed", who: r.who });
      else push(r.campaign_id, { at: moveDays(r.last_activity_ms, shift), kind: "draft", who: r.who });
    }
    for (const r of all<{ campaign_id: string; at_ms: number }>(
      `SELECT campaign_id, at_ms FROM events WHERE kind = 'portrait.affine' AND campaign_id IS NOT NULL`,
    )) {
      push(r.campaign_id, { at: moveDays(r.at_ms, shift), kind: "refined" });
    }

    // Scoping meetings.
    for (const r of all<{ campaign_id: string; held_ms: number }>(`SELECT campaign_id, held_ms FROM meetings`)) {
      push(r.campaign_id, { at: moveDays(r.held_ms, shift), kind: "meeting" });
    }

    for (const [id, list] of events) {
      const f = facts.get(id);
      if (!f) continue;
      list.sort((a, b) => b.at - a.at);
      f.events = list.slice(0, EVENTS_KEPT);
      f.upcoming.sort((a, b) => a.at - b.at);
    }
    return facts;
  }),
);

// ---------- Words of a row ----------
const ORIGIN_TEXT: Record<string, string> = {
  written: "Conversation commencée",
  voice: "Besoin dicté",
  meeting: "Réunion de cadrage",
  jobPosting: "Fiche de poste importée",
  reuse: "Reprise d’un projet",
};

function filledCount(fields: FieldValues): number {
  return Object.values(fields).filter((v) => typeof v === "string" && v.trim()).length;
}

/** « Mission, 6 mois » → « Mission de 6 mois »; « CDI » as typed. */
function contractText(f: CampaignFacts): string | undefined {
  const typed = f.fields.contract;
  if (f.kind === "mission") {
    const rest = typed?.replace(/^mission\s*,?\s*/iu, "").trim();
    return rest ? `Mission ${ofName(rest)}` : "Mission";
  }
  return typed;
}

/** « Lyon · CDI · 8 à 12 ans, Python et SQL, secteur banque » (00b), or what the scoping understood. Values as typed (REC-212). */
function summaryOf(f: CampaignFacts): string {
  if (f.status === "scoping") {
    const filled = filledCount(f.fields);
    return `${ORIGIN_TEXT[f.origin] ?? "Cadrage commencé"} · ${filled} ${filled > 1 ? "champs" : "champ"} sur ${FIELD_COUNT} compris`;
  }
  const sector = f.fields.sectors;
  const profile = [f.fields.seniority, f.skills.length ? joinFr(f.skills.slice(0, 3)) : undefined, sector ? `secteur ${sector}` : undefined]
    .filter(Boolean)
    .join(", ");
  return [f.fields.location ?? f.city, contractText(f), profile].filter(Boolean).join(" · ");
}

/** Furthest step the candidates reached (for a campaign stopped on the way). */
function reached(f: CampaignFacts): number {
  if (f.anyOffer) return 4;
  if (f.counts.interviews > 0) return 3;
  if (f.counts.approached > 0) return 2;
  if (f.launchedAt !== undefined) return 1;
  return 0;
}

function stepOf(f: CampaignFacts, now: number): Pick<BaseCampaignRow, "step" | "stepLabel" | "stepDetail"> {
  const at = (step: number, stepDetail: string, stepLabel: string = STEP_LABELS[step]) => ({ step, stepLabel, stepDetail });
  if (f.status === "scoping") return at(0, "Pas encore lancée");
  if (f.status === "searching") return at(1, `${formatNumber(f.readCount)} profils lus sur ${formatNumber(f.eligible)}`);
  if (f.status === "closed") {
    if (f.outcome === "pourvue") return at(5, f.signedAt !== undefined ? `Offre signée ${dayLabel(f.signedAt, now)}` : "Offre signée", "Poste pourvu");
    return at(reached(f), f.stopReason ?? "Projet arrêté", "Arrêtée");
  }
  // Signed, still in progress (closed about two days later): the hire comes before any open offer, as in the store.
  if (f.signedBy !== undefined) return at(5, `Embauche ${ofName(f.signedBy)} confirmée`);
  if (f.offer?.status === "signature") return at(5, `Offre acceptée par ${f.offer.who}, signature en cours`);
  if (f.offer?.status === "envoyee") return at(4, `Offre envoyée à ${f.offer.who}, réponse attendue`);
  if (f.offer?.status === "validation") return at(4, `Offre ${ofName(f.offer.who)} en validation chez ${f.offer.validator}`);
  if (f.counts.interviews > 0) {
    if (f.pendingDecision) return at(3, `Décision ${ofName(f.pendingDecision)} attendue`);
    const next = f.upcoming.find((u) => u.at > now);
    if (next) return at(3, `Prochain entretien ${whenLabel(next.at, now)}`);
    return at(3, count(f.interviewsHeld, "entretien mené", "entretiens menés"));
  }
  if (f.counts.approached > 0) {
    if (f.counts.replies === 0) return at(2, `${count(f.counts.approached, "message envoyé", "messages envoyés")}, pas encore de réponse`);
    if (f.interested === 0) return at(2, `${count(f.counts.replies, "réponse")}, pas encore d’intérêt`);
    return at(2, `${count(f.counts.replies, "réponse")}, dont ${count(f.interested, "intéressé·e", "intéressé·es")}`);
  }
  return at(2, `${count(f.counts.aPlayers, "A Player")} à approcher`);
}

const EVENT_TEXT: Record<EventKind, (who: string, n: number) => string> = {
  reply: (who, n) => (n > 1 ? `${n} réponses` : `Réponse ${ofName(who)}`),
  approach: (who, n) => (n > 1 ? "Messages envoyés" : `Message envoyé à ${who}`),
  followUp: (who, n) => (n > 1 ? `${n} relances envoyées` : `Relance envoyée à ${who}`),
  slots: (who, n) => (n > 1 ? `Créneaux proposés à ${n} personnes` : `Créneaux proposés à ${who}`),
  draft: (who, n) => (n > 1 ? `${n} brouillons prêts` : `Brouillon prêt pour ${who}`),
  removed: (who, n) => (n > 1 ? `${n} profils retirés` : `Profil ${ofName(who)} retiré`),
  refined: () => "Portrait affiné avec l’assistant",
  interview: (who, n) => (n > 1 ? `${n} entretiens` : `Entretien ${ofName(who)}`),
  offerCreated: (who) => `Offre rédigée pour ${who}`,
  offerSent: (who) => `Offre envoyée à ${who}`,
  offerSigned: (who) => `Offre signée par ${who}`,
  offerRefused: (who) => `Offre refusée par ${who}`,
  launched: () => "Lancée",
  created: () => "Commencée",
  meeting: () => "Réunion de cadrage",
};

interface LastActivity {
  /** The time the two lines speak of, the key of « Trier : dernière activité ». */
  at: number;
  /** Two short lines: « Entretien de Sarah » / « aujourd’hui 14 h », « 3 réponses » / « ce matin ». */
  text: [string, string];
}

function lastActivityOf(f: CampaignFacts, now: number): LastActivity {
  if (f.status === "closed") {
    const at = f.closedAt ?? f.lastActivityAt;
    return { at, text: [f.outcome === "pourvue" ? "Clôturée" : "Archivée", dayLabel(at, now)] };
  }
  // An interview still to come today is the campaign's news, and sorts as « now » (as in the store).
  const today = f.upcoming.find((u) => u.at > now && dayOffset(u.at, now) === 0);
  if (today) return { at: now, text: [`Entretien ${ofName(today.who)}`, whenLabel(today.at, now)] };
  const i = f.events.findIndex((e) => e.at <= now);
  if (i < 0) return { at: f.createdAt, text: ["Commencée", whenLabel(f.createdAt, now)] };
  const e = f.events[i];
  let n = 1;
  for (let j = i + 1; j < f.events.length && f.events[j].kind === e.kind && dayOffset(f.events[j].at, e.at) === 0; j++) n++;
  return { at: e.at, text: [EVENT_TEXT[e.kind](e.who ?? "", n), whenLabel(e.at, now)] };
}

/**
 * A row of 00b, with the folded text the search looked in: the screen counts the rows it shows in
 * place of the base's (a campaign reopened or closed there) with the same words as the server.
 */
type RowWithSearch = BaseCampaignRow & { search: string };

function rowOf(f: CampaignFacts, now: number, last: LastActivity): RowWithSearch {
  return {
    id: f.id,
    title: f.name,
    summary: summaryOf(f),
    owner: f.owner,
    status: f.status,
    ...(f.outcome ? { outcome: f.outcome } : {}),
    ...stepOf(f, now),
    counts: { ...f.counts },
    // The time the row shows, so that the screen merges its own campaigns in the same order.
    lastActivityAt: last.at,
    lastActivity: last.text,
    kind: f.kind,
    ...(f.client ? { client: f.client } : {}),
    createdAt: f.createdAt,
    ...(f.closedAt !== undefined ? { closedAt: f.closedAt } : {}),
    search: f.haystack,
  };
}

// ---------- GET /campagnes ----------
const isLive = (f: CampaignFacts) => f.status !== "closed";

interface Ranked {
  f: CampaignFacts;
  last: LastActivity;
}

const SORTS: Record<CampaignsSort, (a: Ranked, b: Ranked) => number> = {
  activity: (a, b) => b.last.at - a.last.at,
  created: (a, b) => b.f.createdAt - a.f.createdAt,
  title: (a, b) => a.f.name.localeCompare(b.f.name, "fr"),
};

export function campaignsBase(snap: Snapshot, params: URLSearchParams): CampaignsResponse {
  const started = performance.now();
  const now = Date.now();
  const stateParam = params.get("etat");
  const state: CampaignsState = stateParam === "live" || stateParam === "closed" ? stateParam : "all";
  const owner = params.get("responsable")?.trim() || "all";
  const sortParam = params.get("tri");
  const sort: CampaignsSort = sortParam === "created" || sortParam === "title" ? sortParam : "activity";
  const offset = intParam(params.get("decalage"), 0, 0, 100_000);
  const limit = intParam(params.get("limite"), 50, 1, 200);
  const tokens = fold(params.get("q") ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const me = owner === "all" ? ME : owner;

  const inState = (f: CampaignFacts) => state === "all" || (state === "live") === isLive(f);
  const matchesQuery = (f: CampaignFacts) => tokens.every((t) => f.haystack.includes(t));
  // Campaigns deleted on this computer (00b « Supprimer… »): the base is read-only, the screen says which.
  const hidden = new Set((params.get("masquees") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 1000));
  const asked = [...factsOf(snap).values()].filter((f) => !hidden.has(f.id) && matchesQuery(f));
  const ofOwner = owner === "all" ? asked : asked.filter((f) => f.owner.id === owner);

  // In progress first, then finished (« En cours », « Terminées »), each in the order asked. The last
  // activity depends on the time of the request: written once per request, for the sort and the rows.
  const rows = ofOwner
    .filter(inState)
    .map((f): Ranked => ({ f, last: lastActivityOf(f, now) }))
    .sort((a, b) => Number(isLive(b.f)) - Number(isLive(a.f)) || SORTS[sort](a, b) || a.f.id.localeCompare(b.f.id));
  const live = ofOwner.filter(isLive);
  return {
    total: rows.length,
    counts: {
      all: ofOwner.length,
      live: live.length,
      closed: ofOwner.length - live.length,
      mine: asked.filter((f) => f.owner.id === me && inState(f)).length,
      discussing: live.filter((f) => f.counts.replies > 0).length,
    },
    rows: rows.slice(offset, offset + limit).map(({ f, last }) => rowOf(f, now, last)),
    ms: Math.round(performance.now() - started),
  };
}

// ---------- GET /campagnes/:id ----------
interface CandidateRowDb {
  id: string;
  profile_id: string;
  match: number;
  why: string;
  status: CandidateStatus;
  stage: string;
  intent: Intent | null;
  approached_ms: number | null;
  removed_ms: number | null;
  name: string;
  role: string;
  company: string;
  city: string | null;
  years: number;
}

interface MessageRowDb {
  candidate_id: string;
  kind: string;
  direction: "in" | "out";
  sent_ms: number;
  body: string;
}

/** « dans six mois », « en début d’année », « plus tard » (as the reading of a reply in the store). */
function whenAsked(text: string): string {
  const m = text.match(/(?:dans|d’ici|d'ici)\s+(\S+ mois)/iu);
  if (m) return `dans ${m[1]}`;
  if (/janvier|début d’année/iu.test(text)) return "en début d’année";
  if (/février/iu.test(text)) return "en février";
  return "plus tard";
}

function readingSummary(name: string, intent: Intent, reply: string): string {
  const first = firstWord(name);
  if (intent === "interested") return `Intérêt confirmé. ${first} est prêt·e à en parler.`;
  if (intent === "later") return `Pas maintenant. ${first} demande à être recontacté·e ${whenAsked(reply)}.`;
  return `${first} n’est pas en recherche et décline pour l’instant.`;
}

function candidateOf(r: CandidateRowDb, messages: MessageRowDb[], shift: number): Candidate {
  const approach = messages.find((m) => m.direction === "out" && m.kind === "approche");
  const reply = messages.find((m) => m.direction === "in");
  const approached = r.status === "sent" || r.status === "replied";
  let conversation: Conversation | undefined;
  let score: Score | undefined;
  if (approached) {
    const sentMs = approach?.sent_ms ?? r.approached_ms;
    conversation = {
      sentAt: sentMs === null ? Date.now() : moveDays(sentMs, shift),
      sentText: approach?.body ?? "",
    };
    if (r.status === "replied" && reply) {
      const intent: Intent = r.intent ?? "interested";
      conversation.reply = { at: moveDays(reply.sent_ms, shift), text: reply.body };
      conversation.reading = { intent, summary: readingSummary(r.name, intent, reply.body), status: "done" };
      conversation.replyRead = true;
      // As in the store: A at an interested reply, B otherwise; C only when the recruiter set the person aside after interviews.
      score = r.stage === "ecarte" ? "C" : intent === "interested" ? "A" : "B";
    }
  }
  return {
    id: r.id,
    name: r.name,
    role: r.role,
    company: r.company,
    ...(r.city ? { location: r.city } : {}),
    years: r.years,
    why: r.why,
    match: r.match,
    // A reply that the base does not hold leaves the person « sent » (the store needs the reply to show it).
    status: r.status === "replied" && !reply ? "sent" : r.status,
    ...(conversation ? { conversation } : {}),
    ...(score ? { score } : {}),
    ...(r.removed_ms !== null ? { removedAt: moveDays(r.removed_ms, shift) } : {}),
  };
}

/** The need of a mission, with a query for each target named as a role of the base (counted live by /compter). */
function needOf(snap: Snapshot, json: string | null, f: CampaignFacts): Need | undefined {
  if (!json) return undefined;
  const need = JSON.parse(json) as Need;
  return {
    ...need,
    name: need.name ?? f.name,
    lines: need.lines ?? [],
    targets: (need.targets ?? []).map((t) => (t.query || profilesWithRole(snap, t.title) === 0 ? t : { ...t, query: { roles: [t.title] } })),
    tasks: need.tasks ?? [],
    evolution: need.evolution ?? [],
    common: need.common ?? [],
    toClarify: need.toClarify ?? [],
    internal: need.internal ?? [],
  };
}

export function campaignDetail(snap: Snapshot, rawId: string): BaseCampaignDetail {
  const id = rawId.replace(/^base-/, "");
  const f = factsOf(snap).get(id);
  if (!f) throw new NotFound("Projet inconnu");
  const shift = snap.shiftDays;
  return withDb((db) => {
    const extra = db.prepare(`SELECT need_json FROM campaigns WHERE id = ?`).get(id) as { need_json: string | null } | undefined;
    const rows = db
      .prepare(
        `SELECT cc.id, cc.profile_id, cc.match, cc.why, cc.status, cc.stage, cc.intent, cc.approached_ms, cc.removed_ms,
                p.name, p.role, p.company, p.city, p.years
         FROM campaign_candidates cc JOIN profiles p ON p.id = cc.profile_id
         WHERE cc.campaign_id = ? ORDER BY cc.match DESC, cc.added_ms, cc.id`,
      )
      .all(id) as unknown as CandidateRowDb[];
    const byCandidate = new Map<string, MessageRowDb[]>();
    for (const m of db.prepare(`SELECT candidate_id, kind, direction, sent_ms, body FROM messages WHERE campaign_id = ? ORDER BY sent_ms, id`).all(id) as unknown as MessageRowDb[]) {
      const list = byCandidate.get(m.candidate_id);
      if (list) list.push(m);
      else byCandidate.set(m.candidate_id, [m]);
    }

    const candidates = rows.map((r) => candidateOf(r, byCandidate.get(r.id) ?? [], shift));
    const kept = candidates.filter((x) => x.removedAt === undefined).length;
    const versions: PortraitVersion[] =
      f.launchedAt !== undefined ? [{ n: 1, at: f.launchedAt, origin: "launch", changes: [], filled: filledCount(f.fields), aPlayers: kept, eligible: f.eligible }] : [];
    const need = needOf(snap, extra?.need_json ?? null, f);

    const campaign: Campaign = {
      id: `base-${f.id}`,
      baseId: f.id,
      title: f.title,
      status: f.status,
      fields: { ...f.fields },
      additions: [],
      freshKeys: [],
      extractingKeys: [],
      messages: [],
      createdAt: f.createdAt,
      ...(f.launchedAt !== undefined ? { launchedAt: f.launchedAt } : {}),
      ...(f.status !== "scoping" ? { eligible: f.eligible } : {}),
      ...(f.status === "searching" ? { search: { read: f.readCount, total: f.eligible } } : {}),
      candidates,
      versions,
      ...(need ? { need } : {}),
      ownerId: f.owner.id,
    };
    return {
      campaign,
      owner: f.owner,
      profileIds: Object.fromEntries(rows.map((r) => [r.id, r.profile_id])),
    };
  });
}
