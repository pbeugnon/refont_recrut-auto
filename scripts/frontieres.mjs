// npm run frontieres — who may import whom (docs/ARCHITECTURE.md).
//
//   packages/socle      → socle only (its domaine never imports its web)
//   modules/<x>/domaine → its own domaine, socle/domaine, the contrat of another module
//   modules/<x>/web     → its own web and domaine, socle, the contrat (and contrat/web) of another module
//   modules/<x>/api     → its own api and domaine, socle/domaine and socle/api, the contrat of another module
//   modules/<x>/contrat → its own module (what it re-exports), socle
//   apps/web            → socle, modules/*/web, modules/*/contrat
//   apps/api            → socle, modules/*/api
//   nobody imports apps/
//
// A crossing that already existed when the rule was set is listed in scripts/frontieres.dettes.json:
// it is reported, not refused. Any new crossing fails (exit 1). `--maj` rewrites the list of debts
// with the crossings of today (to run by the lead only, when a debt is paid or accepted).
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEBTS = join(root, "scripts/frontieres.dettes.json");
const update = process.argv.includes("--maj");

const walk = (d) =>
  existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.(tsx?|mts)$/.test(e.name) ? [join(d, e.name)] : [])) : [];
const rel = (f) => relative(root, f).split(sep).join("/");
const files = ["apps", "modules", "packages"].flatMap((d) => walk(join(root, d))).map(rel);

/** apps/web · apps/api · socle/web · socle/domaine · socle/api · <module>/<part> */
function zone(f) {
  let m = f.match(/^apps\/(web|api)\//);
  if (m) return { kind: "app", part: m[1] };
  m = f.match(/^packages\/socle\/(web|domaine|api|styles)\//);
  if (m) return { kind: "socle", part: m[1] };
  m = f.match(/^modules\/([^/]+)\/(web|domaine|api|contrat)\//);
  if (m) return { kind: "module", name: m[1], part: m[2], file: f };
  return { kind: "other" };
}

function allowed(from, to, toFile) {
  if (to.kind === "app") return from.kind === "app" && from.part === to.part ? null : "apps/ ne s’importe pas";
  if (from.kind === "socle") {
    if (to.kind !== "socle") return "le socle n’importe aucun module";
    if (from.part === "domaine" && to.part !== "domaine") return "socle/domaine n’importe que socle/domaine";
    if (from.part === "api" && to.part === "web") return "socle/api n’importe pas socle/web";
    return null;
  }
  if (from.kind === "module") {
    if (to.kind === "socle") {
      if ((from.part === "domaine" || from.part === "api") && to.part === "web") return `${from.part} n’importe pas socle/web`;
      return null;
    }
    if (to.kind === "module" && to.name === from.name) {
      if (from.part === "domaine" && (to.part === "web" || to.part === "api")) return "domaine n’importe ni web ni api";
      if (from.part === "api" && to.part === "web") return "api n’importe pas web";
      if (from.part === "web" && to.part === "api") return "web n’importe pas api (passer par HTTP)";
      return null;
    }
    if (to.kind === "module") {
      if (to.part !== "contrat") return `${to.name}/${to.part} : passer par le contrat de ${to.name}`;
      if (from.part !== "web" && toFile.endsWith("/contrat/web.ts")) return `contrat/web de ${to.name} réservé aux fronts`;
      return null;
    }
  }
  if (from.kind === "app" && from.part === "web") {
    if (to.kind === "module" && to.part !== "web" && to.part !== "contrat") return `${to.name}/${to.part} : passer par le contrat de ${to.name}`;
    return null;
  }
  if (from.kind === "app" && from.part === "api") {
    if (to.kind === "module" && to.part !== "api") return `${to.name}/${to.part} : apps/api ne monte que les api`;
    if (to.kind === "socle" && to.part === "web") return "apps/api n’importe pas socle/web";
    return null;
  }
  return null;
}

const SPEC = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g;
function resolveSpec(fromFile, spec) {
  const r = resolve(root, dirname(fromFile), spec);
  for (const c of [r, r + ".ts", r + ".tsx", join(r, "index.ts"), join(r, "index.tsx")]) if (existsSync(c) && statSync(c).isFile()) return rel(c);
  return null;
}

const found = [];
for (const f of files) {
  const from = zone(f);
  const text = readFileSync(join(root, f), "utf8");
  for (const m of text.matchAll(SPEC)) {
    const target = resolveSpec(f, m[1]);
    if (!target) continue;
    const why = allowed(from, zone(target), target);
    if (why) found.push({ de: f, vers: target, pourquoi: why });
  }
}

const key = (v) => `${v.de} → ${v.vers}`;
const debts = existsSync(DEBTS) ? new Set(JSON.parse(readFileSync(DEBTS, "utf8")).map((d) => d.split(" · ")[0])) : new Set();
if (update) {
  writeFileSync(DEBTS, JSON.stringify(found.map((v) => `${key(v)} · ${v.pourquoi}`).sort(), null, 2) + "\n");
  console.log(`${found.length} dettes enregistrées dans scripts/frontieres.dettes.json`);
  process.exit(0);
}
const fresh = found.filter((v) => !debts.has(key(v)));
const paid = [...debts].filter((d) => !found.some((v) => key(v) === d));
const byOwner = {};
for (const v of found) {
  const z = zone(v.de);
  const owner = z.kind === "module" ? z.name : z.kind === "socle" ? "socle" : `apps/${z.part}`;
  byOwner[owner] = (byOwner[owner] ?? 0) + 1;
}
console.log(`Frontières : ${found.length - fresh.length} dettes connues${Object.keys(byOwner).length ? ` (${Object.entries(byOwner).map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}`);
if (paid.length) console.log(`${paid.length} dette(s) payée(s) : lancez « npm run frontieres -- --maj » pour les retirer de la liste.`);
if (fresh.length) {
  console.log(`\n${fresh.length} nouveau(x) franchissement(s) refusé(s) :`);
  for (const v of fresh) console.log(`  ✗ ${v.de}\n      → ${v.vers}\n      ${v.pourquoi}`);
  process.exit(1);
}
console.log("Aucun nouveau franchissement.");
