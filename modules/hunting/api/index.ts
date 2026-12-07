import { stageHandler } from "../../../packages/socle/api/squelette";

// /api/hunting — the back of Hunting, not built yet: GET /api/hunting/etat says what the front simulates
// and what is left to build (modules/hunting/README.md). Replace with the real routes one at a time.
export function huntingHandler() {
  return stageHandler({
    module: "hunting",
    etape: "Hunting",
    simule: [
      "les messages d’approche sont rédigés dans le navigateur (web/lib/drafts.ts)",
      "l’envoi groupé n’envoie rien",
      "les réponses sont simulées (web/lib/ReplySimulator.tsx, domaine/replies.ts)",
    ],
    aConstruire: [
      "envoyer les approches (LinkedIn, e-mail) et suivre leur état",
      "recevoir les réponses et les classer (intéressé, pas maintenant, pas intéressé)",
      "publier « candidat approché » et « réponse reçue »",
    ],
  });
}
