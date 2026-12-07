// Shapes exchanged with /api/base: the read-only API that the dev server (server/base.ts) serves
// over data/speedway.db, the fictitious Speedway base (npm run base). Shared by the server and
// the screens; every timestamp is already moved to today's calendar by the server.

import type { TargetQuery } from "../../../scoping/domaine/data/need";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import type { Profile } from "../../../../packages/socle/domaine/profiles";
import type { BaseEntry, Criterion, Filters, Hits } from "../transverse/search";

/** Where a profile of the base stands with Diametral. */
export type BaseSituation = "campaign" | "contacted" | "aside" | "never";

/** Step of a candidate in a campaign of the base (column campaign_candidates.stage). */
export type BaseStage =
  | "a_approcher"
  | "brouillon"
  | "approche"
  | "relance"
  | "repondu"
  | "mis_de_cote"
  | "creneaux"
  | "entretien"
  | "ecarte"
  | "offre"
  | "embauche"
  | "retire";

export type BaseIntent = "interested" | "later" | "not_interested";

/** A campaign of the team in which the profile is (or was) an A Player. */
export interface BaseMembership {
  campaignId: string;
  /** « Mission data · Caisse Rhodanienne », « Contrôleur·se de gestion ». */
  campaignName: string;
  /** Campaign in progress (active or searching). */
  live: boolean;
  /** Who leads the campaign, first and last name. */
  owner: string;
  match: number;
  stage: BaseStage;
  intent?: BaseIntent;
  approachedAt?: number;
  lastActivityAt: number;
}

/** « À relancer » or « À reprendre » (column relations). */
export interface BaseRelation {
  kind: "relance" | "a_reprendre";
  reason: string;
  resumeAt?: number;
  owner: string;
}

export interface BaseInfo {
  situation: BaseSituation;
  /** Campaigns in progress where the profile is an A Player. */
  live: number;
  /** Sent with a page of results and with a full profile, not with every entry. */
  memberships?: BaseMembership[];
  relation?: BaseRelation;
}

