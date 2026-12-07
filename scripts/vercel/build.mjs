// Vercel build (vercel.json → buildCommand): writes .vercel/output (Build Output API v3).
//
//   static/            the Vite build (dist/), with a fallback to index.html for the app's routes
//   functions/api.func the /api routes of vite.config.ts (apps/api/vercel.ts), bundled with esbuild,
//                      and the fictional base data/speedway.db they read (read-only)
//
// Run locally: `node scripts/vercel/build.mjs`, then `node scripts/vercel/serve.mjs` to try the output.

import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

// French time, as on the recruiters' machines (Vercel builds in UTC): the base is anchored on the French day.
const run = (cmd) => execSync(cmd, { stdio: "inherit", env: { ...process.env, TZ: "Europe/Paris" } });

// The base is generated here (3 s, deterministic): data/*.db is never committed nor uploaded.
run("node --no-warnings scripts/base/generer.ts --si-perimee");
if (!existsSync("data/speedway.db")) throw new Error("data/speedway.db absente après la génération");
run("npm run build");

const out = ".vercel/output";
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/static`, { recursive: true });
cpSync("dist", `${out}/static`, { recursive: true });

const fn = `${out}/functions/api.func`;
mkdirSync(`${fn}/data`, { recursive: true });
await build({
  entryPoints: ["apps/api/vercel.ts"],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  logLevel: "warning",
});
cpSync("data/speedway.db", `${fn}/data/speedway.db`);
writeFileSync(
  `${fn}/.vc-config.json`,
  JSON.stringify(
    { runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 60 },
    null,
    2,
  ),
);

writeFileSync(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "^/api/(.*)$", dest: "/api?__chemin=$1" },
        { src: "^/assets/(.*)$", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
        { handle: "filesystem" },
        { src: "^/(.*)$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);
console.log(`Sortie Vercel prête dans ${out}`);
