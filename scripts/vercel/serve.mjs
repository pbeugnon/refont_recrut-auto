// Try .vercel/output locally, as Vercel serves it (routes of config.json simplified):
//   node scripts/vercel/build.mjs && node scripts/vercel/serve.mjs   → http://localhost:4178
// The function runs from its own folder (like /var/task), so it reads its own copy of the base.
// GROQ_API_KEY: taken from the environment only; without it the assistant uses its mock.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const out = resolve(".vercel/output");
const fnDir = join(out, "functions/api.func");
process.chdir(fnDir);
const { default: api } = await import(pathToFileURL(join(fnDir, "index.mjs")).href);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2" };
const port = Number(process.env.PORT || 4178);

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const m = url.pathname.match(/^\/api\/(.*)$/);
  if (m) {
    url.searchParams.set("__chemin", m[1]);
    req.url = `/api?${url.searchParams}`;
    return api(req, res);
  }
  let file = join(out, "static", decodeURIComponent(url.pathname));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(out, "static", "index.html");
  res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Sortie Vercel servie sur http://localhost:${port}`));
