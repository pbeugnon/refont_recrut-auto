import { makeCandidates, seeded, type CandidateContext } from "../../../scoring/domaine/candidates";
import { dayAt, seedCampaigns } from "../../../../packages/socle/domaine/data/seed";
import type { Candidate } from "../../../../packages/socle/domaine/data/types";

// Profiles known to Speedway outside the campaigns (15 · Base de profils). Campaign
// candidates are added by the page itself. Deterministic: same ids and names on every call,
// so `/profils/:id` can find a profile again. No school is generated (Diplôme sensible).

export interface PoolProfile {
  candidate: Candidate;
  /** Situation when the profile is in no campaign. */
  situation: "never" | "aside";
  readOn: number;
}

type Base = Pick<Candidate, "name" | "role" | "company" | "location" | "years" | "why">;

/** The people of the mockup who are in no campaign. */
const NAMED: { id: string; base: Base; situation: PoolProfile["situation"]; readDaysAgo: number }[] = [
  {
    id: "pool-victor",
    base: { name: "Victor Lemaire", role: "Head of Data", company: "Groupe Rhodanien", location: "Lyon", years: 14, why: "Snowflake et Airflow en production ; équipe de huit" },
    situation: "never",
    readDaysAgo: 7,
  },
  {
    id: "pool-nora",
    base: { name: "Nora Gautier", role: "Head of Data & IA", company: "Assurances Lumière", location: "Lyon", years: 12, why: "Machine learning et Python ; secteur assurance" },
    situation: "aside",
    readDaysAgo: 41,
  },
  {
    id: "pool-theo",
    base: { name: "Théo Bernard", role: "Data Engineering Manager", company: "Fintech Arpège", location: "Grenoble", years: 9, why: "Snowflake et dbt ; équipe de cinq" },
    situation: "never",
    readDaysAgo: 12,
  },
  {
    id: "pool-elsa",
    base: { name: "Elsa Marchand", role: "Analytics Engineer Lead", company: "Néobanque Ilot", location: "Villeurbanne", years: 8, why: "Snowflake et dbt en production" },
    situation: "never",
    readDaysAgo: 19,
  },
];

/** Generated groups: various roles, cities and skills. */
const GROUPS: { seed: string; n: number; ctx: CandidateContext }[] = [
  {
    seed: "pool-data-lyon",
    n: 5,
    ctx: {
      location: "Lyon",
      skills: "Snowflake et dbt",
      sectors: "bancaire",
      seniority: "6 à 14 ans",
      roles: ["Head of Data", "Data Engineering Manager", "Lead Data Engineer", "Data Architect", "Analytics Engineer"],
      companies: ["Groupe Rhodanien", "Banque Saône", "Crédit des Alpes", "Énergies du Rhône", "Biscuiterie des Monts"],
    },
  },
  {
    seed: "pool-data-paris",
    n: 5,
    ctx: {
      location: "Paris",
      skills: "Python et machine learning",
      sectors: "assurance",
      seniority: "4 à 12 ans",
      roles: ["Data Scientist senior", "Machine Learning Engineer", "Head of Analytics", "Lead Data Scientist"],
      companies: ["Assurances Lumière", "Mutuelle Atlantique", "Studio Pixel", "Cabinet Vauban Conseil", "Énergies du Rhône"],
    },
  },
  {
    seed: "pool-finance",
    n: 5,
    ctx: {
      location: "Paris",
      skills: "consolidation IFRS et SAP",
      sectors: "industrie",
      seniority: "8 à 20 ans",
      roles: ["DAF", "Responsable consolidation", "Contrôleur de gestion senior", "Trésorier groupe"],
      companies: ["Groupe Hexa", "Logistique Garonne", "Biscuiterie des Monts", "Cabinet Vauban Conseil"],
    },
  },
  {
    seed: "pool-product",
    n: 5,
    ctx: {
      location: "Nantes",
      skills: "méthodes agiles et Jira",
      sectors: "assurance",
      seniority: "3 à 10 ans",
      roles: ["Product Owner", "Product Manager", "Scrum Master", "Head of Product"],
      companies: ["Mutuelle Atlantique", "Studio Pixel", "Logistique Garonne", "Néobanque Ilot"],
    },
  },
  {
    seed: "pool-dev",
    n: 4,
    ctx: {
      location: "Bordeaux",
      skills: "TypeScript et React",
      sectors: "numérique",
      seniority: "2 à 9 ans",
      roles: ["Tech Lead", "Développeur·se full stack", "Architecte cloud", "Engineering Manager"],
      companies: ["Studio Pixel", "Atelier Numérique", "Logistique Garonne"],
    },
  },
  {
    seed: "pool-lille",
    n: 2,
    ctx: {
      location: "Lille",
      skills: "Power BI et SQL",
      sectors: "distribution",
      seniority: "2 à 6 ans",
      roles: ["Data Analyst", "Consultant·e BI"],
      companies: ["Banque des Flandres", "Cabinet Vauban Conseil"],
    },
  },
];

let cache: PoolProfile[] | undefined;

export function poolProfiles(): PoolProfile[] {
  if (cache) return cache;
  // Names stay distinct from every person of the demo campaigns.
  const taken = new Set([...seedCampaigns().flatMap((c) => c.candidates.map((x) => x.name)), ...NAMED.map((p) => p.base.name)]);
  const out: PoolProfile[] = NAMED.map((p) => ({
    candidate: { id: p.id, ...p.base, match: 97, status: "to_approach" },
    situation: p.situation,
    readOn: dayAt(-p.readDaysAgo, 9),
  }));
  for (const g of GROUPS) {
    for (const candidate of makeCandidates(g.seed, g.n, g.ctx, [...taken])) {
      taken.add(candidate.name);
      const rnd = seeded(`pool:${candidate.id}`);
      out.push({
        candidate,
        situation: rnd() < 0.22 ? "aside" : "never",
        readOn: dayAt(-(3 + Math.floor(rnd() * 150)), 9),
      });
    }
  }
  cache = out;
  return out;
}
