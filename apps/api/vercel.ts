import type { IncomingMessage, ServerResponse } from "node:http";
import { baseHandler } from "../../modules/sourcing/api/base";
import { reunionHandler } from "../../modules/scoping/api/reunion";
import { scopingHandler } from "../../modules/scoping/api/scoping";
import { voixHandler } from "../../modules/scoping/api/voix";

// The /api routes of vite.config.ts, as one Vercel function (scripts/vercel/build.mjs bundles this
// file). The routes of .vercel/output/config.json send /api/<route>/<rest> here as
// /api?__chemin=<route>/<rest>; the handlers see « /<rest> », as under Vite's middlewares.
// GROQ_API_KEY comes from the project's environment variables on Vercel, never from the browser.

const env = process.env;
// Vercel runs in UTC: the base's « aujourd'hui », « hier à 9 h »… are counted in French time.
env.TZ = "Europe/Paris";
const groq = {
  apiKey: env.GROQ_API_KEY,
  model: env.GROQ_MODEL || "openai/gpt-oss-120b",
  extractModel: env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b",
  spareModel: env.GROQ_SPARE_MODEL || "qwen/qwen3.8-27b",
};

type Handler = (req: IncomingMessage, res: ServerResponse) => unknown;
const routes: Record<string, Handler> = {
  scoping: scopingHandler(groq),
  reunion: reunionHandler(groq),
  voix: voixHandler({ apiKey: env.GROQ_API_KEY, model: env.GROQ_WHISPER_MODEL || "whisper-large-v3", spareModel: env.GROQ_WHISPER_SPARE_MODEL || "whisper-large-v3-turbo" }),
  base: baseHandler(groq),
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const asked = url.searchParams.get("__chemin") ?? url.pathname.replace(/^\/api\/?/, "");
  url.searchParams.delete("__chemin");
  const [route, ...rest] = asked.split("/");
  const run = routes[route];
  if (!run) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ message: "Route inconnue" }));
    return;
  }
  const query = url.searchParams.toString();
  req.url = `/${rest.join("/")}${query ? `?${query}` : ""}`;
  await run(req, res);
}
