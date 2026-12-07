import { INTENT_LABEL } from "../../../../../packages/socle/domaine/data/campaign";
import { interviewsOf, offerOf, proposalOf, type PipelineState } from "../../../../../packages/socle/web/data/pipeline";
import type { InterviewDecision } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { member } from "../../../../../packages/socle/domaine/data/team";
import type { Candidate } from "../../../../../packages/socle/domaine/data/types";
import type { Step } from "../../../../../packages/socle/web/composants/pipeline/Stepper";
import { formatDayMonthShort } from "../../../../../packages/socle/domaine/dates";
import { dayShortCap } from "../../../../../packages/socle/domaine/beta/format";

// The candidate's journey bar for the interview screens (08, 09):
// Approche · Entretien 1 · 2 · 3 · Offre, each with its state written in words.

export const DECISION_LABEL: Record<InterviewDecision, string> = {
  next: "Entretien suivant",
  aside: "Mis·e de côté",
  end: "Fin de relation",
  offer: "Passer à l’offre",
};

const OFFER_SUB: Record<string, string> = {
  draft: "En rédaction",
  changes_requested: "À reprendre",
  validation: "En validation",
  validated: "Validée",
  sent: "Envoyée",
  accepted: "Acceptée",
  refused: "Refusée",
  signing: "Signature en cours",
  hired: "Embauche confirmée",
};

export function journeySteps(pipeline: PipelineState, x: Candidate): Step[] {
  const interviews = interviewsOf(pipeline, x.id);
  const proposal = proposalOf(pipeline, x.id);
  const offer = offerOf(pipeline, x.id);
  const reading = x.conversation?.reading?.status === "done" ? x.conversation.reading : undefined;
  const last = interviews[interviews.length - 1];

  const steps: Step[] = [
    {
      label: "Approche",
      state: "done",
      sub: reading && x.conversation?.reply ? `${INTENT_LABEL[reading.intent]} · ${formatDayMonthShort(x.conversation.reply.at)}` : undefined,
    },
  ];
  for (const n of [1, 2, 3] as const) {
    const i = interviews.find((y) => y.n === n);
    if (i) {
      if (i.status !== "done") steps.push({ label: `Entretien ${n}`, state: "current", sub: dayShortCap(i.start) });
      else if (!i.decision) steps.push({ label: `Entretien ${n}`, state: "current", sub: `Décision de ${member(i.interviewerId).firstName} attendue` });
      else if (i.decision.kind === "aside" || i.decision.kind === "end") steps.push({ label: `Entretien ${n}`, state: "done", sub: DECISION_LABEL[i.decision.kind] });
      else steps.push({ label: `Entretien ${n}`, state: "done", sub: formatDayMonthShort(i.start) });
      continue;
    }
    const isNext = last?.decision?.kind === "next" && last.n + 1 === n;
    if (isNext && proposal?.n === n && proposal.status === "sent") steps.push({ label: `Entretien ${n}`, state: "current", sub: "Créneaux proposés" });
    else if (isNext) steps.push({ label: `Entretien ${n}`, state: "current", sub: "À organiser" });
    else if (n === 1 && proposal?.status === "sent") steps.push({ label: "Entretien 1", state: "current", sub: "Créneaux proposés" });
    else steps.push({ label: `Entretien ${n}`, state: "todo" });
  }
  if (offer) steps.push({ label: "Offre", state: offer.status === "hired" ? "done" : "current", sub: OFFER_SUB[offer.status] });
  else if (last?.decision?.kind === "offer") steps.push({ label: "Offre", state: "current", sub: "À rédiger" });
  else steps.push({ label: "Offre", state: "todo" });
  return steps;
}
