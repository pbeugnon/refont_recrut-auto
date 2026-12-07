import { stageHandler } from "../../../packages/socle/api/squelette";

// /api/offering — the back of Offering, not built yet: GET /api/offering/etat says what the front simulates
// and what is left to build (modules/offering/README.md). Replace with the real routes one at a time.
export function offeringHandler() {
  return stageHandler({
    module: "offering",
    etape: "Offering",
    simule: [
      "les offres, la lettre et la signature sont fictives (domaine/omega/, domaine/data/pipeline/offers.ts)",
    ],
    aConstruire: [
      "faire valider l’offre en interne",
      "produire la lettre d’offre et la faire signer",
      "suivre l’offre jusqu’à l’embauche et publier « offre signée »",
    ],
  });
}
