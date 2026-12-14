import type { Score, Segment } from "../types";

// Everything that happens to a candidate after porte 1 (Beta, Omega).
// Candidates themselves live in the campaign store; these records point to them by id.

export interface CandidateRef {
  campaignId: string;
  candidateId: string;
}

// ---------- 07 · Créneaux ----------
export interface SlotProposal extends CandidateRef {
  id: string;
  /** Interview number this proposal is for (1 to 3). */
  n: 1 | 2 | 3;
  participantIds: string[];
  minutes: number;
  /** Selected slots (timestamps), 1 to 3. */
  slots: number[];
  /** What the candidate wrote about availability, if anything. */
  hint?: string;
  message?: Segment[][];
  status: "draft" | "sent" | "accepted" | "cancelled";
  sentAt?: number;
  chosen?: number;
  /** Slots read from the recruiter's agenda only (the interviewer's could not be read). */
  ownAgendaOnly?: boolean;
}

// ---------- 08 → 09b · Entretiens ----------
export interface Question {
  id: string;
  text: string;
  /** Portrait field or theme the question checks (« Séniorité », « Motivation »…). */
  tag: string;
  covered?: boolean;
  /** Short wording shown in the live trame (08b), e.g. « Databricks ou Snowflake ? ». */
  short?: string;
}

export interface TranscriptLine {
  /** Elapsed time, « mm:ss ». */
  t: string;
  who: string;
  text: string;
  /** Question of the trame this passage belongs to. */
  questionId?: string;
}

export interface ReportItem {
  label: string;
  text: string;
  /** Passage of the transcript, « mm:ss ». */
  at?: string;
  verdict?: string;
}

export interface InterviewReport {
  status: "writing" | "ready" | "failed";
  /** First sentence in bold, then the nuance. */
  summary: string;
  items: ReportItem[];
  /** Part of the summary shown in bold (the reserve); the first sentence otherwise. */
  emphasis?: string;
  /** Written from the transcript (default) or from the recruiter's notes only. */
  source?: "transcript" | "notes";
  /** When the assistant started writing (« writing »). */
  startedAt?: number;
}

export type InterviewDecision = "next" | "aside" | "end" | "offer";

export interface Interview extends CandidateRef {
  id: string;
  n: 1 | 2 | 3;
  interviewerId: string;
  start: number;
  minutes: number;
  status: "confirmed" | "live" | "done";
  /**
   * When the interview really began (08b, the candidate's answer to the recording request): it
   * can begin before or after `start`, the scheduled time.
   */
  startedAt?: number;
  questions: Question[];
  notes: string;
  consentAt?: number;
  /** Candidate refused the recording (États Beta). */
  consentRefused?: boolean;
  /** The Speedway video room (08b): its name is the key of the candidate’s link. */
  salle?: string;
  durationMin?: number;
  transcript: TranscriptLine[];
  report?: InterviewReport;
  opinion?: { text: string; at: number };
  decision?: { kind: InterviewDecision; at: number; by: string };
  /** Last reminder sent to the interviewer. */
  remindedAt?: number;
  /** When « Terminer l’entretien » was clicked. */
  endedAt?: number;
}

// ---------- 10 · À reprendre ----------
export interface FollowUp {
  id: string;
  label: string;
  status: "sent" | "scheduled" | "later";
  at?: number;
  text?: string;
  /** Rule shown for steps written later (« Automatique 15 jours plus tard, sans réponse »). */
  rule?: string;
  /** Text as edited in the editor; the assistant's untouched words keep `ai: true`. */
  draft?: Segment[][];
}

export interface Relation extends CandidateRef {
  id: string;
  since: number;
  resumeAt: number;
  /** Where it comes from: the candidate's words, or « retour après l’entretien 2 ». */
  origin: string;
  quote?: string;
  steps: FollowUp[];
  status: "active" | "stopped" | "resumed" | "ended";
  /** When the follow-ups were stopped (« Arrêter les relances »). */
  stoppedAt?: number;
  /** When the recruiter ended the relation. */
  endedAt?: number;
  /** When the recruiter took the candidate back (« Reprendre maintenant »). */
  resumedAt?: number;
}

// ---------- 11 → 14 · Offre et signature ----------
export interface OfferConditions {
  poste: string;
  contrat: string;
  lieu: string;
  fixe?: string;
  variable?: string;
  debut?: string;
  essai?: string;
  teletravail?: string;
  /** Answer expected before (ISO date). */
  deadline?: string;
}

export type OfferStatus =
  | "draft"
  | "validation"
  | "changes_requested"
  | "validated"
  | "sent"
  | "accepted"
  | "refused"
  | "signing"
  | "hired";

export interface Signer {
  name: string;
  role: string;
  status: "waiting" | "received" | "opened" | "signed";
  receivedAt?: number;
  openedAt?: number;
  signedAt?: number;
  /** Last time the recruiter sent the link again (14). */
  resentAt?: number;
}

export interface Offer extends CandidateRef {
  id: string;
  status: OfferStatus;
  conditions: OfferConditions;
  /** Paragraphs of the letter retouched by the recruiter (index → text). */
  letterEdits?: Record<number, string>;
  validatorId: string;
  validation?: { at: number; decision: "ok" | "changes"; comment?: string };
  sentAt?: number;
  openedAt?: number;
  reply?: { at: number; text: string; reading: "accepted" | "refused"; corrected?: boolean };
  signature?: { sentAt: number; signers: Signer[]; linkExpired?: boolean; cancelled?: boolean };
  hiredAt?: number;
  history: { at: number; label: string; note?: string }[];
  /** 11 · When the assistant finished writing the letter (it writes it at the first opening). */
  letterAt?: number;
  /** 11 · Where a pre-filled condition comes from (« du portrait », « entretien 1 »). */
  sources?: Partial<Record<keyof OfferConditions, string>>;
  /** 11 · Notice period the assistant drew from the interviews (used when the reports do not say it). */
  notice?: { months: number; source: string };
  /** 12 · When the offer was sent to the validator. */
  submittedAt?: number;
  /** 13 · Porte 3, after a refusal: what the recruiter chose. */
  afterRefusal?: { kind: "aside" | "end"; at: number; relationId?: string };
  /** 14 · After the hire, the recruiter chose to keep the campaign open. */
  campaignKept?: boolean;
}

/** Where a candidate stands after porte 1, for lists and badges. */
export type PipelineStage =
  | { kind: "none" }
  | { kind: "slots"; proposal: SlotProposal }
  | { kind: "interview"; interview: Interview }
  | { kind: "decision"; interview: Interview }
  | { kind: "aside"; relation: Relation }
  | { kind: "offer"; offer: Offer }
  | { kind: "hired"; offer: Offer }
  | { kind: "ended" };

export type { Score };

/** Everything after porte 1, in the browser (data/pipeline). */
export interface PipelineState {
  proposals: SlotProposal[];
  interviews: Interview[];
  relations: Relation[];
  offers: Offer[];
}
