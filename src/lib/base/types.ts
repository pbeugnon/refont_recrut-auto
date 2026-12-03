// Shapes exchanged with /api/base: the read-only API that the dev server (server/base.ts) serves
// over data/speedway.db, the fictitious Speedway base (npm run base). Shared by the server and
// the screens; every timestamp is already moved to today's calendar by the server.

import type { Candidate } from "../../data/types";
import type { Profile } from "../profiles";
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