export interface BaseStatus {
  available: true;
  version: number;
  seed: string;
  /** Day the base was generated for (YYYY-MM-DD). */
  anchorDay: string;
  /** Days added to every date of the base to land on today (0 when generated today). */
  shiftDays: number;
  total: number;
  counts: Record<string, number>;
  /** Every skill of the base, the most frequent first (vocabulary of the search). */
  skills: string[];
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface BaseFacets {
  seniority: FacetOption[];
  languages: FacetOption[];
  sectors: FacetOption[];
  companies: FacetOption[];
  situation: FacetOption[];
}

export interface SearchRequest {
  criteria: Criterion[];
  filters: Filters;
  freeText: string;
  limit: number;
  /** People already known to the screen (campaign candidates of the store): skipped by the base. */
  exclude: string[];
}

export interface SearchResult {
  entry: BaseEntry;
  score: number;
  hits: Hits;
}

export interface SearchResponse {
  total: number;
  results: SearchResult[];
  /** Time spent by the server, for the curious. */
  ms: number;
}

export interface ProfileDetail {
  candidate: Candidate;
  profile: Profile;
  base: BaseInfo;
}

// ---------- 19 · Monitoring ----------
export type StatsPeriod = "7" | "30" | "90" | "all";

export interface StatsKpis {
  activeCampaigns: number;
  newCampaigns: number;
  messages: number;
  /** Change in percent against the previous period; null for « depuis le début ». */
  messagesDelta: number | null;
  rate: number;
  /** Change in points against the previous period. */
  rateDelta: number | null;
  interviews: number;
  thirdInterviews: number;
  hires: number;
  inSignature: number;
  /** Median days from the approach to the offer. */
  medianDays: number | null;
  medianDelta: number | null;
}

export interface StatsRecruiter {
  id: string;
  name: string;
  campaigns: number;
  messages: number;
  rate: number;
  interviews: number;
  hires: number;
}

export interface Stats {
  kpis: StatsKpis;
  funnel: { label: string; value: number }[];
  /**
   * Among the offers made in the period (funnel « Offre »), those accepted (in signature or signed).
   * Not « Embauche », which counts signatures of the period, offers made earlier included.
   */
  offersAccepted?: number;
  /** Percentages: approach → reply, reply → interview, offer → hire. */
  conversions: [number, number, number];
  weeks: { start: number; sent: number; replies: number }[];
  base: {
    total: number;
    growth: number;
    seniority: { label: string; value: number }[];
    locations: { label: string; value: number }[];
    otherLocations: number;
    sectors: { label: string; value: number }[];
    skills: { label: string; value: number }[];
    /** Percent read less than 3 months ago, 3 to 12 months, more than a year. */
    freshness: [number, number, number];
    situation: Record<BaseSituation, number>;
  };
  assistant: {
    untouchedDrafts: number;
    correctedReadings: number;
    corrections: number;
    replies: number;
    fieldsPerScoping: number;
    messagesPerScoping: number;
    meetingsWithoutTranscript: number;
  };
  team: StatsRecruiter[];
  /** Campaigns offered by the « Campagnes » filter: in progress, or with activity in the period. */
  campaigns: { id: string; name: string; ownerId: string }[];
}

// ---------- Speedway: « Le besoin » counted in the base (01·0, 01, 01b, 01e) ----------

/** POST /compter. Every target is counted; the totals only cover the targets with `checked` true. */
export interface CountRequest {
  targets: { id: string; query: TargetQuery; checked: boolean }[];
  /** Years of experience asked (01 « Expérience attendue »); max 20 means « 20 ans et plus ». */
  experience?: { min: number; max: number };
}

export interface CountResponse {
  /** Matching profiles per target id, for the experience range. */
  perTarget: Record<string, number>;
  /** Distinct profiles matching at least one checked target (« 47 profils de votre base correspondent »). */
  total: number;
  /** Among `total`: already in contact with Diametral (approached, or in a live campaign). */
  inContact: number;
  /** Among `total`: in « À reprendre » (a reminder or a relation to resume). */
  toResume: number;
  /** Rough number of profiles left to analyse outside the base (« environ 315 profils sur LinkedIn »). */
  linkedin: number;
  ms: number;
}

// ---------- Speedway 01e « D’abord chez Diametral »: the agency's own consultants ----------

/** GET /consultants?competences=a,b&metiers=x,y&disponible_avant=<ms>&limite=n */
export interface ConsultantsRequest {
  /** Matched against the consultant's skills (any of them). */
  skills?: string[];
  /** Matched against the consultant's role (any of them, accent- and case-blind). */
  roles?: string[];
  /** Free on or before this date (end of mission, or between two missions). */
  availableBy?: number;
  limit?: number;
}

export interface BaseConsultant {
  id: string;
  /** « Julien Ravel ». */
  name: string;
  /** « Julien R. », as the screens show a colleague. */
  shortName: string;
  initials: string;
  role: string;
  years: number;
  skills: string[];
  city: string;
  status: "mission" | "intercontrat";
  /** « libre le 5 janvier », « fin de mission le 19 décembre », « disponible ». */
  availability: string;
  availableAt: number;
  /** Daily rate, €. */
  tjm: number;
  /** Client of the current mission. */
  client?: string;
  /** What answered the request (sent when skills or roles were asked): the role, and the skills asked that the consultant has. */
  matched?: { role?: string; skills: string[] };
}

export interface ConsultantsResponse {
  total: number;
  results: BaseConsultant[];
  /** Time spent by the server. */
  ms?: number;
}

// ---------- Speedway 00b « Toute l’équipe »: the campaigns of the base ----------

export type CampaignsState = "all" | "live" | "closed";
export type CampaignsSort = "activity" | "created" | "title";

/** GET /campagnes?etat=&responsable=&q=&tri=&decalage=&limite= */
export interface CampaignsRequest {
  state: CampaignsState;
  /** A team member id (« Les miennes » = "pierre"), or "all" for the whole team. */
  owner: string;
  q?: string;
  sort?: CampaignsSort;
  offset?: number;
  limit?: number;
}

export interface BaseCampaignRow {
  id: string;
  title: string;
  /** « Lyon · CDI · 8 à 12 ans d’expé, Python et SQL, secteur banque ». */
  summary: string;
  owner: { id: string; name: string; initials: string };
  status: "scoping" | "searching" | "active" | "closed";
  outcome?: "pourvue" | "arretee";
  /**
   * 0–5 in Cadrage · Recherche · Approche · Entretiens · Offre · Signature (00, 00b progress). In
   * progress: the steps before are done, this one is the current one. Closed: every step up to this
   * one is done (5 for « Poste pourvu », the furthest step reached for « Arrêtée »).
   */
  step: number;
  /** « Entretiens », « Poste pourvu », « Arrêtée »… */
  stepLabel: string;
  /** « Décision de Marc attendue », « 12 messages envoyés, pas encore de réponse »… */
  stepDetail: string;
  counts: { aPlayers: number; approached: number; replies: number; interviews: number };
  lastActivityAt: number;
  /** Two short lines: « Entretien de Sarah » / « aujourd’hui 14 h ». */
  lastActivity: [string, string];
  kind: "cdi" | "mission";
  client?: string;
  createdAt: number;
  closedAt?: number;
}

export interface CampaignsResponse {
  /** Rows matching state, owner and query (all pages). */
  total: number;
  /** For the filters, with owner and query applied: « Toutes · 7 », « En cours · 5 », « Terminées · 2 »; `mine` ignores the owner. */
  counts: {
    all: number;
    live: number;
    closed: number;
    mine: number;
    /** Among `live`: campaigns with candidates in discussion, at least one reply (« 5 en cours, dont 3 avec des candidats en discussion »). */
    discussing?: number;
  };
  rows: BaseCampaignRow[];
  ms: number;
}

/** GET /campagnes/:id — a campaign of the base, shaped for the store (opened from 00b). */
export interface BaseCampaignDetail {
  campaign: Campaign;
  /** Who leads it: the store's TEAM only knows part of the team of the base. */
  owner?: { id: string; name: string; initials: string };
  /** Candidate id → profile id of the base (GET /profils/:id for « Ouvrir le profil complet »). */
  profileIds?: Record<string, string>;
}

// ---------- Speedway 01c « Ce que l’on sait déjà du client » ----------

/** GET /clients?nom=<name> */
export interface BaseClient {
  id: string;
  name: string;
  sector: string;
  city: string;
  size: string;
  /** « client depuis 2023 ». */
  clientSince?: number;
  accountManager?: { id: string; name: string };
  /** Past campaigns for this client, most recent first. */
  missions: { title: string; kind: "cdi" | "mission"; year: number; outcome?: "pourvue" | "arretee" }[];
  /** Latest scoping meeting recorded with this client. */
  lastScoping?: { at: number; with?: string };
  contacts: { name: string; role: string }[];
  /** Campaigns in progress for this client (scoping, search or approach), with who leads them. */
  liveCampaigns?: { id: string; title: string; kind: "cdi" | "mission"; owner: string }[];
}

// ---------- Speedway 03b « Affiner la recherche »: what each filter of a launched campaign removes ----------

/** POST /filtres. The criteria of the campaign as it stands (fields as typed, targets of the need). */
export interface FiltersRequest {
  targets: { id: string; title: string; roles: string[]; skills?: string[]; checked: boolean }[];
  /** Years asked; max 20 means « 20 ans et plus ». */
  experience?: { min: number; max: number };
  /** Values as typed (REC-212): the server reads in them what the base knows (cities, regions, languages, sectors). */
  location?: string;
  languages?: string;
  sectors?: string;
  contract?: string;
}

export type FilterKey = "profile" | "experience" | "skills" | "location" | "languages" | "sectors" | "contract";

/** A wider version of one filter, counted with every other filter kept. */
export interface FilterRelax {
  /** « Toute la région Auvergne-Rhône-Alpes », « 3 à 13 ans », « Sans exiger de secteur ». */
  label: string;
  /** What the field would become (`kind` "replace"), or the value removed ("remove"). */
  value: string;
  kind: "replace" | "remove";
  total: number;
}

export interface FilterLine {
  key: FilterKey;
  /** « Localisation » */
  label: string;
  /** The value as the campaign says it. */
  value: string;
  /** What the base reads in it (« Lyon et environs »), or why it does not filter (« la base ne connaît pas le type de contrat »). */
  read: string;
  applied: boolean;
  /** Profiles that would pass without this filter, every other one kept (absent for the target profiles). */
  without?: number;
  relax?: FilterRelax;
}

export interface FiltersResponse {
  /** Profiles of the base passing every filter. */
  total: number;
  /** Profiles of the base holding one of the target roles, before any other filter. */
  roles: number;
  lines: FilterLine[];
  /** Target profiles not checked: the total if one were checked too. */
  planB: { id: string; title: string; total: number }[];
  /** Two filters dropped together, the pairs bringing the most first (at most 6). */
  pairs: { keys: [FilterKey, FilterKey]; without: number }[];
  ms: number;
}
