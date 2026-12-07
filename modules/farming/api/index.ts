import { stageHandler } from "../../../packages/socle/api/squelette";

// /api/farming — the back of Farming, not built yet: GET /api/farming/etat says what the front simulates
// and what is left to build (modules/farming/README.md). Replace with the real routes one at a time.
export function farmingHandler() {
  return stageHandler({
    module: "farming",
    etape: "Farming",
    simule: [
      "les relations mises de côté et leurs relances vivent dans le localStorage (domaine/setAside.ts, domaine/data/pipeline/relations.ts)",
    ],
    aConstruire: [
      "garder les candidats « pas maintenant » et planifier les relances",
      "reprendre une relation quand le candidat redevient ouvert",
      "écouter « réponse reçue »",
    ],
  });
}
