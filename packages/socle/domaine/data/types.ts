import type { MessageReading } from "../../../../modules/scoping/domaine/scoping/need/converse";
import type { FieldKey, FieldValues } from "./fields";
import type { MeetingRun } from "../../../../modules/scoping/domaine/data/meeting";
import type { Need } from "../../../../modules/scoping/domaine/data/need";

export type CampaignStatus = "scoping" | "searching" | "active" | "closed";

export const STATUS_LABEL: Record<CampaignStatus, string> = {
  scoping: "En cadrage",
  searching: "Recherche en cours",
  active: "Actif",
  closed: "Clôturé",
};

export interface RecapItem {
  key: FieldKey;
  value: string;
}

/** A change of the portrait proposed while refining a launched campaign (03b). */
export interface PortraitChange {
  key: FieldKey;
  kind: "add" | "replace" | "remove";
  value: string;
  /** Value displayed before the change. */
  previous?: string;
}

export interface RefineEffect {
  arrivals: Candidate[];
  /** New match per existing candidate id. */
  matches: Record<string, number>;
  /** Candidates that would fall under 95 % and leave the list. */
  leaving: string[];
  /** Already approached candidates that fall under 95 % but stay (Q10). */
  keptApproached: string[];
}

export type Message =
  | {
      id: string;
      role: "user";
      text: string;
      /** How the assistant read it (Speedway 01, need/converse.ts): what the planner takes instead of the raw words. */
      reading?: MessageReading;
    }
  | { id: string; role: "assistant"; kind: "greeting"; firstName?: string }
  | {
      id: string;
      role: "assistant";
      kind: "reply";
      /** Fields understood in this exchange: a message of the thread, in chronological order (REC-214). */
      recap: RecapItem[];
      /** Plain text; **bold** marks the words the assistant stresses (Speedway 01). Paragraphs are separated by a blank line. */
      text: string;
      status: "reading" | "streaming" | "done" | "error";
      /** For an error: the user message to send again. */
      replyTo: string;
      /** « Je challenge le besoin » card (Speedway 01). */
      challenge?: boolean;
      /** Answers in one click, shown under the latest reply (Speedway 01: « réponses en un clic »). */
      choices?: string[];
      /** The reply as the planner wrote it, when the one shown was reworded (need/converse.ts): what the planner reads back. */
      canon?: string;
    }
  | {
      id: string;
      role: "assistant";
      kind: "refine";
      /** « advised »: an answer about the filters (`advice`), no change proposed by itself. */
      status: "reading" | "pending" | "applied" | "cancelled" | "nothing" | "advised";
      change?: PortraitChange;
      effect?: RefineEffect;
      /** A question about the filters (« quel filtre est le plus restrictif ? ») rather than a change. */
      mode?: "advice";
      advice?: RefineAdvice;
      at: number;
    };

/** A wider filter suggested by the assistant (03b), counted in the base. */
export interface RefineSuggestion {
  change: PortraitChange;
  /** « Toute la région Auvergne-Rhône-Alpes » */
  label: string;
  /** « Localisation » */
  filter: string;
  /** Profiles of the base passing every filter now, and with the change. */
  base: number;
  total: number;
}

/** The assistant's answer about the filters of a launched campaign (03b, lib/refineAdvice.ts). */
export interface RefineAdvice {
  text: string;
  source: "groq" | "local";
  suggestion?: RefineSuggestion;
  /** Set once « Préparer cette modification » was used. */
  proposed?: boolean;
  /** Why the answer was written from the numbers alone (quota). */
  note?: string;
  /** « Tu peux me sortir un graphique ? »: what each filter removes, drawn under the answer. */
  chart?: AdviceChart;
}

/** Profiles of the base that would pass without each filter, against those passing today (03b). */
export interface AdviceChart {
  total: number;
  bars: { key: string; label: string; value: string; without: number }[];
}

