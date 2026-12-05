// Génère data/speedway.db : la base fictive de Speedway, environ 200 000 lignes.
//
//   npm run base                       → régénère data/speedway.db (≈ 200 000 lignes)
//   npm run base -- --lignes 400000    → plus gros (profils et campagnes au prorata)
//   npm run base -- --graine autre     → un autre jeu, tout aussi cohérent
//   node scripts/base/generer.ts --si-perimee   → ne fait rien si la base est du jour (predev)
//
// Déterministe : même graine, mêmes personnes, mêmes campagnes. Les dates sont relatives au jour
// de génération (« l'ancre ») : `npm run dev` régénère la base une fois par jour (3 s), et le
// serveur de dev décale les dates s'il tourne encore le lendemain, pour que la base ait toujours
// l'air fraîche. Tout est fictif (voir vocabulaire.ts). Node 24 : node:sqlite.

import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  APPROACH_BODIES_CDI,
  APPROACH_BODIES_MISSION,
  APPROACH_CLOSINGS,
  APPROACH_OPENINGS,
  AREAS,
  CONTACT_ROLES,
  FAMILIES,
  FIXED_COMPANIES,
  FOLLOW_UP_LINES,
  FOLLOW_UPS,
  LANGUAGES,
  MEETING_TOPICS,
  NOMS,
  PRENOMS,
  REPLIES,
  REPORTING_MIGRATION,
  ROOTS,
  SECTORS,
  SLOT_MESSAGES,
} from "./vocabulaire.ts";
import type { Area, Family, FamilyId, MissionTheme, Role, Weighted } from "./vocabulaire.ts";

/** À augmenter dès que le schéma ou la génération change : `--si-perimee` régénère alors. */
export const VERSION = 2;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const argv = process.argv.slice(2);
const arg = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const TARGET = Math.max(20_000, Number(arg("lignes") ?? 200_000));
const SEED = arg("graine") ?? "speedway";
const OUT = path.resolve(ROOT, arg("sortie") ?? "data/speedway.db");
/** predev : ne régénère que si la base manque, change de version ou date d'un autre jour, et ne bloque jamais le démarrage. */
const IF_STALE = argv.includes("--si-perimee");
const SCALE = TARGET / 200_000;

// ---------- Base déjà là ? ----------
if (IF_STALE && fs.existsSync(OUT)) {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  try {
    const db = new DatabaseSync(OUT, { readOnly: true });
    const meta = Object.fromEntries((db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));
    db.close();
    const sameSet = meta.seed === SEED && Number(meta.target) === TARGET;
    if (Number(meta.version) === VERSION && sameSet && meta.anchor_day === today) {
      console.log(`Base Speedway à jour : ${Number(meta.total).toLocaleString("fr-FR")} lignes, ancrée au ${meta.anchor_day} (${path.relative(ROOT, OUT)}).`);
      process.exit(0);
    }
    if (Number(meta.version) !== VERSION) console.log(`Base Speedway en version ${meta.version}, le générateur est en version ${VERSION} : régénération.`);
    else if (!sameSet) console.log("Base Speedway générée avec d'autres options : régénération.");
    else console.log(`Base Speedway ancrée au ${meta.anchor_day} : régénération pour aujourd'hui.`);
  } catch {
    console.log("Base Speedway illisible : régénération.");
  }
}

const started = performance.now();

// ---------- Hasard déterministe ----------
function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Rnd {
  (): number;
  int(a: number, b: number): number;
  range(a: number, b: number): number;
  chance(p: number): boolean;
  pick<T>(xs: readonly T[]): T;
  weighted<T>(xs: readonly Weighted<T>[]): T;
  sample<T>(xs: readonly T[], k: number): T[];
}

function rnd(label: string): Rnd {
  const next = mulberry32(hashString(`${SEED}/${label}`));
  const r = (() => next()) as Rnd;
  r.int = (a: number, b: number) => a + Math.floor(next() * (b - a + 1));
  r.range = (a: number, b: number) => a + next() * (b - a);
  r.chance = (p: number) => next() < p;
  r.pick = <T>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)];
  r.weighted = <T>(xs: readonly Weighted<T>[]) => {
    let total = 0;
    for (const x of xs) total += x[1];
    let u = next() * total;
    for (const x of xs) {
      u -= x[1];
      if (u < 0) return x[0];
    }
    return xs[xs.length - 1][0];
  };
  r.sample = <T>(xs: readonly T[], k: number) => {
    const a = xs.slice();
    const n = Math.min(k, a.length);
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(next() * (a.length - i));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a.slice(0, n);
  };
  return r;
}

