import type { IncomingMessage, ServerResponse } from "node:http";
import { accesHandler, guard, type AccessEnv } from "../../packages/socle/api/acces";
import type { GroqEnv } from "../../packages/socle/api/groq";
import { farmingHandler } from "../../modules/farming/api";
import { huntingHandler } from "../../modules/hunting/api";
import { offeringHandler } from "../../modules/offering/api";
import { processingHandler } from "../../modules/processing/api";
import { schedulingHandler } from "../../modules/scheduling/api";
import { reunionHandler } from "../../modules/scoping/api/reunion";
import { scopingHandler } from "../../modules/scoping/api/scoping";
import { voixHandler } from "../../modules/scoping/api/voix";
import { scoringHandler } from "../../modules/scoring/api";
import { baseHandler } from "../../modules/sourcing/api/base";

// Every /api route, in ONE list: the Vite dev server (vite.config.ts) and the Vercel function
// (apps/api/vercel.ts) both mount it. /api/<route>/<rest> reaches the handler as « /<rest> ».
// A stage adds its route here (owner: socle); what the route does stays in modules/<stage>/api.
// With POC_MOT_DE_PASSE set, every route but /api/acces asks for the POC's password (socle/api/acces.ts);
// the candidate's page of the video room is the one exception (/api/processing/visio/*).

export type Handler = (req: IncomingMessage, res: ServerResponse) => unknown;

/** The environment, from .env in dev or the project variables on Vercel; never from the browser. */
export function apiRoutes(env: Record<string, string | undefined>): Record<string, Handler> {
  const groq: GroqEnv = {
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MODEL || "openai/gpt-oss-120b",
    extractModel: env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b",
    spareModel: env.GROQ_SPARE_MODEL || "qwen/qwen3.8-27b",
  };
  const access: AccessEnv = { password: env.POC_MOT_DE_PASSE || undefined };
  const routes: Record<string, Handler> = {
    // Scoping: the assistant of 01, the live meeting (01d), the voice (Whisper; the audio is not kept).
    scoping: scopingHandler(groq),
    reunion: reunionHandler(groq),
    voix: voixHandler({ apiKey: env.GROQ_API_KEY, model: env.GROQ_WHISPER_MODEL || "whisper-large-v3", spareModel: env.GROQ_WHISPER_SPARE_MODEL || "whisper-large-v3-turbo" }),
    // Sourcing: the fictitious base (data/speedway.db, read-only) and the advice on the filters.
    base: baseHandler(groq),
    // The stages to build: each answers GET /etat already.
    scoring: scoringHandler(),
    hunting: huntingHandler(),
    farming: farmingHandler(),
    scheduling: schedulingHandler(),
    // Processing: the Speedway video room (LiveKit) and the report of a real interview.
    processing: processingHandler({ groq, livekit: { url: env.LIVEKIT_URL, apiKey: env.LIVEKIT_API_KEY, apiSecret: env.LIVEKIT_API_SECRET } }),
    offering: offeringHandler(),
  };
  const open: Record<string, (req: { url?: string }) => boolean> = {
    processing: (req) => (req.url ?? "").startsWith("/visio/"),
  };
  return {
    acces: accesHandler(access),
    ...Object.fromEntries(Object.entries(routes).map(([name, handler]) => [name, guard(access, handler, open[name])])),
  };
}