export type CandidateStatus = "to_approach" | "draft_ready" | "sent" | "replied";
export type Intent = "interested" | "not_interested" | "later";
export type Score = "A" | "B" | "C";

/** A piece of a draft. `ai` = written by the assistant and not retouched yet. */
export interface Segment {
  text: string;
  ai: boolean;
}

export interface Draft {
  paragraphs: Segment[][];
  status: "writing" | "ready";
  /** Opened by the recruiter in the approach screen (04). */
  reviewed: boolean;
  /** Changed by the recruiter. */
  edited: boolean;
}

export interface Reading {
  intent: Intent;
  summary: string;
  status: "reading" | "done";
  /** The recruiter changed the assistant's reading (« Changer »). */
  corrected?: boolean;
}

export interface Conversation {
  sentAt: number;
  sentText: string;
  reply?: { at: number; text: string };
  reading?: Reading;
  /** The recruiter opened the reply. */
  replyRead?: boolean;
}

export interface Candidate {
  id: string;
  name: string;
  role: string;
  company: string;
  /** Undefined when the profile does not say. */
  location?: string;
  years: number;
  /** Why this profile: what answers the portrait. */
  why: string;
  match: number;
  status: CandidateStatus;
  draft?: Draft;
  conversation?: Conversation;
  score?: Score;
  removedAt?: number;
  /** Arrived after a change of the portrait (« Nouveau »). */
  isNew?: boolean;
  /** LinkedIn refused the last send; the draft is kept (États). */
  sendFailed?: boolean;
  /** Fell under 95 % after the given portrait version. */
  outAtVersion?: number;
}

/** What a change of the portrait replaced, to undo it (03b, 03c, 06). */
export interface PortraitSnapshot {
  fields: FieldValues;
  additions: Addition[];
  /** Match and exit version of every candidate before the change. */
  candidates: Record<string, { match: number; outAtVersion?: number }>;
  /** Candidates who arrived with the change. */
  arrivals: string[];
}

export interface PortraitVersion {
  n: number;
  at: number;
  /** « undo » = back to the portrait before version `undoes`. */
  origin: "launch" | "assistant" | "undo";
  changes: PortraitChange[];
  filled: number;
  aPlayers: number;
  eligible: number;
  arrived?: number;
  left?: number;
  /** Set on a change made with the assistant, until it is undone. */
  before?: PortraitSnapshot;
  undoes?: number;
  undoneAt?: number;
}

export interface Addition {
  key: FieldKey;
  value: string;
  at: number;
}

export interface Campaign {
  id: string;
  /** Poste, as typed (REC-212). Entered elsewhere in the target product; inferred from the chat in this POC. */
  title?: string;
  status: CampaignStatus;
  fields: FieldValues;
  /** Values added to a field while refining (displayed after the original value). */
  additions: Addition[];
  /** Fields understood during the latest exchange (« à l’instant »). */
  freshKeys: FieldKey[];
  /** Fields the assistant is extracting right now (shimmer). */
  extractingKeys: FieldKey[];
  /** Fields the recruiter checked on the launch screen (02) for the assistant to ask about. */
  focusKeys?: FieldKey[];
  messages: Message[];
  createdAt: number;
  launchedAt?: number;
  eligible?: number;
  search?: { read: number; total: number };
  candidates: Candidate[];
  versions: PortraitVersion[];
  /** Free text shown at the right of a campaign row on the home screen. */
  activity?: string;
  /** Speedway: the mission and the target profiles, filled during the scoping (01, 01b, 01e). */
  need?: Need;
  /** Who leads the campaign (00b « Toute l’équipe »): a team member id. Pierre when absent. */
  ownerId?: string;
  /** Speedway 01c–01e: the scoping meeting this campaign was started from. */
  meeting?: MeetingRun;
  /** A campaign of the team opened from the Speedway base (00b): its id in data/speedway.db. */
  baseId?: string;
}
