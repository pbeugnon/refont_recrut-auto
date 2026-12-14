import type { IncomingMessage, ServerResponse } from "node:http";
import type { GroqEnv } from "../../../packages/socle/api/groq";
import { stageHandler } from "../../../packages/socle/api/squelette";
import { compteRenduRoute } from "./compteRendu";
import { configured, visioRoute, type LiveKitEnv } from "./visio";

// /api/processing — the back of Processing.
//   /visio/etat, /visio/jeton   the Speedway video room of an interview (visio.ts, LiveKit)
//   /compte-rendu               the report of a real interview, from its transcript (compteRendu.ts)
//   /etat                       what is built, what the front still simulates, what is left
export function processingHandler(env: { groq: GroqEnv; livekit: LiveKitEnv }) {
  const etat = (visio: boolean) =>
    stageHandler({
      module: "processing",
      etape: "Processing",
      simule: [
        visio
          ? "sans salle de visio (démo), l’entretien est joué par un script (domaine/beta/script.ts)"
          : "l’entretien en direct est joué par un script : LIVEKIT_* absents (domaine/beta/script.ts)",
      ],
      aConstruire: ["enregistrer la décision côté serveur", "publier « entretien conclu »"],
    });
  return async (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname.replace(/\/+$/, "") || "/";
    if (await visioRoute(env.livekit, req, res, path)) return;
    if (path === "/compte-rendu") return compteRenduRoute(env.groq, req, res);
    return etat(configured(env.livekit))(req, res);
  };
}
