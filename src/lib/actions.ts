import { useCallback } from "react";
import { useToast } from "../components/Toast";
import { firstName } from "../data/campaign";
import { useStore } from "../data/store";
import type { Campaign, Candidate, Score } from "../data/types";
import { newDraft } from "./drafts";

// Recruiter actions on candidates. They apply at once on screen; the simulated server
// confirms afterwards (« Instantané » in the system mockup).

const SEND_LATENCY = 700;

export function useCandidateActions(campaign: Campaign | undefined) {
  const { dispatch } = useStore();
  const toast = useToast();
  const campaignId = campaign?.id ?? "";

  // REC-218: removing is reversible, without relaunching the search.
  const remove = useCallback(
    (x: Candidate) => {
      dispatch({ type: "removeCandidate", campaignId, candidateId: x.id });
      toast({
        text: `Profil de ${x.name} retiré de la campagne.`,
        action: { label: "Annuler", onClick: () => dispatch({ type: "restoreCandidate", campaignId, candidateId: x.id }) },
      });
    },
    [campaignId, dispatch, toast],
  );

  const restore = useCallback(
    (x: Candidate) => {
      dispatch({ type: "restoreCandidate", campaignId, candidateId: x.id });
      toast({
        text: `Profil de ${x.name} réintégré à la campagne.`,
        action: { label: "Annuler", onClick: () => dispatch({ type: "removeCandidate", campaignId, candidateId: x.id }) },
      });
    },
    [campaignId, dispatch, toast],
  );

  /** Sends one approach. Writing « #echec » in the message simulates a LinkedIn refusal (États). */
  const send = useCallback(
    (x: Candidate, text: string) =>
      new Promise<boolean>((resolve) => {
        dispatch({ type: "send", campaignId, candidateId: x.id, text });
        setTimeout(() => {
          const failed = /#echec/i.test(text);
          if (failed) dispatch({ type: "sendFailed", campaignId, candidateId: x.id });
          resolve(!failed);
        }, SEND_LATENCY);
      }),
    [campaignId, dispatch],
  );

  /** Every recipient gets their own draft (04b). */
  const ensureDraft = useCallback(
    (x: Candidate) => {
      if (x.draft || !campaign) return;
      dispatch({ type: "draftSet", campaignId, candidateId: x.id, draft: newDraft(x, campaign) });
    },
    [campaign, campaignId, dispatch],
  );

  const setScore = useCallback(
    (x: Candidate, score: Score) => {
      const previous = x.score;
      dispatch({ type: "setScore", campaignId, candidateId: x.id, score });
      if (score === "C")
        toast({
          text: `${firstName(x.name)} est écarté·e du parcours (C).`,
          action: { label: "Annuler", onClick: () => dispatch({ type: "setScore", campaignId, candidateId: x.id, score: previous }) },
        });
    },
    [campaignId, dispatch, toast],
  );

  return { remove, restore, send, ensureDraft, setScore };
}