// ---------- Temps (relatif à l'ancre : aujourd'hui, 0 h) ----------
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = new Date();
const NOW_MS = NOW.getTime();
const Y = NOW.getFullYear();
const M = NOW.getMonth();
const D = NOW.getDate();
const ANCHOR_MS = new Date(Y, M, D).getTime();
const ANCHOR_DAY = `${Y}-${String(M + 1).padStart(2, "0")}-${String(D).padStart(2, "0")}`;
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function at(day: number, h: number, min = 0): number {
  return new Date(Y, M, D + day, h, min).getTime();
}
function weekdayOf(day: number): number {
  return new Date(Y, M, D + day).getDay();
}
// Jours ouvrés autour de l'ancre : on compte en jours ouvrés, pour que le lundi ne reçoive pas
// tout ce qui tomberait un week-end. Huit ans en arrière : l'historique daté de Caisse
// Rhodanienne (2024, 2025) y reste quel que soit le jour de génération.
const WD: number[] = [];
for (let d = -3000; d <= 500; d++) if (weekdayOf(d) !== 0 && weekdayOf(d) !== 6) WD.push(d);
const WD_INDEX = new Map(WD.map((d, i) => [d, i]));
/** Rang (dans WD) du jour ouvré égal ou suivant. */
function wdi(day: number): number {
  let d = day;
  while (!WD_INDEX.has(d)) d++;
  return WD_INDEX.get(d)!;
}
const TODAY_WD = (() => {
  let d = 0;
  while (!WD_INDEX.has(d)) d--;
  return WD_INDEX.get(d)!;
})();
/** Le `k`-ième jour ouvré avant aujourd'hui (0 : aujourd'hui, ou le dernier jour ouvré). */
function workdayBack(k: number): number {
  return WD[Math.max(0, TODAY_WD - Math.round(k))];
}
function addWorkdays(day: number, n: number): number {
  return WD[Math.min(WD.length - 1, Math.max(0, wdi(day) + n))];
}
function dayOf(ms: number): number {
  return Math.floor((ms - ANCHOR_MS) / DAY);
}
const MINUTES = [0, 5, 10, 15, 20, 30, 35, 40, 45, 50];
function workAt(day: number, r: Rnd, h0 = 8, h1 = 18): number {
  return at(addWorkdays(day, 0), r.int(h0, h1), r.pick(MINUTES));
}
/** Un moment ouvré, `a` à `b` jours ouvrés après `ms`, toujours strictement après. */
function after(ms: number, a: number, b: number, r: Rnd): number {
  let t = at(addWorkdays(dayOf(ms), r.int(a, b)), r.int(8, 18), r.pick(MINUTES));
  if (t <= ms) {
    t = ms + r.int(25, 90) * MIN;
    if (dayOf(t) !== dayOf(ms) || new Date(t).getHours() >= 20) t = at(addWorkdays(dayOf(ms), 1), 9, r.pick(MINUTES));
  }
  return t;
}
/** Jamais dans le futur : au plus tard quelques minutes avant la génération. */
function past(ms: number, r: Rnd): number {
  return Math.min(ms, NOW_MS - r.int(2, 90) * MIN);
}
// Son propre tirage : ramener un fait dans le passé ne décale pas le hasard des autres.
const clockRnd = rnd("horloge");
/** Un moment strictement entre `a` et `b` : pour un fait tiré après `b` (aujourd'hui, l'arrêt d'une campagne). */
function within(a: number, b: number): number {
  return Math.round(a + (b - a) * clockRnd.range(0.2, 0.85));
}
/** `t` ramené aux heures de bureau (8 h – 19 h, en semaine) sans sortir de [`a`, `b`] : avant `t` d'abord, sinon après. */
function officeHours(t: number, a: number, b: number): number {
  const open = (ms: number) => {
    const d = new Date(ms);
    return d.getDay() % 6 !== 0 && d.getHours() >= 8 && d.getHours() < 19;
  };
  if (open(t)) return t;
  for (let s = t - 15 * MIN; s > a; s -= 15 * MIN) if (open(s)) return s;
  for (let s = t + 15 * MIN; s < b; s += 15 * MIN) if (open(s)) return s;
  return t;
}
function ym(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ---------- Petits outils de texte ----------
// Minuscule en tête seulement pour un mot courant : « Une migration Snowflake » → « une migration
// Snowflake », mais « Databricks en production » ou « SQL » restent tels quels.
const LOWER_START = new RegExp(
  "^(?:" +
    "Un|Une|Le|La|Les|L|De|Des|Du|D|Quelqu|Deux|Trois|Quatre|Cinq|Six|Huit|Douze|Pour|Avec|Dans|Sur|Au|Aux|Ce|Cette|Ces|" +
    "Idéalement|Début|Mi|Dès|Migration|Construction|Refonte|Mise|Pilotage|Product|Renfort|Contrôle|Déploiement|Développement|" +
    "Secteur|A|Pilote|Équipe|Toutes|Tout|Plus|Télétravail|Couper|Trancher|Piloter|Définir|Mettre|Accompagner|Recenser|Refondre|" +
    "Fiabiliser|Industrialiser|Migrer|Former|Construire|Écrire|Porter|Encadrer|Livrer|Concevoir|Préparer|Tenir|Animer|Arbitrer|" +
    "Reprendre|Rencontrer|Suivre|Documenter|Valider|Réaliser|Bâtir|Honnêtement" +
    ")(?=$|[\\s,’'-])",
  "u",
);
const lc = (s: string) => (s && LOWER_START.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** « Fintech » → « fintech », « BTP et immobilier » reste tel quel. */
const lowerSector = (s: string) => (/^[A-Z]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const COMMON_SKILL = /^(?:Gestion|Méthodes|Management|Conduite|Rédaction|Recette|Discovery|Reporting|Clôture|Audit|Fiscalité|Recouvrement|Prospection|Négociation|Recrutement|Sourcing|Entretiens|Paie|Droit|Marque|Grands|Développement|Services|Tests|Comptabilité|Contrôle|Modélisation|Budget|Trésorerie|Gouvernance|Réseaux|Cybersécurité|Microservices|Pédagogie|Observabilité)\b/u;
/** Une compétence au fil d'une phrase : « méthodes agiles », mais « Snowflake » ou « Power BI ». */
const skillWord = (s: string) => (COMMON_SKILL.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const skillsFr = (xs: string[]) => joinFr(xs.map(skillWord));
/** Every sentence starts with a capital, whatever the skill put at its start. */
const sentences = (s: string) => s.replace(/^\p{Ll}/u, (m) => m.toUpperCase()).replace(/([.!?]\s+)(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
/** « Migration de l’entrepôt… » → « la migration de l’entrepôt… » (objet of a mission, in a sentence). */
const FEMININE_LEAD = new Set(["Migration", "Construction", "Refonte", "Mise", "Industrialisation", "Reprise"]);
function definite(objet: string): string {
  const first = objet.split(/[\s’']/)[0];
  if (first === "Renfort") return `un ${lc(objet).replace(/^Renfort/, "renfort")}`;
  const lower = objet.charAt(0).toLowerCase() + objet.slice(1);
  if (/^[AEIOUYÉÈÊH]/.test(objet)) return `l’${lower}`;
  return `${FEMININE_LEAD.has(first) ? "la" : "le"} ${lower}`;
}
/** « Secteur assurance », mais « Secteur public » tel quel. */
const sectorLead = (s: string) => (/^secteur /i.test(s) ? s : `Secteur ${lowerSector(s)}`);
const KEEP_WORDS = new Set(["Java", "Python", "PHP", "SAP", "Microsoft", "Dynamics", "ABAP", "IA", "BI", "SOC", "IAM", "RSSI", "DAF", "RAF", "HRBP", "ERP", "SRE", "PMO", "MOA", "UX", "PO", "FI/CO", "MM/SD", "PP/QM", "S/4HANA", ".NET"]);
/** « Lead Data Engineer » → « lead data engineer », « Consultant·e SAP FI/CO » → « consultant·e SAP FI/CO ». */
const lowerTitle = (t: string) => t.split(" ").map((w) => (KEEP_WORDS.has(w) || /[a-z][A-Z]/.test(w) || /^[A-Z0-9./#-]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");
const uc = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/** « 1 ans » → « 1 an ». */
const years1 = (s: string) => s.replace(/(?<![\d,])1 ans(?![\p{L}\d])/gu, "1 an");
// Élision : « d’API de paiement », « d’ingénieur·e cloud », « d’Hélène », « d’HRBP » (h dit « ache »),
// mais « de huit » ou « de head of data » (h aspiré).
const MUTE_H = /^(?:hélène|hébergement|historique|homologation|humain|harmonisation|habilitation|hôpita|hrbp)/iu;
const elides = (word: string) => /^[aeiouàâäéèêëîïôöûüœæ]/iu.test(word) || MUTE_H.test(word);
/** « de » devant un mot : « de Snowflake », « d’API de paiement ». */
const deFr = (word: string) => (elides(word) ? `d’${word}` : `de ${word}`);
/** Remplit `{clé}` ; « de {clé} », « le {clé} », « la {clé} » ou « que {clé} » s'élident devant une voyelle. */
const fill = (tpl: string, vars: Record<string, string | number>) =>
  years1(
    tpl.replace(/(?:(?<![\p{L}\p{N}])([DdLl]e|[Ll]a|[Qq]ue) )?\{(\w+)\}/gu, (_, word: string | undefined, k: string) => {
      const value = String(vars[k] ?? "");
      if (!word) return value;
      return elides(value) ? `${word.slice(0, -1)}’${value}` : `${word} ${value}`;
    }),
  );
/** Sans doublon, dans l'ordre de première apparition. */
const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const joinFr = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} et ${xs[xs.length - 1]}`);
const pad = (n: number, w: number) => String(n).padStart(w, "0");

// Tranches de numéros réservées à la fiction (ARCEP).
const FICTION_PHONES: Record<string, string> = {
  "Île-de-France": "01 99 00",
  "Hauts-de-France": "03 53 01",
  "Grand Est": "03 53 01",
  "Bretagne": "02 61 91",
  "Pays de la Loire": "02 61 91",
  "Nouvelle-Aquitaine": "05 36 49",
  "Occitanie": "05 36 49",
};
function phone(r: Rnd, region?: string | null, mobile = false): string {
  const prefix = mobile || !region ? "06 39 98" : FICTION_PHONES[region] ?? "04 65 71";
  return `${prefix} ${pad(r.int(0, 99), 2)} ${pad(r.int(0, 99), 2)}`;
}

// ---------- Noms déjà pris par les écrans de démonstration ----------
function curatedNames(): Set<string> {
  const out = new Set<string>(["Hélène Vasseur", "Thomas Roux", "Nadia Benoît", "Julien Ravel", "Nadia Khelifi", "Pierre Beugnon"]);
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) {
        const text = fs.readFileSync(p, "utf8");
        for (const m of text.matchAll(/["«]\s?([A-ZÉÈÎ][\p{Ll}-]+(?:-[A-ZÉ][\p{Ll}]+)? (?:[A-ZÉ][\p{L}'’-]+)(?: [A-ZÉ][\p{L}'’-]+)?)/gu)) out.add(m[1]);
      }
    }
  };
  const src = path.join(ROOT, "src");
  if (fs.existsSync(src)) walk(src);
  // Les candidats générés par les campagnes de démonstration (lib/candidates.ts) : prénom × nom.
  const cand = path.join(ROOT, "src/lib/candidates.ts");
  if (fs.existsSync(cand)) {
    const text = fs.readFileSync(cand, "utf8");
    const list = (name: string) => [...(text.match(new RegExp(`const ${name} = \\[([^\\]]+)\\]`))?.[1].matchAll(/"([^"]+)"/g) ?? [])].map((m) => m[1]);
    for (const f of list("FIRST")) for (const l of list("LAST")) out.add(`${f} ${l}`);
  }
  return out;
}

const usedNames = curatedNames();
const nameRnd = rnd("noms");
function personName(): { first: string; last: string; name: string } {
  for (let i = 0; i < 60; i++) {
    const first = nameRnd.pick(PRENOMS);
    const last = nameRnd.pick(NOMS);
    const name = `${first} ${last}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return { first, last, name };
    }
  }
  // Base très grande : les homonymes existent aussi dans la vraie vie.
  const first = nameRnd.pick(PRENOMS);
  const last = `${nameRnd.pick(NOMS)}-${nameRnd.pick(NOMS)}`;
  return { first, last, name: `${first} ${last}` };
}

// ---------- Équipe Diametral ----------
interface TeamRow {
  id: string;
  first: string;
  last: string;
  title: string;
  role: "recruteur" | "business_manager" | "sponsor" | "lecteur";
  site: string;
  /** Part des campagnes qu'elle ou il mène. */
  load: number;
}

// Comme dans l'application (src/data/team.ts). Les parts suivent les rôles. Celle de Pierre est
// réglée pour qu'il mène autant de campagnes passées qu'avant (~54, dont les deux de la Caisse
// Rhodanienne) : ses campagnes en cours sont celles de la démonstration, pas de la base.
const TEAM: TeamRow[] = [
  { id: "pierre", first: "Pierre", last: "Beugnon", title: "Recruteur", role: "recruteur", site: "Lyon", load: 1.2 },
  { id: "nadia", first: "Nadia", last: "Benoît", title: "Chargé·e de recrutement", role: "recruteur", site: "Lyon", load: 1.3 },
  { id: "julie", first: "Julie", last: "Roche", title: "Business Manager", role: "business_manager", site: "Paris", load: 0.7 },
  { id: "marc", first: "Marc", last: "Dupuis", title: "Business Manager", role: "business_manager", site: "Lyon", load: 0.7 },
  { id: "claire", first: "Claire", last: "Lenoir", title: "Business Manager", role: "business_manager", site: "Paris", load: 0.7 },
];
for (const [title, role, site, load] of [
  // Mina Conti, désormais seule au recrutement à Paris, mène aussi ce que menait Julie Roche.
  ["Chargé·e de recrutement", "recruteur", "Paris", 1.6],
  ["Chargé·e de recrutement", "recruteur", "Lyon", 0.9],
  ["Business Manager", "business_manager", "Lyon", 0.6],
  ["Business Manager", "business_manager", "Paris", 0.6],
  ["Business Manager", "business_manager", "Grenoble", 0.4],
  ["Business Manager", "business_manager", "Nantes", 0.4],
  ["Business Manager", "business_manager", "Bordeaux", 0.4],
  ["Direction générale", "sponsor", "Lyon", 0],
  ["Contrôle de gestion interne", "lecteur", "Lyon", 0],
] as const) {
  const n = personName();
  TEAM.push({ id: slug(n.first) + "-" + slug(n.last).slice(0, 3), first: n.first, last: n.last, title, role, site, load });
}
const OWNERS = TEAM.filter((t) => t.load > 0);
const BMS = TEAM.filter((t) => t.role === "business_manager");

// ---------- Entreprises (fictives) et clients ----------
interface Company {
  id: string;
  name: string;
  sector: string;
  city: string;
  area: string;
  region: string;
  size: string;
  isClient: boolean;
  accountManager?: string;
  sinceMs?: number;
}

const areaOfCity = new Map<string, Area>();
for (const a of AREAS) for (const [c] of a.cities) areaOfCity.set(c, a);
const AREA_W: Weighted<Area>[] = AREAS.map((a) => [a, a.weight]);
const SECTOR_BY_LABEL = new Map(SECTORS.map((s) => [s.label, s]));

const coRnd = rnd("entreprises");
const N_COMPANIES = Math.round(460 * Math.max(1, Math.sqrt(SCALE)));
const companies: Company[] = [];
const companyNames = new Set<string>();
function addCompany(name: string, sector: string, city: string): Company {
  const area = areaOfCity.get(city) ?? AREAS[0];
  const size =
    sector === "Numérique" || sector === "Fintech"
      ? coRnd.weighted([["Start-up", 4], ["PME", 4], ["ETI", 2]] as Weighted<string>[])
      : coRnd.weighted([["PME", 4], ["ETI", 4], ["Grand groupe", 3]] as Weighted<string>[]);
  const c: Company = { id: `co-${pad(companies.length + 1, 4)}`, name, sector, city, area: area.label, region: area.region, size, isClient: false };
  companies.push(c);
  companyNames.add(name);
  return c;
}
for (const [name, sector, city] of FIXED_COMPANIES) addCompany(name, sector, city);
const SECTOR_W: Weighted<string>[] = SECTORS.map((s) => [s.label, s.weight]);
for (let guard = 0; companies.length < N_COMPANIES && guard < N_COMPANIES * 30; guard++) {
  const sector = coRnd.weighted(SECTOR_W);
  const name = coRnd.pick(SECTOR_BY_LABEL.get(sector)!.patterns).replace("{R}", coRnd.pick(ROOTS));
  if (companyNames.has(name)) continue;
  const area = coRnd.weighted(AREA_W);
  addCompany(name, sector, coRnd.weighted(area.cities));
}

// Clients de Diametral : surtout autour de Lyon et Paris, jamais un autre cabinet de conseil.
const N_CLIENTS = Math.round(N_COMPANIES * 0.5);
const FIXED_CLIENTS = new Set(["Caisse Rhodanienne", "Banque Saône", "Crédit des Alpes", "Assurances Lumière", "Mutuelle du Rhône", "Groupe Rhodanien", "Énergies du Rhône", "Transports Confluence", "Biscuiterie des Monts", "Mutuelle Atlantique", "Groupe Hexa"]);
const clientCandidates = companies.filter((c) => c.sector !== "Conseil" && !FIXED_CLIENTS.has(c.name));
const weightedClients = clientCandidates.map((c) => [c, c.area === "Lyon et environs" ? 5 : c.area === "Île-de-France" ? 3 : 1] as Weighted<Company>);
for (const c of companies) if (FIXED_CLIENTS.has(c.name)) c.isClient = true;
while (companies.filter((c) => c.isClient).length < N_CLIENTS && weightedClients.length) {
  const c = coRnd.weighted(weightedClients);
  c.isClient = true;
  weightedClients.splice(
    weightedClients.findIndex((x) => x[0] === c),
    1,
  );
}
const clients = companies.filter((c) => c.isClient);

// Caisse Rhodanienne, le client de la démonstration. 01c « Ce que l’on sait déjà du client » :
// « client depuis 2023 », « 2 missions passées avec Diametral, dont une migration de reporting en
// 2025. Dernier cadrage : mars 2026, avec Hélène Vasseur. » Ces dates-là sont fixes, et non
// relatives à l'ancre : la maquette les écrit en toutes lettres, et le décalage du serveur (les
// quelques jours écoulés depuis la génération) les laisse dans la même année, le cadrage en mars.
const CAISSE = companies.find((c) => c.name === "Caisse Rhodanienne")!;
const CAISSE_SINCE_MS = new Date(2023, 2, 14, 9).getTime(); // mardi 14 mars 2023

for (const c of clients) {
  const local = BMS.filter((b) => (c.area === "Île-de-France" ? b.site === "Paris" : b.site !== "Paris"));
  c.accountManager = c === CAISSE ? "marc" : coRnd.pick(local.length ? local : BMS).id;
  const since = at(-coRnd.int(60, 2400), 9);
  c.sinceMs = c === CAISSE ? CAISSE_SINCE_MS : since;
}
const companiesBySector = new Map<string, Company[]>();
for (const c of companies) {
  if (!companiesBySector.has(c.sector)) companiesBySector.set(c.sector, []);
  companiesBySector.get(c.sector)!.push(c);
}

// Interlocuteurs chez les clients.
interface Contact {
  id: string;
  companyId: string;
  first: string;
  last: string;
  role: string;
  email: string;
  phone: string;
}
const contacts: Contact[] = [];
const ctRnd = rnd("interlocuteurs");
for (const c of clients) {
  const people: { first: string; last: string; role: string }[] = [];
  if (c.name === "Caisse Rhodanienne") {
    people.push({ first: "Hélène", last: "Vasseur", role: "DSI adjointe" }, { first: "Thomas", last: "Roux", role: "Responsable data" });
  }
  const n = ctRnd.int(1, 3);
  const roles = ctRnd.sample(CONTACT_ROLES, n);
  for (const role of roles) {
    const p = personName();
    people.push({ first: p.first, last: p.last, role });
  }
  for (const p of people) {
    contacts.push({
      id: `ct-${pad(contacts.length + 1, 5)}`,
      companyId: c.id,
      first: p.first,
      last: p.last,
      role: p.role,
      email: `${slug(p.first)}.${slug(p.last)}@${slug(c.name)}.example`,
      phone: phone(ctRnd, c.region),
    });
  }
}

// ---------- Profils ----------
interface Experience {
  profile: number;
  position: number;
  title: string;
  company: string;
  city: string | null;
  start: string;
  end: string | null;
  contract: string;
  text: string;
  tags: string[];
}

interface Profile {
  n: number;
  id: string;
  first: string;
  last: string;
  name: string;
  family: Family;
  role: Role;
  years: number;
  company: string;
  sector: string;
  city: string | null;
  area: string | null;
  region: string | null;
  skills: string[];
  languages: [string, string][];
  freelance: boolean;
  tjm: number | null;
  headline: string;
  about: string;
  summary: string;
  degree: string | null;
  certs: { name: string; year: number }[];
  source: string;
  openToWork: boolean;
  email: string | null;
  phone: string | null;
  addedMs: number;
  readMs: number;
  situation: "never" | "contacted" | "aside" | "campaign";
  lastContactMs: number | null;
}

const FAMILY_W: Weighted<Family>[] = FAMILIES.map((f) => [f, f.weight]);
const TECH_FAMILIES = new Set<FamilyId>(["data", "cloud", "dev", "erp", "securite"]);
const YEAR_BUCKETS: Weighted<[number, number]>[] = [
  [[1, 2], 15],
  [[3, 7], 36],
  [[8, 12], 29],
  [[13, 20], 14],
  [[21, 32], 6],
];
function roleFor(f: Family, years: number, r: Rnd): Role {
  const fits = f.roles.filter((x) => years >= x.min && years <= x.max + 1);
  if (fits.length) return r.weighted(fits.map((x) => [x, x.weight] as Weighted<Role>));
  return f.roles.reduce((best, x) => (Math.abs((x.min + x.max) / 2 - years) < Math.abs((best.min + best.max) / 2 - years) ? x : best));
}
function tjmFor(f: Family, years: number, area: string | null, r: Rnd): number {
  const [lo, hi] = f.tjm;
  const k = Math.max(0, Math.min(1.25, (years - 2) / 12));
  const idf = area === "Île-de-France" ? 1.08 : area === "Étranger" ? 1.25 : 1;
  return Math.round(((lo + (hi - lo) * k) * idf * r.range(0.9, 1.1)) / 10) * 10;
}
function employer(f: Family, area: string | null, r: Rnd, not?: string): Company {
  const sector = r.weighted(f.sectors);
  const list = companiesBySector.get(sector) ?? companies;
  const local = area ? list.filter((c) => c.area === area && c.name !== not) : [];
  if (local.length && r.chance(0.7)) return r.pick(local);
  const any = list.filter((c) => c.name !== not);
  return r.pick(any.length ? any : companies);
}

const N_PROFILES = Math.round(36_000 * SCALE);
const prRnd = rnd("profils");
const profiles: Profile[] = [];
const experiences: Experience[] = [];
const SOURCES: Weighted<string>[] = [["linkedin", 82], ["candidature", 10], ["cooptation", 5], ["ancien·ne consultant·e", 3]];

// Profils des maquettes, hors campagne (15 · Base de profils), gardés avec leur identifiant.
const NAMED_PROFILES: { id: string; first: string; last: string; family: FamilyId; role: string; company: string; city: string; years: number; skills: string[]; situation: Profile["situation"]; readDaysAgo: number }[] = [
  { id: "pool-victor", first: "Victor", last: "Lemaire", family: "data", role: "Head of Data", company: "Groupe Rhodanien", city: "Lyon", years: 14, skills: ["Snowflake", "Airflow", "SQL", "Python", "Management d’équipe"], situation: "never", readDaysAgo: 7 },
  { id: "pool-nora", first: "Nora", last: "Gautier", family: "data", role: "Head of Data & IA", company: "Assurances Lumière", city: "Lyon", years: 12, skills: ["Machine learning", "Python", "SQL", "Management d’équipe"], situation: "aside", readDaysAgo: 41 },
  { id: "pool-theo", first: "Théo", last: "Bernard", family: "data", role: "Data Engineering Manager", company: "Fintech Arpège", city: "Grenoble", years: 9, skills: ["Snowflake", "dbt", "SQL", "Python", "Management d’équipe"], situation: "never", readDaysAgo: 12 },
  { id: "pool-elsa", first: "Elsa", last: "Marchand", family: "data", role: "Analytics Engineer Lead", company: "Néobanque Ilot", city: "Villeurbanne", years: 8, skills: ["Snowflake", "dbt", "SQL", "Looker"], situation: "never", readDaysAgo: 19 },
];
const forcedSituation = new Map<number, Profile["situation"]>();

function makeExperiences(p: Profile, r: Rnd) {
  const f = p.family;
  const totalMonths = Math.max(10, p.years * 12 + r.int(-4, 4));
  const currentMonths = Math.min(totalMonths, 6 + Math.floor(Math.pow(r(), 1.4) * 70));
  let endMs: number | null = null;
  let startMs = new Date(Y, M - currentMonths, 1).getTime();
  let monthsLeft = totalMonths - currentMonths;
  const tagsFor = () => r.sample([...p.skills.slice(0, 5), ...r.sample(f.extra, 2)], r.int(2, 5)).filter((t, i, a) => a.indexOf(t) === i);
  const text = (company: string) => {
    const s = r.sample(p.skills.length >= 2 ? p.skills : [...p.skills, ...f.extra], 2);
    return sentences(fill(r.pick(f.xp), { s1: skillWord(s[0] ?? "SQL"), s2: skillWord(s[1] ?? s[0] ?? "Excel"), company }));
  };
  experiences.push({
    profile: p.n,
    position: 0,
    title: p.role.title,
    company: p.company,
    city: p.city,
    start: ym(startMs),
    end: null,
    contract: p.freelance ? "Freelance" : r.chance(0.92) ? "CDI" : "CDD",
    text: text(p.company),
    tags: tagsFor(),
  });
  let position = 1;
  let yearsAt = Math.max(0, p.years - currentMonths / 12);
  let last = p.company;
  while (monthsLeft > 3 && position < 4) {
    const dur = position === 3 ? monthsLeft : Math.min(monthsLeft, r.int(22, 70));
    endMs = startMs;
    startMs = new Date(new Date(endMs).getFullYear(), new Date(endMs).getMonth() - dur, 1).getTime();
    yearsAt = Math.max(0, yearsAt - dur / 12);
    const role = roleFor(f, Math.round(yearsAt + dur / 24), r);
    const co = employer(f, p.area, r, last);
    last = co.name;
    const isFirst = monthsLeft - dur <= 3;
    experiences.push({
      profile: p.n,
      position,
      title: role.title,
      company: co.name,
      city: r.chance(0.75) ? p.city : co.city,
      start: ym(startMs),
      end: ym(endMs - DAY),
      contract: isFirst && yearsAt < 1.5 && r.chance(0.4) ? "Alternance" : r.chance(0.12) ? "Freelance" : "CDI",
      text: text(co.name),
      tags: tagsFor(),
    });
    monthsLeft -= dur;
    position++;
  }
}

function makeProfile(n: number, named?: (typeof NAMED_PROFILES)[number]): Profile {
  const r = prRnd;
  const family = named ? FAMILIES.find((f) => f.id === named.family)! : r.weighted(FAMILY_W);
  let years: number;
  if (named) years = named.years;
  else {
    const [a, b] = r.weighted(YEAR_BUCKETS);
    years = r.int(a, b);
  }
  const role: Role = named ? { title: named.role, min: 0, max: 40, weight: 1 } : roleFor(family, years, r);
  const who = named ? { first: named.first, last: named.last, name: `${named.first} ${named.last}` } : personName();
  const unknownPlace = !named && r.chance(0.05);
  const area = named ? areaOfCity.get(named.city)! : unknownPlace ? null : r.weighted(AREA_W);
  const city = named ? named.city : area ? r.weighted(area.cities) : null;

  // Compétences : celles du poste d'abord, puis le socle de la famille, puis quelques autres.
  const skills: string[] = [];
  const add = (s: string) => {
    if (!skills.includes(s)) skills.push(s);
  };
  if (named) named.skills.forEach(add);
  else {
    for (const s of role.skills ?? []) if (r.chance(0.85)) add(s);
    for (const s of family.core) if (r.chance(0.8)) add(s);
    if (role.lead && r.chance(0.75)) add("Management d’équipe");
    for (const [s, p] of role.sometimes ?? []) if (r.chance(p)) add(s);
    for (const s of r.sample(family.extra, r.int(1, 5))) if (skills.length < 9) add(s);
    if (skills.length < 3) for (const s of r.sample(family.extra, 3)) add(s);
  }

  const languages: [string, string][] = [];
  if (named || r.chance(0.93)) languages.push(["Français", "langue maternelle"]);
  else languages.push(["Français", r.pick(["courant", "bilingue", "professionnel"])]);
  for (const l of LANGUAGES) if (r.chance(l.p)) languages.push([l.name, r.weighted(l.levels)]);

  const freelance = !named && family.id !== "business" && years >= 3 && r.chance(0.12);
  const current = named ? companies.find((c) => c.name === named.company)! : employer(family, area?.label ?? null, r);
  const company = freelance ? "Freelance" : current.name;
  const sector = current.sector;
  const s = skills.slice(0, 3);
  const headline = freelance
    ? `${role.title} freelance · ${joinFr(s.slice(0, 2))}`
    : r.chance(0.65)
      ? `${role.title} chez ${company}`
      : `${role.title} · ${s.join(", ")}`;
  // Les phrases disent déjà « secteur {sector} » : « Secteur public » y devient « public ».
  const about = sentences(fill(r.pick(family.about), { role: role.title, years, s1: skillWord(s[0] ?? ""), s2: skillWord(s[1] ?? s[0] ?? ""), sector: lowerSector(sector).replace(/^secteur /u, "") }));
  const summary = role.lead && r.chance(0.5)
    ? `${skillsFr(s.slice(0, 2))} ; équipe de ${r.pick(["quatre", "cinq", "six", "huit", "douze"])}`
    : r.pick([
        TECH_FAMILIES.has(family.id) ? `${skillsFr(s.slice(0, 2))} en production` : `${skillsFr(s.slice(0, 2))} au quotidien`,
        `${sectorLead(sector)}, ${skillsFr(s.slice(0, 2))}`,
        years1(`${s[0] ?? role.title}, ${years} ans d’expérience`),
      ]);

  const addedDay = named ? named.readDaysAgo + 30 : r.chance(0.05) ? r.int(0, 29) : 30 + Math.floor(Math.pow(r(), 0.9) * 870);
  const fresh = r();
  const readDay = named ? named.readDaysAgo : Math.min(addedDay, fresh < 0.48 ? r.int(0, 89) : fresh < 0.78 ? r.int(90, 364) : r.int(365, 900));
  const region = area?.region ?? null;
  const hasContact = !named && r.chance(0.24);

  const p: Profile = {
    n,
    id: named ? named.id : `p-${pad(n, 6)}`,
    first: who.first,
    last: who.last,
    name: who.name,
    family,
    role,
    years,
    company,
    sector,
    city,
    area: area?.label ?? null,
    region,
    skills,
    languages,
    freelance,
    tjm: freelance ? tjmFor(family, years, area?.label ?? null, r) : null,
    headline,
    about,
    summary: uc(summary),
    degree: r.chance(0.86) ? r.pick(family.degrees) : null,
    certs: family.certs.length && r.chance(0.35) ? r.sample(family.certs, r.int(1, 2)).map((name) => ({ name, year: Y - r.int(0, 6) })) : [],
    source: named ? "linkedin" : r.weighted(SOURCES),
    openToWork: !named && r.chance(0.07),
    email: hasContact ? `${slug(who.first)}.${slug(who.last)}${r.chance(0.3) ? r.int(1, 99) : ""}@${r.pick(["mail.example", "courriel.example", "boite.example"])}` : null,
    phone: hasContact && r.chance(0.7) ? phone(r, region, true) : null,
    addedMs: past(workAt(workdayBack((addedDay * 5) / 7), r, 7, 20), r),
    readMs: 0,
    situation: "never",
    lastContactMs: null,
  };
  p.readMs = Math.max(p.addedMs, past(Math.max(p.addedMs, workAt(workdayBack((readDay * 5) / 7), r, 7, 20)), r));
  if (named) forcedSituation.set(n, named.situation);
  makeExperiences(p, r);
  return p;
}

for (const named of NAMED_PROFILES) profiles.push(makeProfile(profiles.length + 1, named));
while (profiles.length < N_PROFILES) profiles.push(makeProfile(profiles.length + 1));

// Index pour composer les campagnes : famille → poste → profils.
const byFamily = new Map<FamilyId, Profile[]>();
for (const p of profiles) {
  if (!byFamily.has(p.family.id)) byFamily.set(p.family.id, []);
  byFamily.get(p.family.id)!.push(p);
}

// ---------- Consultants de Diametral (« D'abord chez Diametral ») ----------
interface Consultant {
  id: string;
  first: string;
  last: string;
  family: Family;
  role: string;
  years: number;
  skills: string[];
  city: string;
  status: "mission" | "intercontrat";
  clientId: string | null;
  missionEndMs: number | null;
  availableMs: number;
  tjm: number;
}
const csRnd = rnd("consultants");
const consultants: Consultant[] = [];
const N_CONSULTANTS = Math.round(360 * Math.max(1, Math.sqrt(SCALE)));
const CONSULTANT_FAMILIES: Weighted<Family>[] = FAMILIES.filter((f) => f.id !== "business").map((f) => [f, f.weight]);
function addConsultant(c: Omit<Consultant, "id">) {
  consultants.push({ id: `cs-${pad(consultants.length + 1, 4)}`, ...c });
}
{
  const data = FAMILIES.find((f) => f.id === "data")!;
  const caisse = companies.find((c) => c.name === "Caisse Rhodanienne")!;
  const banque = companies.find((c) => c.name === "Banque Saône")!;
  addConsultant({ first: "Julien", last: "Ravel", family: data, role: "Architecte data", years: 12, skills: ["Snowflake", "AWS", "dbt", "Terraform"], city: "Lyon", status: "mission", clientId: banque.id, missionEndMs: at(32, 18), availableMs: at(33, 9), tjm: 820 });
  addConsultant({ first: "Nadia", last: "Khelifi", family: data, role: "PO Data", years: 9, skills: ["Méthodes agiles", "SQL", "Snowflake"], city: "Lyon", status: "mission", clientId: caisse.id, missionEndMs: at(16, 18), availableMs: at(17, 9), tjm: 720 });
}
while (consultants.length < N_CONSULTANTS) {
  const r = csRnd;
  const family = r.weighted(CONSULTANT_FAMILIES);
  const [a, b] = r.weighted(YEAR_BUCKETS.slice(1));
  const years = r.int(a, b);
  const role = roleFor(family, years, r);
  const who = personName();
  const city = r.weighted([["Lyon", 45], ["Paris", 33], ["Grenoble", 7], ["Nantes", 5], ["Bordeaux", 5], ["Villeurbanne", 5]] as Weighted<string>[]);
  const onMission = r.chance(0.86);
  const near = clients.filter((c) => (city === "Paris" ? c.area === "Île-de-France" : c.area !== "Île-de-France"));
  const client = r.pick(near.length ? near : clients);
  const end = onMission ? at(r.int(-5, 240), 18) : null;
  addConsultant({
    first: who.first,
    last: who.last,
    family,
    role: role.title,
    years,
    skills: r.sample(unique([...(role.skills ?? []), ...family.core, ...family.extra]), r.int(3, 6)),
    city,
    status: onMission && end! > NOW_MS ? "mission" : "intercontrat",
    clientId: onMission ? client.id : null,
    missionEndMs: end,
    availableMs: onMission && end! > NOW_MS ? end! + 15 * HOUR : at(0, 9),
    tjm: tjmFor(family, years, city === "Paris" ? "Île-de-France" : null, r),
  });
}

// ---------- Campagnes ----------
type CampaignStatus = "scoping" | "searching" | "active" | "closed";
type Origin = "written" | "voice" | "meeting" | "jobPosting" | "reuse";
interface Target {
  rank: number;
  title: string;
  pitch: string;
  risk: string;
  fit: number;
  checked: boolean;
  inBase: number;
  total: number;
}
interface Campaign {
  n: number;
  id: string;
  kind: "mission" | "cdi";
  family: Family;
  theme?: MissionTheme;
  title: string;
  name: string;
  client?: Company;
  owner: TeamRow;
  bm: TeamRow;
  status: CampaignStatus;
  outcome: "pourvue" | "arretee" | null;
  stopReason: string | null;
  origin: Origin;
  city: string;
  area: Area;
  expMin: number;
  expMax: number;
  skills: string[];
  languages: string;
  sectorLabel: string | null;
  start: string | null;
  duration: string | null;
  rhythm: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  createdMs: number;
  launchedMs: number | null;
  closedMs: number | null;
  eligible: number;
  read: number;
  targets: Target[];
  lastActivityMs: number;
  scopingMessages: number;
  fieldsUnderstood: number;
  /** Historique écrit à la main : qui parlait pour le client à la réunion de cadrage. */
  speakers?: string[];
  /** Historique écrit à la main : un cadrage plus tard sur la même mission (la suite). */
  followUp?: { heldMs: number; speakers: string[] };
}
interface CandidateRow {
  id: string;
  campaign: Campaign;
  profile: Profile;
  match: number;
  why: string;
  status: "to_approach" | "draft_ready" | "sent" | "replied";
  stage: string;
  intent: "interested" | "later" | "not_interested" | null;
  addedMs: number;
  approachedMs: number | null;
  repliedMs: number | null;
  removedMs: number | null;
  lastMs: number;
}
interface MessageRow {
  candidate: CandidateRow;
  direction: "out" | "in";
  kind: "approche" | "relance" | "reponse" | "creneaux";
  sentMs: number;
  edited: number | null;
  authorId: string | null;
  body: string;
}
interface InterviewRow {
  id: string;
  candidate: CandidateRow;
  n: number;
  interviewerId: string;
  scheduledMs: number;
  durationMin: number;
  mode: string;
  status: "prevu" | "mene" | "annule";
  decision: "go" | "no_go" | "a_revoir" | null;
  transcript: number | null;
}
interface OfferRow {
  id: string;
  candidate: CandidateRow;
  kind: "cdi" | "mission";
  amount: number;
  status: "validation" | "envoyee" | "signature" | "signee" | "refusee";
  validatorId: string;
  createdMs: number;
  sentMs: number | null;
  decidedMs: number | null;
}
interface RelationRow {
  id: string;
  profile: Profile;
  candidate: CandidateRow;
  ownerId: string;
  kind: "relance" | "a_reprendre";
  reason: string;
  createdMs: number;
  resumeMs: number;
  status: "active" | "faite";
}
interface MeetingRow {
  id: string;
  campaign: Campaign;
  heldMs: number;
  durationMin: number;
  recorded: number;
  participants: string;
  lines: { at: number; speaker: string; text: string }[];
}

const cpRnd = rnd("campagnes");
const N_CAMPAIGNS = Math.round(480 * SCALE);
const campaigns: Campaign[] = [];
const candidates: CandidateRow[] = [];
const messages: MessageRow[] = [];
const interviews: InterviewRow[] = [];
const offers: OfferRow[] = [];
const relations: RelationRow[] = [];
const meetings: MeetingRow[] = [];
const OWNER_W: Weighted<TeamRow>[] = OWNERS.map((o) => [o, o.load]);
const CAMPAIGN_FAMILY_W: Weighted<Family>[] = FAMILIES.map((f) => [f, f.id === "business" ? 4 : f.weight]);

function siteArea(site: string): Area {
  return areaOfCity.get(site) ?? AREAS[0];
}
function expRange(roles: Role[], r: Rnd): [number, number] {
  const lo = Math.max(1, Math.round(Math.min(...roles.map((x) => x.min)) + r.int(0, 3)));
  const hi = Math.max(lo + 3, Math.min(20, lo + r.int(4, 9)));
  return [lo, hi];
}
function yearsLabel(a: number, b: number): string {
  return b >= 20 ? `${a} ans et plus` : `${a} à ${b} ans`;
}
function startLabel(createdMs: number, r: Rnd): string {
  const d = new Date(createdMs);
  const k = r.int(0, 2);
  const month = MONTHS[(d.getMonth() + 1 + k) % 12];
  return r.weighted([[`Début ${month}`, 5], [`Mi-${month}`, 2], ["Dès que possible", 3]] as Weighted<string>[]);
}
const SECTOR_DESC: Record<string, string> = {
  Banque: "une banque régionale",
  Assurance: "un assureur",
  Industrie: "un groupe industriel",
  Énergie: "un acteur de l’énergie",
  Numérique: "un éditeur de logiciels",
  Distribution: "une enseigne de distribution",
  "Transport et logistique": "un groupe de transport et de logistique",
  Santé: "un laboratoire",
  "Secteur public": "un établissement public",
  Fintech: "une fintech",
  Télécoms: "un opérateur télécom",
  Agroalimentaire: "un groupe agroalimentaire",
  "BTP et immobilier": "un groupe immobilier",
  Services: "un groupe de services",
};
const STOP_REASONS = ["Besoin annulé par le client", "Mission attribuée à un autre prestataire", "Poste gelé", "Pourvu en interne", "Budget non validé"];

/** Profils d'une campagne : la famille et les postes visés, la zone, la séniorité. */
function poolFor(c: Campaign, n: number, r: Rnd): Profile[] {
  const titles = new Set(c.targets.filter((t) => t.checked).map((t) => t.title));
  const fam = (byFamily.get(c.family.id) ?? []).filter((p) => titles.has(p.role.title));
  const inYears = (p: Profile) => p.years >= c.expMin - 1 && p.years <= c.expMax + 2;
  const local = fam.filter((p) => inYears(p) && p.area === c.area.label);
  if (local.length >= n) return r.sample(local, n);
  // Pas assez sur place : la même région, puis ailleurs (télétravail, mobilité).
  const region = fam.filter((p) => inYears(p) && p.area !== c.area.label && p.region === c.area.region);
  const elsewhere = fam.filter((p) => inYears(p) && p.region !== c.area.region);
  return [...local, ...r.sample(region, n - local.length), ...r.sample(elsewhere, Math.max(0, n - local.length - region.length))].slice(0, n);
}

function matchScore(r: Rnd): number {
  return r.weighted([[95, 30], [96, 25], [97, 20], [98, 15], [99, 10]] as Weighted<number>[]);
}

function whyFor(c: Campaign, p: Profile, r: Rnd): string {
  const common = p.skills.filter((s) => c.skills.includes(s));
  const s = [...common, ...p.skills.filter((x) => !common.includes(x))].slice(0, 2);
  // A skill the role title does not already say (« Développeur·se Python ; Python »).
  const extra = skillWord([...common, ...p.skills].find((x) => !p.role.title.toLowerCase().includes(x.toLowerCase())) ?? s[0] ?? p.role.title);
  const options = [
    years1(`${skillsFr(s)} ${TECH_FAMILIES.has(p.family.id) ? "en production" : "au quotidien"} ; ${p.years} ans d’expérience`),
    p.freelance ? `${p.role.title} freelance ; ${extra}` : `${p.role.title} chez ${p.company} ; ${extra}`,
    `${sectorLead(p.sector)}, ${skillsFr(s)}`,
  ];
  if (c.theme) options.push(`A déjà mené une mission ${deFr(c.theme.name)} ; ${extra}`);
  if (p.role.lead) options.push(`${skillsFr(s)} ; équipe de ${r.pick(["quatre", "cinq", "six", "huit"])}`);
  return uc(r.pick(options));
}

/** « une banque régionale basée à Lyon », « un assureur basé à Paris ». */
function clientDesc(desc: string, city: string): string {
  return `${desc} ${desc.startsWith("une ") ? "basée" : "basé"} à ${city}`;
}

function approachText(cand: CandidateRow, r: Rnd): string {
  const c = cand.campaign;
  const p = cand.profile;
  const sender = `${c.owner.first} ${c.owner.last}, Diametral`;
  const vars = {
    first: p.first,
    company: p.company === "Freelance" ? "vos dernières missions" : p.company,
    role: lowerTitle(p.role.title),
    why_lc: lc(cand.why),
    client_desc: c.client ? clientDesc(SECTOR_DESC[c.client.sector] ?? "un client", c.client.city) : "un client",
    duration: c.duration ? lc(c.duration.split(",")[0]) : "plusieurs mois",
    city: c.city,
    objet_lc: c.theme ? lc(c.theme.objet) : lc(c.title),
    objet_def: c.theme ? definite(c.theme.objet) : `le poste ${deFr(lowerTitle(c.title))}`,
    start: c.start ? c.start.charAt(0).toLowerCase() + c.start.slice(1) : "début de trimestre",
    title: lowerTitle(c.title),
    sender,
  };
  const opening = fill(r.pick(APPROACH_OPENINGS), vars).replace("chez vos dernières missions", "dans vos dernières missions");
  const body = fill(r.pick(c.kind === "mission" ? APPROACH_BODIES_MISSION : APPROACH_BODIES_CDI), vars);
  return `${opening}\n\n${body}\n\n${fill(r.pick(APPROACH_CLOSINGS), vars)}`;
}

function needJson(c: Campaign, meetingLines: MeetingRow | undefined): string | null {
  if (c.kind !== "mission" || !c.theme) return null;
  const t = c.theme;
  const atOf = (key: string) => meetingLines?.lines.find((l) => l.speaker !== c.owner.first + " " + c.owner.last && l.text && l.at && (l as { key?: string }).key === key)?.at;
  const line = (key: string, label: string, value: string, section: "mission" | "conditions", provenance = "said") => ({ key, label, value, provenance, section, ...(atOf(key) ? { at: atOf(key) } : {}) });
  return JSON.stringify({
    origin: c.origin,
    name: c.name,
    client: c.client?.name,
    headline: `${c.client?.name} cherche quelqu’un pour ${lc(t.tasks[0])}`,
    summary: `${c.client?.name} cherche quelqu’un pour ${definite(t.objet)}, ${c.start ? `à démarrer ${c.start.charAt(0).toLowerCase()}${c.start.slice(1)}` : "dès que possible"}, pour ${c.duration ? lc(c.duration.split(",")[0]) : "plusieurs mois"}.`,
    lines: [
      line("objet", "Objet", t.objet, "mission"),
      line("client", "Client", c.client?.name ?? "", "mission"),
      line("equipe", "Équipe en place", uc(t.equipe), "mission"),
      line("manque", "Ce qui manque", t.manque, "mission", "deduced"),
      line("nonNegociable", "Non négociable", t.nonNegociable, "mission"),
      line("demarrage", "Démarrage", c.start ?? "Dès que possible", "conditions"),
      line("duree", "Durée", c.duration ?? "", "conditions"),
      line("rythme", "Rythme", c.rhythm ?? "", "conditions"),
      line("budget", "Budget", `${c.budgetMin} à ${c.budgetMax} € par jour`, "conditions"),
    ],
    experience: { min: c.expMin, max: c.expMax, byAssistant: false },
    targets: c.targets.map((x) => ({ id: slug(x.title), title: x.title, pitch: x.pitch, risk: x.risk, fit: x.fit, inBase: x.inBase, total: x.total, checked: x.checked })),
    tasks: t.tasks,
    evolution: [],
    common: t.common.map((text) => ({ text })),
    success: { quote: t.success },
    toClarify: [],
    internal: [],
  });
}

function fieldsJson(c: Campaign): string {
  return JSON.stringify({
    seniority: yearsLabel(c.expMin, c.expMax),
    location: c.city,
    skills: joinFr(c.skills.slice(0, 3)),
    languages: c.languages,
    contract: c.kind === "mission" ? `Mission, ${lc(c.duration?.split(",")[0] ?? "6 mois")}` : "CDI",
    // Le nom seul, en minuscule, comme dans l'application (« banque ») : elle écrit « venant du secteur … ».
    ...(c.sectorLabel ? { sectors: lowerSector(c.sectorLabel).replace(/^secteur /u, "") } : {}),
  });
}

/** Une campagne écrite à la main : une mission pourvue, datée, née d'une réunion de cadrage. */
interface FixedCampaign {
  family: Family;
  theme: MissionTheme;
  client: Company;
  owner: TeamRow;
  /** La réunion de cadrage, qui crée la campagne. */
  createdMs: number;
  speakers: string[];
  followUp?: Campaign["followUp"];
}

// Caisse Rhodanienne : ses deux missions passées (voir CAISSE), menées par Pierre avec Marc Dupuis,
// son Business Manager. Aucune campagne tirée au hasard ne la vise.
const DATA_FAMILY = FAMILIES.find((f) => f.id === "data")!;
const PIERRE = TEAM.find((t) => t.id === "pierre")!;
const CAISSE_HISTORY: FixedCampaign[] = [
  {
    family: DATA_FAMILY,
    theme: DATA_FAMILY.themes.find((t) => t.name === "reporting réglementaire")!,
    client: CAISSE,
    owner: PIERRE,
    createdMs: new Date(2024, 3, 9, 10).getTime(), // mardi 9 avril 2024
    speakers: ["Hélène Vasseur", "Thomas Roux"],
  },
  {
    family: DATA_FAMILY,
    theme: REPORTING_MIGRATION,
    client: CAISSE,
    owner: PIERRE,
    createdMs: new Date(2025, 8, 16, 10).getTime(), // mardi 16 septembre 2025
    speakers: ["Hélène Vasseur", "Thomas Roux"],
    // « Dernier cadrage : mars 2026, avec Hélène Vasseur » : la suite de cette mission, avec elle seule.
    followUp: { heldMs: new Date(2026, 2, 10, 10).getTime(), speakers: ["Hélène Vasseur"] }, // mardi 10 mars 2026
  },
];
const RANDOM_CLIENTS = clients.filter((c) => c !== CAISSE);

interface CampaignDraw {
  createdDay: number;
  status: CampaignStatus;
  owner: TeamRow;
  family: Family;
  kind: "mission" | "cdi";
  theme?: MissionTheme;
  client?: Company;
}

/** Âge, statut, responsable, métier et client d'une campagne tirée au hasard. */
function drawCampaign(k: number, r: Rnd): CampaignDraw {
  // Quelques campagnes en cadrage chez les collègues, puis deux ans d'historique.
  const early = k <= Math.max(3, Math.round(5 * SCALE));
  const ageWork = early ? r.int(0, 1) : Math.round(520 * Math.pow(r(), 1.35));
  const createdDay = workdayBack(ageWork);
  const ageDays = -createdDay;
  // Statut selon l'âge de la campagne.
  let status: CampaignStatus;
  if (early) status = "scoping";
  else if (ageDays <= 2) status = r.chance(0.55) ? "scoping" : "searching";
  else if (ageDays <= 6) status = r.chance(0.25) ? "searching" : "active";
  else if (ageDays <= 80) status = r.chance(0.8) ? "active" : "closed";
  else status = "closed";
  let owner = r.weighted(OWNER_W);
  // Les campagnes en cours de Pierre sont celles de la démonstration (store) : ici, son historique,
  // assez ancien pour être bouclé (close trop jeune, une campagne rouvre faute de signature).
  while (owner.id === "pierre" && (status !== "closed" || ageDays <= 80)) owner = r.weighted(OWNER_W);
  const family = r.weighted(CAMPAIGN_FAMILY_W);
  const kind: "mission" | "cdi" = family.themes.length && r.chance(0.55) ? "mission" : "cdi";
  const theme = kind === "mission" ? r.pick(family.themes) : undefined;
  const site = siteArea(owner.site).label;
  const client = kind === "mission" ? r.weighted(RANDOM_CLIENTS.map((c) => [c, c.area === site ? 6 : 1] as Weighted<Company>)) : undefined;
  return { createdDay, status, owner, family, kind, theme, client };
}

function makeCampaign(k: number, r: Rnd, fixed?: FixedCampaign): void {
  const { createdDay, status, owner, family, kind, theme, client }: CampaignDraw = fixed
    ? { ...fixed, createdDay: dayOf(fixed.createdMs), status: "closed", kind: "mission" }
    : drawCampaign(k, r);
  const ageDays = -createdDay;
  const area = client ? areaOfCity.get(client.city) ?? siteArea(owner.site) : siteArea(owner.site);
  const city = client ? client.city : owner.site;
  const local = BMS.filter((b) => b.site === owner.site);
  const bm = client?.accountManager ? TEAM.find((t) => t.id === client.accountManager)! : r.pick(local.length ? local : BMS);

  // Profils visés : ceux du thème pour une mission, le poste (et un voisin) pour un CDI.
  const targets: Target[] = [];
  if (theme) {
    theme.targets.forEach((t, i) => targets.push({ rank: i + 1, title: t.title, pitch: t.pitch, risk: t.risk, fit: t.fit, checked: t.fit >= 3 || r.chance(0.3), inBase: 0, total: 0 }));
  } else {
    const senior = family.roles.filter((x) => x.max >= 8);
    const main = r.weighted((senior.length ? senior : family.roles).map((x) => [x, x.weight] as Weighted<Role>));
    targets.push({ rank: 1, title: main.title, pitch: "Le poste tel que décrit.", risk: "", fit: 4, checked: true, inBase: 0, total: 0 });
    const near = family.roles.filter((x) => x !== main && Math.abs(x.min - main.min) <= 3);
    if (near.length && r.chance(0.5)) {
      const x = r.pick(near);
      targets.push({ rank: 2, title: x.title, pitch: "Un profil voisin, souvent pertinent.", risk: "Risque : à vérifier en entretien.", fit: 3, checked: r.chance(0.6), inBase: 0, total: 0 });
    }
  }
  const targetRoles = family.roles.filter((x) => targets.some((t) => t.title === x.title));
  const [expMin, expMax] = expRange(targetRoles.length ? targetRoles : family.roles, r);
  const skills = theme ? theme.skills : r.sample(unique([...(targetRoles[0]?.skills ?? []), ...family.core]), 3);
  const title = theme ? `Mission ${theme.name}` : targets[0].title;
  const name = theme ? `${title} · ${client!.name}` : title;
  const origin: Origin = fixed
    ? "meeting"
    : kind === "mission"
      ? r.weighted([["written", 35], ["voice", 15], ["meeting", 35], ["jobPosting", 8], ["reuse", 7]] as Weighted<Origin>[])
      : r.weighted([["written", 50], ["voice", 15], ["meeting", 10], ["jobPosting", 18], ["reuse", 7]] as Weighted<Origin>[]);
  const createdMs = fixed ? fixed.createdMs : past(workAt(createdDay, r, 8, 17), r);
  // Jamais lancée avant d'être commencée (une campagne commencée il y a quelques minutes).
  const launchedMs = status === "scoping" ? null : Math.max(createdMs + MIN, past(origin === "meeting" ? after(createdMs, 0, 2, r) : createdMs + r.int(15, 150) * MIN, r));
  const budgetMid = theme ? tjmFor(family, (expMin + expMax) / 2, area.label, r) : 0;
  const c: Campaign = {
    n: k,
    id: `cp-${pad(k, 4)}`,
    kind,
    family,
    theme,
    title,
    name,
    client,
    owner,
    bm,
    status,
    outcome: null,
    stopReason: null,
    origin,
    city,
    area,
    expMin,
    expMax,
    skills,
    languages: r.weighted([["Anglais professionnel", 5], ["Anglais courant", 3], ["Français et anglais", 2]] as Weighted<string>[]),
    sectorLabel: theme && client ? client.sector : r.chance(0.5) ? r.weighted(family.sectors) : null,
    start: theme ? startLabel(createdMs, r) : null,
    duration: theme ? r.pick(["3 mois, renouvelable", "6 mois, renouvelable", "9 mois au moins, renouvelable", "12 mois"]) : null,
    rhythm: theme ? r.pick([`3 jours par semaine sur site, à ${city}`, `2 jours par semaine sur site, à ${city}`, `Sur site à ${city}, télétravail le vendredi`, `Télétravail, un jour par semaine à ${city}`]) : null,
    budgetMin: theme ? Math.round((budgetMid * 0.9) / 50) * 50 : null,
    budgetMax: theme ? Math.round((budgetMid * 1.05) / 50) * 50 : null,
    createdMs,
    launchedMs,
    closedMs: null,
    eligible: status === "scoping" ? 0 : r.int(240, 3200),
    read: 0,
    targets,
    lastActivityMs: launchedMs ?? createdMs,
    scopingMessages: r.int(2, 9),
    fieldsUnderstood: status === "scoping" ? r.int(2, 8) : r.int(8, 11),
    ...(fixed ? { speakers: fixed.speakers, followUp: fixed.followUp } : {}),
  };
  c.read = status === "searching" ? Math.round(c.eligible * r.range(0.15, 0.9)) : c.eligible;

  // « en base » de chaque profil visé : les profils de la base qui correspondent vraiment.
  for (const t of c.targets) {
    t.inBase = (byFamily.get(family.id) ?? []).filter((p) => p.role.title === t.title && p.area === area.label && p.years >= expMin && p.years <= expMax).length;
    t.total = Math.max(t.inBase + 5, Math.round((t.inBase + r.int(3, 12)) * r.range(5, 11)));
  }
  campaigns.push(c);
  if (status === "scoping") return;

  // Scénario : une campagne pourvue mène un·e candidat·e jusqu'à la signature ; une campagne
  // arrêtée s'interrompt ; une campagne en cours vit jusqu'à aujourd'hui.
  const launchDay = dayOf(launchedMs!);
  let plannedOutcome: "pourvue" | "arretee" | null = null;
  let stopMs: number | null = null;
  if (status === "closed") {
    plannedOutcome = fixed || r.chance(0.6) ? "pourvue" : "arretee";
    if (plannedOutcome === "arretee") {
      stopMs = Math.min(NOW_MS - DAY, after(launchedMs!, 8, Math.max(9, Math.min(80, ageDays - 1)), r));
      c.stopReason = r.pick(STOP_REASONS);
    }
  } else if (status === "active" && ageDays > 25 && r.chance(0.12)) {
    plannedOutcome = "pourvue"; // une offre en signature ou tout juste signée
  }

  const nAPlayers = Math.max(8, Math.min(70, Math.round(c.eligible * r.range(0.012, 0.035))));
  const found = status === "searching" ? Math.round(nAPlayers * (c.read / Math.max(1, c.eligible))) : nAPlayers;
  const chosen = poolFor(c, found, r);
  const horizon = stopMs ?? NOW_MS;
  const sender = c.owner.id;
  const theCands: CandidateRow[] = [];
  const m0 = messages.length;
  const i0 = interviews.length;
  const o0 = offers.length;

  for (const p of chosen) {
    const cand: CandidateRow = {
      id: `cc-${pad(candidates.length + 1, 6)}`,
      campaign: c,
      profile: p,
      match: matchScore(r),
      why: whyFor(c, p, r),
      status: "to_approach",
      stage: "a_approcher",
      intent: null,
      // The search reads the A Players one by one over the first day (or up to now, for a campaign launched today).
      addedMs: launchedMs! + Math.round(r() * Math.max(MIN, Math.min(30 * 60 * MIN, horizon - launchedMs!))),
      approachedMs: null,
      repliedMs: null,
      removedMs: null,
      lastMs: 0,
    };
    cand.lastMs = cand.addedMs;
    candidates.push(cand);
    theCands.push(cand);
    if (status === "searching") {
      cand.status = r.chance(0.3) ? "draft_ready" : "to_approach";
      cand.stage = cand.status === "draft_ready" ? "brouillon" : "a_approcher";
      continue;
    }
    // Retiré·e par le recruteur dans les jours qui suivent, avant aujourd'hui (ou l'arrêt de la campagne).
    if (r.chance(0.03) && horizon - cand.addedMs > 2 * MIN) {
      const removedAt = after(cand.addedMs, 0, 4, r);
      cand.removedMs = officeHours(removedAt < horizon - MIN ? removedAt : within(cand.addedMs, horizon - MIN), cand.addedMs, horizon - MIN);
      cand.stage = "retire";
      cand.lastMs = cand.removedMs;
      continue;
    }
    const pApproach = status === "closed" ? 0.8 : Math.min(0.85, (0.85 * ageDays) / 12);
    const approachAt = after(launchedMs!, 1, Math.max(1, Math.min(10, ageDays - 1)), r);
    if (!r.chance(pApproach) || approachAt > horizon) {
      cand.status = status === "active" && r.chance(0.45) ? "draft_ready" : "to_approach";
      cand.stage = cand.status === "draft_ready" ? "brouillon" : "a_approcher";
      continue;
    }
    cand.approachedMs = approachAt;
    cand.status = "sent";
    cand.stage = "approche";
    cand.lastMs = approachAt;
    messages.push({ candidate: cand, direction: "out", kind: "approche", sentMs: approachAt, edited: r.chance(0.59) ? 1 : 0, authorId: sender, body: approachText(cand, r) });

    const replies = r.chance(0.34);
    const replyAt = after(approachAt, 0, r.chance(0.7) ? 3 : 8, r);
    if (!replies || replyAt > horizon) {
      const relanceAt = after(approachAt, 5, 7, r);
      if (r.chance(0.3) && relanceAt <= horizon) {
        messages.push({ candidate: cand, direction: "out", kind: "relance", sentMs: relanceAt, edited: 0, authorId: sender, body: fill(r.pick(FOLLOW_UPS), { first: p.first, sender: c.owner.first }) });
        cand.stage = "relance";
        cand.lastMs = relanceAt;
      }
      continue;
    }
    cand.repliedMs = replyAt;
    cand.status = "replied";
    cand.intent = r.weighted([["interested", 55], ["later", 18], ["not_interested", 27]] as Weighted<CandidateRow["intent"]>[]);
    cand.lastMs = replyAt;
    messages.push({ candidate: cand, direction: "in", kind: "reponse", sentMs: replyAt, edited: null, authorId: null, body: r.pick(REPLIES[cand.intent!]) });
    if (cand.intent !== "interested") {
      cand.stage = "mis_de_cote";
      continue;
    }
    cand.stage = "repondu";
    const interviewer1 = r.chance(0.5) ? c.owner : c.bm;
    const slotsAt = after(replyAt, 0, 1, r);
    if (slotsAt <= horizon) {
      messages.push({ candidate: cand, direction: "out", kind: "creneaux", sentMs: slotsAt, edited: r.chance(0.3) ? 1 : 0, authorId: sender, body: fill(r.pick(SLOT_MESSAGES), { first: p.first, interviewer: `${interviewer1.first} ${interviewer1.last}`, sender: c.owner.first }) });
      cand.stage = "creneaux";
      cand.lastMs = slotsAt;
    }
    // Entretiens 1 à 3 : un « go » ouvre le suivant.
    let prev = slotsAt;
    for (let i = 1; i <= 3; i++) {
      if (!r.chance(i === 1 ? 0.78 : i === 2 ? 0.7 : 0.5)) break;
      const when = workAt(addWorkdays(dayOf(prev), r.int(i === 1 ? 2 : 3, i === 1 ? 6 : 8)), r, 9, 17);
      const future = when > horizon;
      if (future && !(status === "active" && when <= NOW_MS + 14 * DAY)) break;
      const done = !future;
      const cancelled = done && r.chance(0.04);
      const decision = done && !cancelled ? r.weighted([["go", 62], ["no_go", 28], ["a_revoir", 10]] as Weighted<InterviewRow["decision"]>[]) : null;
      interviews.push({
        id: `en-${pad(interviews.length + 1, 6)}`,
        candidate: cand,
        n: i,
        interviewerId: i === 1 ? interviewer1.id : i === 2 ? c.bm.id : r.pick([c.bm.id, c.owner.id]),
        scheduledMs: when,
        durationMin: r.pick([45, 60, 60, 90]),
        mode: r.weighted([["visio", 6], ["sur site", 3], ["téléphone", 1]] as Weighted<string>[]),
        status: cancelled ? "annule" : done ? "mene" : "prevu",
        decision,
        transcript: done && !cancelled ? (r.chance(0.95) ? 1 : 0) : null,
      });
      cand.stage = "entretien";
      cand.lastMs = Math.max(cand.lastMs, Math.min(when, NOW_MS));
      prev = when;
      if (!done || cancelled) break;
      if (decision === "no_go") {
        cand.stage = "ecarte";
        break;
      }
      if (decision !== "go") break;
      // Offre (hors campagnes à pourvoir par la personne retenue plus bas) : refusée ou en cours.
      if (i >= 2 && r.chance(plannedOutcome === "pourvue" ? 0.15 : 0.3)) {
        const created = after(when, 1, 3, r);
        if (created > horizon) break;
        const sent = after(created, 1, 2, r);
        const decided = after(sent, 2, 9, r);
        // Refusée si la réponse est déjà venue ; sinon encore en cours (jamais acceptée quand une
        // autre personne sera retenue).
        const st: OfferRow["status"] =
          sent > NOW_MS ? "validation" : decided <= horizon ? "refusee" : plannedOutcome === "pourvue" ? "envoyee" : r.chance(0.5) ? "envoyee" : "signature";
        offers.push({
          id: `of-${pad(offers.length + 1, 5)}`,
          candidate: cand,
          kind: c.kind,
          amount: offerAmount(c, p, r),
          status: st,
          validatorId: c.bm.id,
          createdMs: created,
          sentMs: sent <= NOW_MS ? sent : null,
          decidedMs: st === "refusee" ? decided : null,
        });
        cand.stage = "offre";
        cand.lastMs = Math.min(NOW_MS, st === "refusee" ? decided : sent);
        break;
      }
    }
  }

  // La personne retenue : un parcours complet jusqu'à la signature, arrêté à aujourd'hui. Rien
  // n'est daté après la génération, sauf l'entretien suivant s'il est déjà prévu.
  if (plannedOutcome === "pourvue" && theCands.length) {
    const eligibleHire = theCands.filter((x) => !x.removedMs);
    // Une mission écrite à la main retient le métier visé en premier, dans sa fourchette d'expérience.
    const credible = fixed ? eligibleHire.filter((x) => x.profile.role.title === targets[0].title && x.profile.years >= expMin && x.profile.years <= expMax) : [];
    const hire = credible.find((x) => x.intent === "interested") ?? credible[0] ?? eligibleHire.find((x) => x.intent === "interested") ?? eligibleHire[0] ?? theCands[0];
    // Repartir de zéro pour cette personne.
    for (let i = messages.length - 1; i >= m0; i--) if (messages[i].candidate === hire) messages.splice(i, 1);
    for (let i = interviews.length - 1; i >= i0; i--) if (interviews[i].candidate === hire) interviews.splice(i, 1);
    for (let i = offers.length - 1; i >= o0; i--) if (offers[i].candidate === hire) offers.splice(i, 1);
    hire.removedMs = null;
    hire.approachedMs = hire.repliedMs = null;
    hire.intent = null;
    // Pas encore approché·e : le message attend, prêt.
    hire.status = "draft_ready";
    hire.stage = "brouillon";
    const p = hire.profile;
    let signed: number | null = null;
    const approachAt = after(launchedMs!, 1, 5, r);
    if (approachAt <= NOW_MS) {
      messages.push({ candidate: hire, direction: "out", kind: "approche", sentMs: approachAt, edited: r.chance(0.59) ? 1 : 0, authorId: sender, body: approachText(hire, r) });
      hire.approachedMs = approachAt;
      hire.status = "sent";
      hire.stage = "approche";
      const replyAt = after(approachAt, 0, 3, r);
      if (replyAt <= NOW_MS) {
        messages.push({ candidate: hire, direction: "in", kind: "reponse", sentMs: replyAt, edited: null, authorId: null, body: r.pick(REPLIES.interested) });
        hire.repliedMs = replyAt;
        hire.intent = "interested";
        hire.status = "replied";
        hire.stage = "repondu";
        const slotsAt = after(replyAt, 0, 1, r);
        if (slotsAt <= NOW_MS) {
          messages.push({ candidate: hire, direction: "out", kind: "creneaux", sentMs: slotsAt, edited: 0, authorId: sender, body: fill(r.pick(SLOT_MESSAGES), { first: p.first, interviewer: `${c.bm.first} ${c.bm.last}`, sender: c.owner.first }) });
          hire.stage = "creneaux";
          let prev = slotsAt;
          let allDone = true;
          const rounds = r.chance(0.5) ? 3 : 2;
          for (let i = 1; i <= rounds; i++) {
            const when = workAt(addWorkdays(dayOf(prev), r.int(i === 1 ? 2 : 3, i === 1 ? 5 : 7)), r, 9, 17);
            const done = when <= NOW_MS;
            interviews.push({
              id: `en-${pad(interviews.length + 1, 6)}`,
              candidate: hire,
              n: i,
              interviewerId: i === 1 ? c.owner.id : c.bm.id,
              scheduledMs: when,
              durationMin: r.pick([45, 60, 60, 90]),
              mode: r.weighted([["visio", 6], ["sur site", 3], ["téléphone", 1]] as Weighted<string>[]),
              status: done ? "mene" : "prevu",
              decision: done ? "go" : null,
              transcript: done ? (r.chance(0.95) ? 1 : 0) : null,
            });
            hire.stage = "entretien";
            prev = when;
            // L'entretien suivant ne se fixe qu'une fois celui-ci mené.
            if (!done) {
              allDone = false;
              break;
            }
          }
          const created = after(prev, 1, 3, r);
          // L'offre s'écrit après le dernier entretien : pas encore, si c'est pour plus tard.
          if (allDone && created <= NOW_MS) {
            const sent = after(created, 1, 2, r);
            const signedAt = after(sent, 2, 8, r);
            const st: OfferRow["status"] = sent > NOW_MS ? "validation" : signedAt > NOW_MS ? "signature" : "signee";
            offers.push({ id: `of-${pad(offers.length + 1, 5)}`, candidate: hire, kind: c.kind, amount: offerAmount(c, p, r), status: st, validatorId: c.bm.id, createdMs: created, sentMs: sent <= NOW_MS ? sent : null, decidedMs: st === "signee" ? signedAt : null });
            hire.stage = st === "signee" ? "embauche" : "offre";
            if (st === "signee") signed = signedAt;
          }
        }
      }
    }
    if (signed !== null) {
      // Clôturée après la signature, même signée dans l'heure.
      const closed = Math.max(signed, Math.min(NOW_MS - HOUR, after(signed, 0, 3, r)));
      if (status === "closed" || closed < NOW_MS - 2 * DAY) {
        c.status = "closed";
        c.outcome = "pourvue";
        c.closedMs = closed;
      }
    } else if (status === "closed") {
      // La signature n'a pas encore eu lieu : la campagne est encore en cours.
      c.status = "active";
    }
  } else if (plannedOutcome === "arretee") {
    c.outcome = "arretee";
    c.closedMs = stopMs;
  }

  void launchDay;
}

for (let k = 1; k <= N_CAMPAIGNS - CAISSE_HISTORY.length; k++) makeCampaign(k, cpRnd);
// L'historique de Caisse Rhodanienne en dernier, avec son propre tirage : il ne décale pas les autres.
const caisseRnd = rnd("caisse-rhodanienne");
CAISSE_HISTORY.forEach((h, i) => makeCampaign(N_CAMPAIGNS - CAISSE_HISTORY.length + i + 1, caisseRnd, h));

function offerAmount(c: Campaign, p: Profile, r: Rnd): number {
  if (c.kind === "mission") {
    const lo = c.budgetMin ?? 600;
    const hi = c.budgetMax ?? 800;
    return Math.round(r.range(lo, hi * 1.03) / 10) * 10;
  }
  const [lo, hi] = c.family.salary;
  const k = Math.max(0, Math.min(1.2, (p.years - 2) / 14));
  return Math.round((lo + (hi - lo) * k) * r.range(0.95, 1.1));
}

// Les messages et entretiens postérieurs à la clôture d'une campagne n'existent pas.
{
  const closedAt = (x: CandidateRow) => x.campaign.closedMs;
  const keepMsg = messages.filter((m) => {
    const end = closedAt(m.candidate);
    return !end || m.sentMs <= end || m.candidate.stage === "embauche";
  });
  messages.length = 0;
  messages.push(...keepMsg.sort((a, b) => a.sentMs - b.sentMs));
  const keepItw = interviews.filter((i) => {
    const end = closedAt(i.candidate);
    return !end || i.scheduledMs <= end || i.candidate.stage === "embauche";
  });
  interviews.length = 0;
  interviews.push(...keepItw.sort((a, b) => a.scheduledMs - b.scheduledMs));
  interviews.forEach((x, i) => (x.id = `en-${pad(i + 1, 6)}`));
  // Une campagne clôturée ne garde que l'offre signée et les offres refusées avant la clôture.
  const keepOff = offers.filter((o) => {
    const end = closedAt(o.candidate);
    if (!end) return true;
    if (o.status === "signee") return true;
    return o.status === "refusee" && (o.decidedMs ?? 0) <= end;
  });
  offers.length = 0;
  offers.push(...keepOff.sort((a, b) => a.createdMs - b.createdMs));
  offers.forEach((x, i) => (x.id = `of-${pad(i + 1, 5)}`));
}

// Chaque candidat·e est remis·e en cohérence avec ce qui reste de ses échanges.
{
  const msgs = new Map<CandidateRow, MessageRow[]>();
  const itws = new Map<CandidateRow, InterviewRow[]>();
  const offs = new Map<CandidateRow, OfferRow[]>();
  const push = <T>(m: Map<CandidateRow, T[]>, k: CandidateRow, v: T) => {
    const list = m.get(k);
    if (list) list.push(v);
    else m.set(k, [v]);
  };
  for (const m of messages) push(msgs, m.candidate, m);
  for (const i of interviews) push(itws, i.candidate, i);
  for (const o of offers) push(offs, o.candidate, o);
  for (const x of candidates) {
    const live = x.campaign.status === "active" || x.campaign.status === "searching";
    if (x.removedMs) {
      x.stage = "retire";
      x.status = "to_approach";
      x.approachedMs = x.repliedMs = null;
      x.intent = null;
      x.lastMs = Math.max(x.addedMs, x.removedMs);
      continue;
    }
    const ms = msgs.get(x) ?? [];
    const approach = ms.find((m) => m.kind === "approche");
    const reply = ms.find((m) => m.kind === "reponse");
    const relance = ms.find((m) => m.kind === "relance");
    const slots = ms.find((m) => m.kind === "creneaux");
    const iv = itws.get(x) ?? [];
    const of = offs.get(x) ?? [];
    x.approachedMs = approach?.sentMs ?? null;
    x.repliedMs = reply?.sentMs ?? null;
    if (!reply) x.intent = null;
    x.status = reply ? "replied" : approach ? "sent" : live && x.status === "draft_ready" ? "draft_ready" : "to_approach";
    const lastIv = iv[iv.length - 1];
    const offer = of[of.length - 1];
    // A refused offer ends the journey: the person declined, they are set aside.
    if (offer) x.stage = offer.status === "signee" ? "embauche" : offer.status === "refusee" ? "mis_de_cote" : "offre";
    else if (lastIv) x.stage = lastIv.decision === "no_go" ? "ecarte" : "entretien";
    else if (slots) x.stage = "creneaux";
    else if (reply) x.stage = x.intent === "interested" ? "repondu" : "mis_de_cote";
    else if (relance) x.stage = "relance";
    else if (approach) x.stage = "approche";
    else x.stage = x.status === "draft_ready" ? "brouillon" : "a_approcher";
    const times = [x.addedMs, ...ms.map((m) => m.sentMs), ...iv.filter((i) => i.scheduledMs <= NOW_MS).map((i) => i.scheduledMs), ...of.map((o) => o.decidedMs ?? o.sentMs ?? o.createdMs)];
    x.lastMs = Math.min(NOW_MS, Math.max(...times));
  }
  const last = new Map<Campaign, number>();
  for (const x of candidates) last.set(x.campaign, Math.max(last.get(x.campaign) ?? 0, x.lastMs));
  for (const c of campaigns) c.lastActivityMs = Math.min(NOW_MS, Math.max(c.createdMs, c.launchedMs ?? 0, c.closedMs ?? 0, last.get(c) ?? 0));
}

// ---------- Réunions de cadrage ----------
const mtRnd = rnd("reunions");
for (const c of campaigns) {
  if (c.origin !== "meeting" || !c.theme || !c.client) continue;
  const r = mtRnd;
  const people = contacts.filter((x) => x.companyId === c.client!.id);
  const named = (names: string[]) => people.filter((x) => names.includes(`${x.first} ${x.last}`));
  const clientSpeakers = c.speakers ? named(c.speakers) : r.sample(people, Math.min(people.length, r.int(1, 2)));
  if (!clientSpeakers.length) continue;
  const t = c.theme;
  const ownerName = `${c.owner.first} ${c.owner.last}`;
  const bmName = `${c.bm.first} ${c.bm.last}`;
  const participants = (who: Contact[]) => [ownerName, ...who.map((x) => `${x.first} ${x.last} (${x.role})`), bmName].join(" · ");
  const vars: Record<string, string> = {
    objet: t.objet,
    objet_lc: lc(t.objet),
    equipe_lc: lc(t.equipe),
    manque_lc: lc(t.manque),
    nonneg_lc: lc(t.nonNegociable),
    start_lc: lc(c.start ?? "dès que possible"),
    duration: c.duration ?? "Six mois",
    rhythm: c.rhythm ?? "Deux jours sur site",
    rhythm_lc: lc(c.rhythm ?? "deux jours sur site"),
    budget_lc: `${c.budgetMin} à ${c.budgetMax} € par jour`,
    success: t.success,
    success_lc: lc(t.success.replace(/\.$/, "")),
  };
  const lines: (MeetingRow["lines"][number] & { key?: string })[] = [];
  let s = r.int(20, 50);
  for (const topic of MEETING_TOPICS) {
    s += r.int(40, 160);
    lines.push({ at: s, speaker: ownerName, text: r.pick(topic.ask) });
    const answers = r.sample(topic.answer, clientSpeakers.length > 1 && r.chance(0.5) ? 2 : 1);
    answers.forEach((answer, i) => {
      s += r.int(8, 40);
      const who = clientSpeakers[i % clientSpeakers.length];
      lines.push({ at: s, speaker: `${who.first} ${who.last}`, text: uc(fill(answer, vars)), key: topic.key });
    });
    if (r.chance(0.35)) {
      s += r.int(10, 30);
      lines.push({ at: s, speaker: ownerName, text: r.pick(["D’accord, je note.", "C’est clair, merci.", "Très bien, c’est noté.", "Entendu, je le reprends dans le besoin."]) });
    }
  }
  meetings.push({
    id: `re-${pad(meetings.length + 1, 4)}`,
    campaign: c,
    heldMs: c.createdMs,
    durationMin: Math.max(20, Math.round(s / 60) + r.int(2, 8)),
    recorded: r.chance(0.92) ? 1 : 0,
    participants: participants(clientSpeakers),
    lines,
  });

  // Un cadrage plus tard sur la même mission (Caisse Rhodanienne, mars 2026) : le dernier connu du client.
  const followUp = c.followUp;
  const followers = followUp ? named(followUp.speakers) : [];
  if (followUp && followers.length) {
    const client = `${followers[0].first} ${followers[0].last}`;
    const followLines: MeetingRow["lines"] = [];
    let at = r.int(15, 40);
    for (const l of FOLLOW_UP_LINES) {
      at += r.int(50, 150);
      followLines.push({ at, speaker: l.speaker === "owner" ? ownerName : client, text: l.text });
    }
    meetings.push({
      id: `re-${pad(meetings.length + 1, 4)}`,
      campaign: c,
      heldMs: followUp.heldMs,
      durationMin: Math.max(20, Math.round(at / 60) + r.int(4, 10)),
      recorded: 1,
      participants: participants(followers),
      lines: followLines,
    });
  }
}

// ---------- Mis de côté, relances, à reprendre ----------
const rlRnd = rnd("relations");
for (const cand of candidates) {
  const r = rlRnd;
  const c = cand.campaign;
  let kind: RelationRow["kind"] | null = null;
  let reason = "";
  let resume = 0;
  if (cand.intent === "later" && cand.repliedMs && r.chance(0.85)) {
    kind = "relance";
    reason = "A demandé à être recontacté·e plus tard";
    resume = after(cand.repliedMs, 45, 150, r);
  } else if (cand.intent === "not_interested" && cand.repliedMs && r.chance(0.15)) {
    kind = "relance";
    reason = "Pas à l’écoute pour le moment";
    resume = after(cand.repliedMs, 240, 365, r);
  } else if (c.status === "closed" && (cand.stage === "entretien" || cand.stage === "offre" || cand.stage === "creneaux") && r.chance(0.6)) {
    kind = "a_reprendre";
    reason = c.outcome === "pourvue" ? "Très bon profil, une autre personne a été retenue" : "Campagne arrêtée avant la fin du parcours";
    resume = after(c.closedMs ?? cand.lastMs, 20, 120, r);
  }
  if (!kind) continue;
  const noted = cand.repliedMs ?? cand.lastMs;
  const createdAt = noted + r.int(1, 48) * HOUR;
  relations.push({
    id: `rl-${pad(relations.length + 1, 5)}`,
    profile: cand.profile,
    candidate: cand,
    ownerId: c.owner.id,
    kind,
    reason,
    createdMs: createdAt < NOW_MS ? createdAt : within(noted, NOW_MS),
    resumeMs: resume,
    status: resume <= NOW_MS ? "faite" : "active",
  });
}

// ---------- Situation de chaque profil dans Speedway ----------
for (const cand of candidates) {
  const p = cand.profile;
  const c = cand.campaign;
  const live = (c.status === "active" || c.status === "searching") && !cand.removedMs;
  const aside = cand.intent === "later" || cand.intent === "not_interested" || cand.stage === "ecarte" || cand.stage === "retire" || cand.stage === "mis_de_cote";
  const rank = { never: 0, contacted: 1, aside: 2, campaign: 3 };
  const s: Profile["situation"] = live && !aside ? "campaign" : aside ? "aside" : cand.approachedMs ? "contacted" : "never";
  if (rank[s] > rank[p.situation]) p.situation = s;
  if (cand.approachedMs) p.lastContactMs = Math.max(p.lastContactMs ?? 0, cand.lastMs);
  p.readMs = Math.max(p.readMs, cand.addedMs);
  // A profile is in the base before any campaign picks it.
  p.addedMs = Math.min(p.addedMs, cand.addedMs);
}
for (const [n, s] of forcedSituation) profiles[n - 1].situation = s;

// ---------- Journal d'activité (complète jusqu'au volume demandé) ----------
interface EventRow {
  atMs: number;
  actorId: string | null;
  kind: string;
  campaignId: string | null;
  profileId: string | null;
  detail: string | null;
}
const events: EventRow[] = [];
const evRnd = rnd("journal");
const counted = () =>
  TEAM.length + companies.length + contacts.length + consultants.length + profiles.length + experiences.length + campaigns.length +
  campaigns.reduce((n, c) => n + c.targets.length, 0) + candidates.length + messages.length + interviews.length + offers.length +
  relations.length + meetings.length + meetings.reduce((n, m) => n + m.lines.length, 0);

// Ce que le journal sait déjà : messages de cadrage, affinages, lectures corrigées.
for (const c of campaigns) {
  const r = evRnd;
  // Une minute à quatre entre deux messages ; resserrés pour une campagne commencée il y a quelques minutes.
  const offsets = Array.from({ length: c.scopingMessages }, (_, i) => i * r.int(1, 4) * MIN);
  const room = NOW_MS - MIN - c.createdMs;
  const span = offsets[offsets.length - 1] ?? 0;
  for (const o of offsets) {
    const atMs = c.createdMs + (span > room ? Math.round((o * room) / span) : o);
    events.push({ atMs, actorId: c.owner.id, kind: "cadrage.message", campaignId: c.id, profileId: null, detail: null });
  }
  if (c.launchedMs && c.status !== "searching") {
    const end = c.closedMs ?? NOW_MS;
    for (let i = r.int(0, 3); i > 0; i--) {
      const t = after(c.launchedMs, 2, 30, r);
      if (t < end) events.push({ atMs: t, actorId: c.owner.id, kind: "portrait.affine", campaignId: c.id, profileId: null, detail: null });
    }
  }
}
for (const m of messages) {
  if (m.kind === "reponse" && evRnd.chance(0.04)) {
    const t = m.sentMs + evRnd.int(5, 300) * MIN;
    const atMs = t < NOW_MS ? t : within(m.sentMs, NOW_MS);
    events.push({ atMs, actorId: m.candidate.campaign.owner.id, kind: "lecture.corrigee", campaignId: m.candidate.campaign.id, profileId: m.candidate.profile.id, detail: null });
  }
}
const SEARCHES = [
  "head of data à Lyon qui connaît Snowflake", "data engineer Airflow à Paris", "contrôleur de gestion à Lyon, SAP", "product owner assurance à Nantes",
  "architecte cloud Azure", "consultant SAP FI/CO", "développeur React TypeScript Bordeaux", "RSSI secteur bancaire", "PO data Snowflake",
  "scrum master SAFe", "analyste SOC Lyon", "responsable consolidation IFRS Paris", "tech lead Java Kafka", "business analyst banque",
];
const rest = Math.max(0, TARGET - counted() - events.length);
const nLogins = Math.round(rest * 0.14);
const nSearches = Math.round(rest * 0.12);
const nReads = rest - nLogins - nSearches;
const active = TEAM.filter((t) => t.role !== "lecteur");
for (let i = 0; i < nLogins; i++) {
  const t = evRnd.pick(active);
  events.push({ atMs: past(workAt(workdayBack(evRnd.int(0, 500)), evRnd, 7, 10), evRnd), actorId: t.id, kind: "connexion", campaignId: null, profileId: null, detail: null });
}
for (let i = 0; i < nSearches; i++) {
  const t = evRnd.pick(OWNERS);
  events.push({ atMs: past(workAt(workdayBack(evRnd.int(0, 500)), evRnd), evRnd), actorId: t.id, kind: "recherche.base", campaignId: null, profileId: null, detail: evRnd.pick(SEARCHES) });
}
// Profils étudiés par l'assistant pendant les recherches des campagnes (hors A Players).
const launched = campaigns.filter((c) => c.launchedMs);
for (let i = 0; i < nReads; i++) {
  const c = evRnd.pick(launched);
  const fam = byFamily.get(c.family.id)!;
  const p = evRnd.pick(fam);
  const read = past(c.launchedMs! + evRnd.int(1, 36 * 60) * MIN, evRnd);
  // Jamais avant le lancement (une campagne lancée il y a quelques minutes).
  const t = read > c.launchedMs! ? read : c.launchedMs! + Math.round((NOW_MS - c.launchedMs!) / 2);
  events.push({ atMs: t, actorId: null, kind: "profil.lu", campaignId: c.id, profileId: p.id, detail: null });
  if (t > p.readMs) p.readMs = t;
}
events.sort((a, b) => a.atMs - b.atMs);

// ---------- Rien n'a eu lieu après la génération ----------
// Seul ce qui est prévu le peut : entretiens prévus, relances à faire, fins de mission, disponibilités.
const lateFacts = (() => {
  let n = 0;
  const check = (...ts: (number | null)[]) => {
    for (const t of ts) if (t !== null && t > NOW_MS) n++;
  };
  for (const m of messages) check(m.sentMs);
  // Un entretien prévu est à venir ; un entretien mené ou annulé est passé.
  for (const i of interviews) if ((i.status === "prevu") !== (i.scheduledMs > NOW_MS)) n++;
  for (const o of offers) check(o.createdMs, o.sentMs, o.decidedMs);
  for (const x of candidates) check(x.addedMs, x.approachedMs, x.repliedMs, x.removedMs, x.lastMs);
  for (const c of campaigns) check(c.createdMs, c.launchedMs, c.closedMs, c.lastActivityMs);
  for (const x of relations) check(x.createdMs);
  for (const m of meetings) check(m.heldMs);
  for (const e of events) check(e.atMs);
  for (const p of profiles) check(p.addedMs, p.readMs, p.lastContactMs);
  return n;
})();

// ---------- Écriture ----------
const SCHEMA = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- L'équipe Diametral qui utilise Speedway.
CREATE TABLE team (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  title TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('recruteur', 'business_manager', 'sponsor', 'lecteur')),
  site TEXT NOT NULL,
  email TEXT NOT NULL
);

-- Entreprises (toutes fictives) : employeurs des profils, et clients de Diametral.
CREATE TABLE companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sector TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL,
  size TEXT NOT NULL,
  is_client INTEGER NOT NULL DEFAULT 0,
  account_manager_id TEXT REFERENCES team(id),
  client_since_ms INTEGER
);

CREATE TABLE contacts (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL
);

-- Consultants de Diametral (« D'abord chez Diametral »).
CREATE TABLE consultants (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  family TEXT NOT NULL,
  role TEXT NOT NULL,
  years INTEGER NOT NULL,
  skills TEXT NOT NULL,          -- JSON
  city TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('mission', 'intercontrat')),
  client_id TEXT REFERENCES companies(id),
  mission_end_ms INTEGER,
  available_ms INTEGER NOT NULL,
  tjm INTEGER NOT NULL
);

-- Base de profils. Jamais d'école : seul l'intitulé du diplôme (Diplôme sensible).
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  name TEXT NOT NULL,
  family TEXT NOT NULL,
  role TEXT NOT NULL,
  headline TEXT NOT NULL,
  company TEXT NOT NULL,
  sector TEXT NOT NULL,
  city TEXT,
  area TEXT,
  region TEXT,
  years INTEGER NOT NULL,
  skills TEXT NOT NULL,          -- JSON, du plus au moins marquant
  languages TEXT NOT NULL,       -- JSON [[langue, niveau]]
  summary TEXT NOT NULL,
  about TEXT NOT NULL,
  degree TEXT,
  certifications TEXT NOT NULL,  -- JSON [{name, year}]
  freelance INTEGER NOT NULL,
  tjm INTEGER,
  open_to_work INTEGER NOT NULL,
  source TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  situation TEXT NOT NULL CHECK (situation IN ('never', 'contacted', 'aside', 'campaign')),
  added_ms INTEGER NOT NULL,
  read_ms INTEGER NOT NULL,
  last_contact_ms INTEGER
);

CREATE TABLE experiences (
  id INTEGER PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  position INTEGER NOT NULL,     -- 0 = poste actuel
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  city TEXT,
  start_ym TEXT NOT NULL,
  end_ym TEXT,                   -- NULL = aujourd'hui
  contract TEXT NOT NULL,
  description TEXT NOT NULL,
  tags TEXT NOT NULL             -- JSON
);

CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('mission', 'cdi')),
  family TEXT NOT NULL,
  client_id TEXT REFERENCES companies(id),
  owner_id TEXT NOT NULL REFERENCES team(id),
  bm_id TEXT NOT NULL REFERENCES team(id),
  status TEXT NOT NULL CHECK (status IN ('scoping', 'searching', 'active', 'closed')),
  outcome TEXT CHECK (outcome IN ('pourvue', 'arretee')),
  stop_reason TEXT,
  origin TEXT NOT NULL CHECK (origin IN ('written', 'voice', 'meeting', 'jobPosting', 'reuse')),
  city TEXT NOT NULL,
  area TEXT NOT NULL,
  exp_min INTEGER NOT NULL,
  exp_max INTEGER NOT NULL,
  skills TEXT NOT NULL,          -- JSON
  start_label TEXT,
  duration_label TEXT,
  rhythm_label TEXT,
  budget_min INTEGER,
  budget_max INTEGER,
  eligible INTEGER NOT NULL,
  read_count INTEGER NOT NULL,
  scoping_messages INTEGER NOT NULL,
  fields_understood INTEGER NOT NULL,
  fields_json TEXT NOT NULL,     -- les 11 champs du portrait après lancement
  need_json TEXT,                -- Speedway : le besoin d'une mission (data/need.ts)
  created_ms INTEGER NOT NULL,
  launched_ms INTEGER,
  closed_ms INTEGER,
  last_activity_ms INTEGER NOT NULL
);

CREATE TABLE campaign_targets (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  rank INTEGER NOT NULL,
  title TEXT NOT NULL,
  pitch TEXT NOT NULL,
  risk TEXT NOT NULL,
  fit INTEGER NOT NULL CHECK (fit BETWEEN 1 AND 4),
  checked INTEGER NOT NULL,
  in_base INTEGER NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (campaign_id, rank)
);

-- Les A Players d'une campagne (95 % et plus) et où ils en sont.
CREATE TABLE campaign_candidates (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  match INTEGER NOT NULL CHECK (match BETWEEN 95 AND 100),
  why TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('to_approach', 'draft_ready', 'sent', 'replied')),
  stage TEXT NOT NULL,
  intent TEXT CHECK (intent IN ('interested', 'later', 'not_interested')),
  added_ms INTEGER NOT NULL,
  approached_ms INTEGER,
  replied_ms INTEGER,
  removed_ms INTEGER,
  last_activity_ms INTEGER NOT NULL,
  UNIQUE (campaign_id, profile_id)
);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES campaign_candidates(id),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  direction TEXT NOT NULL CHECK (direction IN ('out', 'in')),
  kind TEXT NOT NULL CHECK (kind IN ('approche', 'relance', 'reponse', 'creneaux')),
  sent_ms INTEGER NOT NULL,
  edited INTEGER,                -- 1 : brouillon de l'assistant retouché par le recruteur
  author_id TEXT REFERENCES team(id),
  body TEXT NOT NULL
);

