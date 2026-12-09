import type { PipelineStage } from "../../../domaine/data/pipeline/types";
import type { Candidate } from "../../../domaine/data/types";
import { formatTimeShort, relativeDay } from "../../../domaine/dates";

// Where a candidate stands after porte 1, written in words (lists, badges), and the next
// action that goes with it. Shared by Candidats (03), Messages (05) and the candidate dossier.

export function offerPath(offerId: string, status: string): string {
  return status === "draft" || status === "changes_requested" || status === "validation" ? `/offres/${offerId}` : `/offres/${offerId}/suivi`;
}

const OFFER_LABEL: Record<string, string> = {
  draft: "Offre en rédaction",
  changes_requested: "Offre à reprendre",
  validation: "Offre en validation",
  validated: "Offre validée",
  sent: "Offre envoyée",
  accepted: "Offre acceptée",
  signing: "Signature en cours",
  refused: "Offre refusée",
};

/** Label of the stage, or undefined when nothing happened after porte 1. */
export function stageLabel(stage: PipelineStage): string | undefined {
  switch (stage.kind) {
    case "slots":
      return "Créneaux proposés";
    case "interview":
      return `Entretien ${stage.interview.n} · ${relativeDay(stage.interview.start)}`;
    case "decision":
      return `Décision attendue · entretien ${stage.interview.n}`;
    case "aside":
      return "Mis·e de côté";
    case "offer":
      return OFFER_LABEL[stage.offer.status] ?? "Offre";
    case "hired":
      return "Embauché·e";
    case "ended":
      return "Fin de relation";
    default:
      return undefined;
  }
}

export interface StageAction {
  label: string;
  to: string;
}

/** Next action for a candidate who answered. */
export function stageAction(campaignId: string, x: Candidate, stage: PipelineStage): StageAction | undefined {
  switch (stage.kind) {
    case "slots":
      return { label: "Voir les créneaux", to: `/campagnes/${campaignId}/creneaux/${x.id}` };
    case "interview":
      return { label: `Préparer · ${formatTimeShort(stage.interview.start)}`, to: `/entretiens/${stage.interview.id}` };
    case "decision":
      return { label: "Compte rendu", to: `/entretiens/${stage.interview.id}/compte-rendu` };
    case "aside":
      return { label: "À reprendre", to: `/a-reprendre/${stage.relation.id}` };
    case "offer":
    case "hired":
      return { label: "Voir l’offre", to: offerPath(stage.offer.id, stage.offer.status) };
    default:
      return undefined;
  }
}
