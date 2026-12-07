import { stageHandler } from "../../../packages/socle/api/squelette";

// /api/scheduling — the back of Scheduling, not built yet: GET /api/scheduling/etat says what the front simulates
// and what is left to build (modules/scheduling/README.md). Replace with the real routes one at a time.
export function schedulingHandler() {
  return stageHandler({
    module: "scheduling",
    etape: "Scheduling",
    simule: [
      "les créneaux sont générés dans le navigateur (domaine/beta/slots.ts) avec le message qui les propose (domaine/beta/message.ts)",
      "l’agenda est fictif",
    ],
    aConstruire: [
      "lire et écrire les agendas réels (Google, Outlook, CalDAV)",
      "laisser le candidat réserver un créneau",
      "publier « entretien planifié »",
    ],
  });
}