CREATE TABLE interviews (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES campaign_candidates(id),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  n INTEGER NOT NULL CHECK (n BETWEEN 1 AND 3),
  interviewer_id TEXT NOT NULL REFERENCES team(id),
  scheduled_ms INTEGER NOT NULL,
  duration_min INTEGER NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('prevu', 'mene', 'annule')),
  decision TEXT CHECK (decision IN ('go', 'no_go', 'a_revoir')),
  transcript INTEGER
);

CREATE TABLE offers (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES campaign_candidates(id),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  kind TEXT NOT NULL CHECK (kind IN ('mission', 'cdi')),
  amount INTEGER NOT NULL,       -- TJM en € (mission) ou salaire en k€ brut annuel (CDI)
  status TEXT NOT NULL CHECK (status IN ('validation', 'envoyee', 'signature', 'signee', 'refusee')),
  validator_id TEXT NOT NULL REFERENCES team(id),
  created_ms INTEGER NOT NULL,
  sent_ms INTEGER,
  decided_ms INTEGER
);

-- 10 · Mis de côté, relances, à reprendre.
CREATE TABLE relations (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  candidate_id TEXT NOT NULL REFERENCES campaign_candidates(id),
  owner_id TEXT NOT NULL REFERENCES team(id),
  kind TEXT NOT NULL CHECK (kind IN ('relance', 'a_reprendre')),
  reason TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  resume_ms INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'faite'))
);

