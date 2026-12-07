import { stageHandler } from "../../../packages/socle/api/squelette";

// /api/scoring — the back of Scoring, not built yet: GET /api/scoring/etat says what the front simulates
// and what is left to build (modules/scoring/README.md). Replace with the real routes one at a time.
export function scoringHandler() {
  return stageHandler({
    module: "scoring",
    etape: "Scoring",
    simule: [
      "les candidats et leur note A Player sont tirés au hasard dans le navigateur (domaine/candidates.ts, makeCandidates)",
    ],
    aConstruire: [
      "noter chaque profil sourcé contre les critères du projet",
      "ne montrer que les A Players (≥ 95 %)",
      "expliquer la note critère par critère",
    ],
  });
}
