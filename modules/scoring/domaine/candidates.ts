import type { Candidate } from "../../../packages/socle/domaine/data/types";

// Fake A Players for the POC (≥ 95 %). No school is generated for ranking (Diplôme sensible).

const FIRST = ["Léa", "Mathieu", "Sarah", "Thomas", "Julien", "Chloé", "Karim", "Camille", "Inès", "Hugo", "Manon", "Nicolas", "Amélie", "Yanis", "Claire", "Antoine", "Sofia", "Romain", "Élise", "Mehdi", "Pauline", "Lucas", "Nora", "Bastien", "Agathe", "Samir", "Lina", "Victor"];
const LAST = ["Fontaine", "Garnier", "Morel", "Lefèvre", "Perrin", "Dubreuil", "Aït-Saïd", "Roussel", "Benali", "Marchand", "Lambert", "Girard", "Faure", "Chevalier", "Robin", "Masson", "Henry", "Gauthier", "Muller", "Leroy", "Bonnet", "Dupuis", "Renard", "Caron", "Vidal", "Haddad", "Roux", "Martin"];
const COMPANIES = ["Banque Saône", "Crédit des Alpes", "Néobanque Ilot", "Fintech Arpège", "Assurances Lumière", "Mutuelle du Rhône", "Groupe Hexa", "Atelier Numérique", "Lyonnaise de Services", "Transports Confluence"];
const ROLES = ["Head of Data", "Lead Data Engineer", "Data Manager", "Responsable BI", "Analytics Manager", "Data Platform Lead", "Head of Analytics", "Lead Analytics Engineer"];
const NEAR: Record<string, string[]> = {
  lyon: ["Lyon", "Lyon", "Lyon", "Villeurbanne", "Écully", "Caluire"],
  paris: ["Paris", "Paris", "Boulogne-Billancourt", "Levallois", "La Défense"],
  nantes: ["Nantes", "Nantes", "Saint-Herblain", "Rezé"],
  bordeaux: ["Bordeaux", "Bordeaux", "Mérignac", "Pessac"],
};
const WHY = [
  "{skills} en production ; {lang}",
  "Pilote une équipe de {team}, {skills}",
  "Secteur {sector}, {skills}",
  "{skills}, a monté la plateforme data",
  "{skills} ; équipe de {team}",
];
const TEAM = ["quatre", "cinq", "six", "huit", "douze"];

export function seeded(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export interface CandidateContext {
  location?: string;
  skills?: string;
  sectors?: string;
  seniority?: string;
  roles?: string[];
  companies?: string[];
}

function yearsRange(seniority?: string): [number, number] {
  const nums = seniority?.match(/\d+/g)?.map(Number) ?? [];
  if (nums.length >= 2) return [nums[0], nums[1]];
  if (nums.length === 1) return [nums[0], nums[0] + 5];
  return [6, 12];
}

function skillsShort(skills?: string): string {
  if (!skills) return "Python et SQL";
  // Keep the first clause the recruiter typed, e.g. « Python et SQL ».
  return skills.split(/,| indispensables?| obligatoires?/i)[0].trim() || skills;
}

export function makeCandidate(seed: string, index: number, ctx: CandidateContext = {}): Candidate {
  const rnd = seeded(`${seed}:${index}`);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const city = ctx.location?.split(/\s+ou\s+|,/)[0]?.trim() ?? "Lyon";
  const near = NEAR[city.toLowerCase()] ?? [city];
  const [min, max] = yearsRange(ctx.seniority);
  const why = pick(WHY)
    .replace("{skills}", skillsShort(ctx.skills))
    .replace("{lang}", "anglais courant")
    .replace("{team}", pick(TEAM))
    .replace("{sector}", ctx.sectors ?? "bancaire");
  return {
    id: `${seed}-cand-${index}`,
    name: `${pick(FIRST)} ${pick(LAST)}`,
    role: pick(ctx.roles ?? ROLES),
    company: pick(ctx.companies ?? COMPANIES),
    location: rnd() < 0.06 ? undefined : pick(near),
    years: min + Math.floor(rnd() * (max - min + 1)),
    why: why.charAt(0).toUpperCase() + why.slice(1),
    match: 95 + Math.floor(rnd() * 5),
    status: "to_approach",
  };
}

/** `n` candidates with distinct names, none of them in `taken`. */
export function makeCandidates(seed: string, n: number, ctx: CandidateContext = {}, taken: string[] = []): Candidate[] {
  const names = new Set(taken);
  const out: Candidate[] = [];
  for (let i = 0; out.length < n && i < n * 20; i++) {
    const x = makeCandidate(seed, i, ctx);
    if (names.has(x.name)) continue;
    names.add(x.name);
    out.push(x);
  }
  return out.sort((a, b) => b.match - a.match);
}

export function initials(name: string): string {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
