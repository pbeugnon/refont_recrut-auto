import type { IncomingMessage, ServerResponse } from "node:http";
import { apiRoutes } from "./routes";

// The /api routes (apps/api/routes.ts), as one Vercel function (scripts/vercel/build.mjs bundles
// this file). The routes of .vercel/output/config.json send /api/<route>/<rest> here as
// /api?__chemin=<route>/<rest>; the handlers see « /<rest> », as under Vite's middlewares.
// GROQ_API_KEY comes from the project's environment variables on Vercel, never from the browser.

const env = process.env;
// Vercel runs in UTC: the base's « aujourd'hui », « hier à 9 h »… are counted in French time.
env.TZ = "Europe/Paris";
const routes = apiRoutes(env);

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