-- 01c / 01d / 01e · Réunions de cadrage et leur transcription.
CREATE TABLE meetings (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  held_ms INTEGER NOT NULL,
  duration_min INTEGER NOT NULL,
  recorded INTEGER NOT NULL,
  participants TEXT NOT NULL
);

CREATE TABLE meeting_lines (
  id INTEGER PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES meetings(id),
  at_s INTEGER NOT NULL,
  speaker TEXT NOT NULL,
  text TEXT NOT NULL
);

-- Journal : profils étudiés par l'assistant, connexions, recherches, cadrage, affinages.
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  at_ms INTEGER NOT NULL,
  actor_id TEXT REFERENCES team(id),
  kind TEXT NOT NULL,
  campaign_id TEXT REFERENCES campaigns(id),
  profile_id TEXT REFERENCES profiles(id),
  detail TEXT
);

-- Recherche plein texte de la base de profils (sans accents, préfixes).
CREATE VIRTUAL TABLE profile_fts USING fts5(
  name, role, company, city, skills, summary,
  content = 'profiles', content_rowid = 'rowid',
  tokenize = "unicode61 remove_diacritics 2",
  prefix = '2 3'
);
`;

const INDEXES = `
CREATE INDEX profiles_family_years ON profiles (family, years);
CREATE INDEX profiles_area ON profiles (area);
CREATE INDEX profiles_sector ON profiles (sector);
CREATE INDEX profiles_company ON profiles (company);
CREATE INDEX profiles_situation ON profiles (situation);
CREATE INDEX profiles_read ON profiles (read_ms);
CREATE INDEX profiles_added ON profiles (added_ms);
CREATE INDEX experiences_profile ON experiences (profile_id, position);
CREATE INDEX contacts_company ON contacts (company_id);
CREATE INDEX consultants_available ON consultants (family, available_ms);
CREATE INDEX campaigns_owner ON campaigns (owner_id, status);
CREATE INDEX campaigns_activity ON campaigns (last_activity_ms);
CREATE INDEX campaigns_client ON campaigns (client_id);
CREATE INDEX candidates_campaign ON campaign_candidates (campaign_id, stage);
CREATE INDEX candidates_profile ON campaign_candidates (profile_id);
CREATE INDEX candidates_approached ON campaign_candidates (approached_ms);
CREATE INDEX messages_campaign ON messages (campaign_id, sent_ms);
CREATE INDEX messages_sent ON messages (sent_ms, kind);
CREATE INDEX messages_candidate ON messages (candidate_id);
CREATE INDEX interviews_when ON interviews (scheduled_ms);
CREATE INDEX interviews_campaign ON interviews (campaign_id);
CREATE INDEX interviews_candidate ON interviews (candidate_id);
CREATE INDEX offers_campaign ON offers (campaign_id);
CREATE INDEX offers_created ON offers (created_ms);
CREATE INDEX relations_profile ON relations (profile_id);
CREATE INDEX relations_resume ON relations (status, resume_ms);
CREATE INDEX meetings_campaign ON meetings (campaign_id);
CREATE INDEX meeting_lines_meeting ON meeting_lines (meeting_id, at_s);
CREATE INDEX events_when ON events (at_ms);
CREATE INDEX events_kind ON events (kind, at_ms);
CREATE INDEX events_campaign ON events (campaign_id);
CREATE INDEX events_profile ON events (profile_id);
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const TMP = `${OUT}.tmp`;
fs.rmSync(TMP, { force: true });
const db = new DatabaseSync(TMP);
db.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -65536; PRAGMA page_size = 8192;");
db.exec(SCHEMA);

