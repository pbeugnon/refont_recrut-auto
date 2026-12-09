import { dayMonthOrdinal } from "../../../../packages/socle/domaine/transverse/text";
import type { BaseIntent, BaseMembership, BaseRelation, BaseStage } from "./types";

// Words for the data of the base (statuses are always written in words).

export const STAGE_TEXT: Record<BaseStage, string> = {
  a_approcher: "à approcher",
  brouillon: "brouillon prêt",
  approche: "approché·e, sans réponse",
  relance: "relancé·e, sans réponse",
  repondu: "a répondu",
  mis_de_cote: "mis·e de côté",
  creneaux: "créneaux proposés",
  entretien: "en entretien",
  ecarte: "écarté·e",
  offre: "offre en cours",
  embauche: "embauché·e",
  retire: "retiré·e du projet",
};

export const INTENT_TEXT: Record<BaseIntent, string> = {
  interested: "intéressé·e",
  later: "plus tard",
  not_interested: "pas intéressé·e",
};

const MONTH_YEAR = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });

/** « a répondu : plus tard », « en entretien », « approché·e, sans réponse ». */
export function stageText(m: BaseMembership): string {
  if (m.stage === "mis_de_cote" && m.intent && m.intent !== "interested") return `a répondu : ${INTENT_TEXT[m.intent]}`;
  return STAGE_TEXT[m.stage];
}

/** « Mission data · Banque Saône · A Player 97 % · en entretien · Julie Roche » or, for a finished campaign, « … · mars 2026 ». */
export function membershipText(m: BaseMembership): string {
  const when = m.live ? m.owner : MONTH_YEAR.format(m.approachedAt ?? m.lastActivityAt);
  return [m.live ? `A Player ${m.match} %` : undefined, stageText(m), when].filter(Boolean).join(" · ");
}

/** « À relancer le 12 mars · A demandé à être recontacté·e plus tard ». */
export function relationText(r: BaseRelation): string {
  const head = r.kind === "relance" ? "À relancer" : "À reprendre";
  return `${head}${r.resumeAt ? ` le ${dayMonthOrdinal(r.resumeAt)}` : ""} · ${r.reason}`;
}
