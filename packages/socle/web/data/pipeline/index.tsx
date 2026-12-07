import { createContext, useContext, useEffect, useReducer, type ReactNode } from "react";
import { interviewsReducer, seedInterviews, type InterviewsAction } from "../../../../../modules/processing/domaine/data/pipeline/interviews";
import { offersReducer, seedOffers, type OffersAction } from "../../../../../modules/offering/domaine/data/pipeline/offers";
import { relationsReducer, seedRelations, type RelationsAction } from "../../../../../modules/farming/domaine/data/pipeline/relations";
import type { Interview, Offer, PipelineStage, Relation, SlotProposal } from "../../../domaine/data/pipeline/types";

// Store for what happens after porte 1 (Beta, Omega). One reducer per slice, each in its
// own file; this provider combines them and persists the whole in localStorage.

export interface PipelineState {
  proposals: SlotProposal[];
  interviews: Interview[];
  relations: Relation[];
  offers: Offer[];
}

export type PipelineAction =
  | InterviewsAction
  | RelationsAction
  | OffersAction
  | { type: "pipelineReset" }
  /** A campaign deleted from 00b: its slots, interviews, relations and offers go with it. */
  | { type: "pipelineDropCampaign"; campaignId: string }
  /** « Annuler » the deletion: what was dropped comes back. */
  | { type: "pipelineRestore"; items: PipelineState };

/** What a campaign holds in the pipeline (kept by 00b to undo a deletion). */
export function pipelineOf(p: PipelineState, campaignId: string): PipelineState {
  const mine = <T extends { campaignId: string }>(xs: T[]) => xs.filter((x) => x.campaignId === campaignId);
  return { proposals: mine(p.proposals), interviews: mine(p.interviews), relations: mine(p.relations), offers: mine(p.offers) };
}

function restore<T extends { id: string }>(xs: T[], back: T[]): T[] {
  const known = new Set(xs.map((x) => x.id));
  return [...xs, ...back.filter((x) => !known.has(x.id))];
}

const KEY = "recrutauto-poc:pipeline:v1";

export function seedPipeline(): PipelineState {
  const { proposals, interviews } = seedInterviews();
  return { proposals, interviews, relations: seedRelations(), offers: seedOffers() };
}

function reducer(state: PipelineState, action: PipelineAction): PipelineState {
  if (action.type === "pipelineReset") return seedPipeline();
  if (action.type === "pipelineDropCampaign") {
    const other = <T extends { campaignId: string }>(xs: T[]) => xs.filter((x) => x.campaignId !== action.campaignId);
    return { proposals: other(state.proposals), interviews: other(state.interviews), relations: other(state.relations), offers: other(state.offers) };
  }
  if (action.type === "pipelineRestore") {
    const back = action.items;
    return {
      proposals: restore(state.proposals, back.proposals),
      interviews: restore(state.interviews, back.interviews),
      relations: restore(state.relations, back.relations),
      offers: restore(state.offers, back.offers),
    };
  }
  if (action.type.startsWith("proposal") || action.type.startsWith("interview")) {
    const next = interviewsReducer({ proposals: state.proposals, interviews: state.interviews }, action as InterviewsAction);
    return { ...state, ...next };
  }
  if (action.type.startsWith("relation") || action.type.startsWith("followUp")) {
    return { ...state, relations: relationsReducer(state.relations, action as RelationsAction) };
  }
  return { ...state, offers: offersReducer(state.offers, action as OffersAction) };
}

function load(): PipelineState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seedPipeline();
    const s = JSON.parse(raw) as PipelineState;
    // An interview left « live » by a reload goes back to « confirmed ».
    return { ...s, interviews: s.interviews.map((i) => (i.status === "live" ? { ...i, status: "confirmed" } : i)) };
  } catch {
    return seedPipeline();
  }
}

interface PipelineValue {
  pipeline: PipelineState;
  dispatchPipeline: (action: PipelineAction) => void;
}

const PipelineContext = createContext<PipelineValue | null>(null);

export function PipelineProvider({ children }: { children: ReactNode }) {
  const [pipeline, dispatchPipeline] = useReducer(reducer, undefined, load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(pipeline));
    } catch {
      // In memory only.
    }
  }, [pipeline]);
  return <PipelineContext.Provider value={{ pipeline, dispatchPipeline }}>{children}</PipelineContext.Provider>;
}

export function usePipeline(): PipelineValue {
  const value = useContext(PipelineContext);
  if (!value) throw new Error("usePipeline must be used inside PipelineProvider");
  return value;
}

// ---------- Selectors ----------

export function interviewsOf(p: PipelineState, candidateId: string): Interview[] {
  return p.interviews.filter((i) => i.candidateId === candidateId).sort((a, b) => a.n - b.n);
}

export function proposalOf(p: PipelineState, candidateId: string): SlotProposal | undefined {
  return [...p.proposals].reverse().find((x) => x.candidateId === candidateId && x.status !== "cancelled");
}

export function relationOf(p: PipelineState, candidateId: string): Relation | undefined {
  return p.relations.find((r) => r.candidateId === candidateId && r.status === "active");
}

export function offerOf(p: PipelineState, candidateId: string): Offer | undefined {
  return p.offers.find((o) => o.candidateId === candidateId);
}

/** Where a candidate stands after porte 1. */
export function stageOf(p: PipelineState, candidateId: string): PipelineStage {
  const offer = offerOf(p, candidateId);
  if (offer?.status === "hired") return { kind: "hired", offer };
  if (offer && offer.status !== "refused") return { kind: "offer", offer };
  const relation = relationOf(p, candidateId);
  if (relation) return { kind: "aside", relation };
  const interviews = interviewsOf(p, candidateId);
  const last = interviews[interviews.length - 1];
  if (last && last.status !== "done") return { kind: "interview", interview: last };
  if (last && !last.decision) return { kind: "decision", interview: last };
  if (last?.decision?.kind === "end") return { kind: "ended" };
  const proposal = proposalOf(p, candidateId);
  if (proposal && proposal.status !== "accepted") return { kind: "slots", proposal };
  if (last?.decision?.kind === "offer") return { kind: "none" };
  return { kind: "none" };
}

export type { Interview, Offer, Relation, SlotProposal, PipelineStage };