type Val = string | number | null;
function inserter(table: string, cols: string[]) {
  const st = db.prepare(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`);
  return (...vals: (Val | undefined | boolean)[]) => {
    st.run(...vals.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v)));
  };
}
const J = (v: unknown) => JSON.stringify(v);

db.exec("BEGIN");
{
  const ins = inserter("team", ["id", "first_name", "last_name", "title", "role", "site", "email"]);
  for (const t of TEAM) ins(t.id, t.first, t.last, t.title, t.role, t.site, `${slug(t.first)}.${slug(t.last)}@diametral.example`);
}
{
  const ins = inserter("companies", ["id", "name", "sector", "city", "area", "size", "is_client", "account_manager_id", "client_since_ms"]);
  for (const c of companies) ins(c.id, c.name, c.sector, c.city, c.area, c.size, c.isClient, c.accountManager ?? null, c.sinceMs ?? null);
}
{
  const ins = inserter("contacts", ["id", "company_id", "first_name", "last_name", "role", "email", "phone"]);
  for (const c of contacts) ins(c.id, c.companyId, c.first, c.last, c.role, c.email, c.phone);
}
{
  const ins = inserter("consultants", ["id", "first_name", "last_name", "family", "role", "years", "skills", "city", "status", "client_id", "mission_end_ms", "available_ms", "tjm"]);
  for (const c of consultants) ins(c.id, c.first, c.last, c.family.id, c.role, c.years, J(c.skills), c.city, c.status, c.clientId, c.missionEndMs, c.availableMs, c.tjm);
}
{
  const ins = inserter("profiles", [
    "id", "first_name", "last_name", "name", "family", "role", "headline", "company", "sector", "city", "area", "region", "years", "skills", "languages",
    "summary", "about", "degree", "certifications", "freelance", "tjm", "open_to_work", "source", "email", "phone", "situation", "added_ms", "read_ms", "last_contact_ms",
  ]);
  for (const p of profiles) {
    ins(p.id, p.first, p.last, p.name, p.family.id, p.role.title, p.headline, p.company, p.sector, p.city, p.area, p.region, p.years, J(p.skills), J(p.languages),
      p.summary, p.about, p.degree, J(p.certs), p.freelance, p.tjm, p.openToWork, p.source, p.email, p.phone, p.situation, p.addedMs, p.readMs, p.lastContactMs);
  }
}
{
  const ins = inserter("experiences", ["profile_id", "position", "title", "company", "city", "start_ym", "end_ym", "contract", "description", "tags"]);
  for (const e of experiences) ins(profiles[e.profile - 1].id, e.position, e.title, e.company, e.city, e.start, e.end, e.contract, e.text, J(e.tags));
}
{
  // La réunion qui a créé la campagne (pas un cadrage plus tard sur la même mission).
  const meetingOf = new Map<Campaign, MeetingRow>();
  for (const m of meetings) if (!meetingOf.has(m.campaign)) meetingOf.set(m.campaign, m);
  const ins = inserter("campaigns", [
    "id", "name", "title", "kind", "family", "client_id", "owner_id", "bm_id", "status", "outcome", "stop_reason", "origin", "city", "area", "exp_min", "exp_max", "skills",
    "start_label", "duration_label", "rhythm_label", "budget_min", "budget_max", "eligible", "read_count", "scoping_messages", "fields_understood", "fields_json", "need_json",
    "created_ms", "launched_ms", "closed_ms", "last_activity_ms",
  ]);
  const tgt = inserter("campaign_targets", ["campaign_id", "rank", "title", "pitch", "risk", "fit", "checked", "in_base", "total"]);
  for (const c of campaigns) {
    ins(c.id, c.name, c.title, c.kind, c.family.id, c.client?.id ?? null, c.owner.id, c.bm.id, c.status, c.outcome, c.stopReason, c.origin, c.city, c.area.label, c.expMin, c.expMax, J(c.skills),
      c.start, c.duration, c.rhythm, c.budgetMin, c.budgetMax, c.eligible, c.read, c.scopingMessages, c.fieldsUnderstood, fieldsJson(c), needJson(c, meetingOf.get(c)),
      c.createdMs, c.launchedMs, c.closedMs, c.lastActivityMs);
    for (const t of c.targets) tgt(c.id, t.rank, t.title, t.pitch, t.risk, t.fit, t.checked, t.inBase, t.total);
  }
}
{
  const ins = inserter("campaign_candidates", ["id", "campaign_id", "profile_id", "match", "why", "status", "stage", "intent", "added_ms", "approached_ms", "replied_ms", "removed_ms", "last_activity_ms"]);
  for (const x of candidates) ins(x.id, x.campaign.id, x.profile.id, x.match, x.why, x.status, x.stage, x.intent, x.addedMs, x.approachedMs, x.repliedMs, x.removedMs, x.lastMs);
}
{
  const ins = inserter("messages", ["candidate_id", "campaign_id", "direction", "kind", "sent_ms", "edited", "author_id", "body"]);
  for (const m of messages) ins(m.candidate.id, m.candidate.campaign.id, m.direction, m.kind, m.sentMs, m.edited, m.authorId, m.body);
}
{
  const ins = inserter("interviews", ["id", "candidate_id", "campaign_id", "n", "interviewer_id", "scheduled_ms", "duration_min", "mode", "status", "decision", "transcript"]);
  for (const i of interviews) ins(i.id, i.candidate.id, i.candidate.campaign.id, i.n, i.interviewerId, i.scheduledMs, i.durationMin, i.mode, i.status, i.decision, i.transcript);
}
{
  const ins = inserter("offers", ["id", "candidate_id", "campaign_id", "kind", "amount", "status", "validator_id", "created_ms", "sent_ms", "decided_ms"]);
  for (const o of offers) ins(o.id, o.candidate.id, o.candidate.campaign.id, o.kind, o.amount, o.status, o.validatorId, o.createdMs, o.sentMs, o.decidedMs);
}
{
  const ins = inserter("relations", ["id", "profile_id", "candidate_id", "owner_id", "kind", "reason", "created_ms", "resume_ms", "status"]);
  for (const x of relations) ins(x.id, x.profile.id, x.candidate.id, x.ownerId, x.kind, x.reason, x.createdMs, x.resumeMs, x.status);
}
{
  const ins = inserter("meetings", ["id", "campaign_id", "held_ms", "duration_min", "recorded", "participants"]);
  const line = inserter("meeting_lines", ["meeting_id", "at_s", "speaker", "text"]);
  for (const m of meetings) {
    ins(m.id, m.campaign.id, m.heldMs, m.durationMin, m.recorded, m.participants);
    for (const l of m.lines) line(m.id, l.at, l.speaker, l.text);
  }
}
{
  const ins = inserter("events", ["at_ms", "actor_id", "kind", "campaign_id", "profile_id", "detail"]);
  for (const e of events) ins(e.atMs, e.actorId, e.kind, e.campaignId, e.profileId, e.detail);
}
db.exec("COMMIT");

db.exec("INSERT INTO profile_fts (profile_fts) VALUES ('rebuild')");
db.exec(INDEXES);

const TABLES = ["team", "companies", "contacts", "consultants", "profiles", "experiences", "campaigns", "campaign_targets", "campaign_candidates", "messages", "interviews", "offers", "relations", "meetings", "meeting_lines", "events"];
const counts: Record<string, number> = {};
for (const t of TABLES) counts[t] = Number((db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n);
const total = Object.values(counts).reduce((a, b) => a + b, 0);
db.exec("PRAGMA foreign_keys = ON");
const broken = db.prepare("PRAGMA foreign_key_check").all().length;

const meta: Record<string, string> = {
  version: String(VERSION),
  seed: SEED,
  anchor_day: ANCHOR_DAY,
  anchor_ms: String(ANCHOR_MS),
  generated_at: NOW.toISOString(),
  target: String(TARGET),
  total: String(total),
  counts: J(counts),
};
{
  const ins = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(meta)) ins.run(k, v);
}
db.exec("ANALYZE");
db.exec("VACUUM");
db.close();

try {
  fs.rmSync(OUT, { force: true });
  fs.renameSync(TMP, OUT);
} catch (e) {
  fs.rmSync(TMP, { force: true });
  if (IF_STALE && fs.existsSync(OUT)) {
    // Another dev server is reading the base: keep it, its dates are shifted to today when served.
    console.warn(`Base Speedway gardée telle quelle : ${path.relative(ROOT, OUT)} est ouverte ailleurs (${(e as Error).message}).`);
    process.exit(0);
  }
  console.error(`Impossible de remplacer ${path.relative(ROOT, OUT)} (${(e as Error).message}). Arrêtez le serveur de dev, puis relancez npm run base.`);
  process.exit(1);
}

const ms = Math.round(performance.now() - started);
const size = (fs.statSync(OUT).size / 1024 / 1024).toFixed(1);
console.log(`Base Speedway générée en ${(ms / 1000).toFixed(1)} s : ${total.toLocaleString("fr-FR")} lignes, ${size} Mo (${path.relative(ROOT, OUT)}), ancrée au ${ANCHOR_DAY}.`);
for (const t of TABLES) console.log(`  ${t.padEnd(20)} ${counts[t].toLocaleString("fr-FR").padStart(9)}`);
if (broken) console.log(`  ⚠ ${broken} référence(s) cassée(s)`);
if (lateFacts) console.log(`  ⚠ ${lateFacts} fait(s) daté(s) après la génération`);
