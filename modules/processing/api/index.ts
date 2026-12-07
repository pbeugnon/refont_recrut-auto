import { stageHandler } from "../../../packages/socle/api/squelette";

// /api/processing — the back of Processing, not built yet: GET /api/processing/etat says what the front simulates
// and what is left to build (modules/processing/README.md). Replace with the real routes one at a time.
export function processingHandler() {
  return stageHandler({
    module: "processing",
    etape: "Processing",
    simule: [
      "l’entretien en direct est joué par un script (domaine/beta/script.ts, web/lib/beta/useLiveEngine.ts)",
      "le compte rendu est écrit d’avance",
    ],
    aConstruire: [
      "transcrire l’entretien réel",
      "rédiger le compte rendu et la décision",
      "publier « entretien conclu »",
    ],
  });
}
