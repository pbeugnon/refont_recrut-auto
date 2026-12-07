import type { Candidate } from "./data/types";
import { seeded } from "../../../modules/scoring/domaine/candidates";

// Full LinkedIn-like profile shown in the approach screen (04). Fake data for the POC,
// generated from the candidate so that it stays stable between visits.

export interface Role {
  title: string;
  period: string;
  text?: string;
  tags: string[];
}

export interface Experience {
  company: string;
  contract: string;
  summary: string;
  roles: Role[];
}

export interface Profile {
  headline: string;
  region: string;
  connections: string;
  readOn: string;
  about: string;
  experiences: Experience[];
  skills: { asked: { name: string; reco: number }[]; tech: string[]; know: string[] };
  education: { title: string; school: string; period: string }[];
  languages: { name: string; level: string }[];
  certifications: { name: string; year: number }[];
  volunteering?: string;
  activity?: { when: string; title: string };
  recommendations: { quote: string; author: string }[];
  /** Short facts used by the correspondence table. */
  facts: { sectorYears: number; sector: string; english: string };
}

const LEA: Omit<Profile, "facts"> & { facts: Profile["facts"] } = {
  headline: "Head of Data chez Banque Saône · Je construis des équipes data qui livrent",
  region: "Lyon, Auvergne-Rhône-Alpes",
  connections: "500+ relations",
  readOn: "profil lu le 2 octobre 2026",
  about:
    "Je dirige l’équipe data de Banque Saône : douze personnes entre ingénierie, analytique et gouvernance. Mon fil rouge depuis dix ans : rendre la donnée fiable et utile pour les métiers, sans usine à gaz. J’aime monter des équipes, transmettre, et je reste proche du code.",
  experiences: [
    {
      company: "Banque Saône",
      contract: "CDI",
      summary: "CDI · 7 ans 9 mois · Lyon",
      roles: [
        {
          title: "Head of Data",
          period: "janv. 2021 – aujourd’hui · 5 ans 10 mois",
          text: "Création de la direction data, passage de 4 à 12 personnes. Migration de l’entrepôt vers Snowflake et industrialisation des modèles avec dbt. Responsable du budget et de la feuille de route data.",
          tags: ["Python", "SQL", "dbt", "Snowflake", "Airflow", "Management d’équipe"],
        },
        {
          title: "Lead Data Engineer",
          period: "janv. 2019 – déc. 2020 · 2 ans",
          text: "Mise en place des premiers pipelines de données réglementaires, encadrement de trois ingénieurs.",
          tags: ["Python", "SQL", "Airflow", "PostgreSQL"],
        },
      ],
    },
    {
      company: "Fintech Arpège",
      contract: "CDI",
      summary: "CDI · mars 2016 – déc. 2018 · 2 ans 10 mois · Paris",
      roles: [
        {
          title: "Data Engineer",
          period: "mars 2016 – déc. 2018 · 2 ans 10 mois",
          text: "Construction de la plateforme de scoring client, du recueil des données jusqu’aux tableaux de bord risques.",
          tags: ["Python", "SQL", "Spark", "AWS"],
        },
      ],
    },
    {
      company: "Assurances Lumière",
      contract: "CDD",
      summary: "CDD · sept. 2014 – févr. 2016 · 1 an 6 mois · Lyon",
      roles: [{ title: "Analyste BI", period: "sept. 2014 – févr. 2016 · 1 an 6 mois", tags: ["SQL", "Power BI"] }],
    },
  ],
  skills: {
    asked: [
      { name: "Python", reco: 42 },
      { name: "SQL", reco: 38 },
      { name: "dbt", reco: 17 },
    ],
    tech: ["Snowflake", "Airflow", "Spark", "AWS", "PostgreSQL", "Power BI", "Git"],
    know: ["Management d’équipe", "Gouvernance des données", "Données réglementaires", "Recrutement"],
  },
  education: [{ title: "Master Informatique, parcours données", school: "[Établissement]", period: "2009 – 2014" }],
  languages: [
    { name: "Français", level: "langue maternelle" },
    { name: "Anglais", level: "capacité professionnelle complète" },
    { name: "Espagnol", level: "notions" },
  ],
  certifications: [
    { name: "dbt Analytics Engineering", year: 2022 },
    { name: "Snowflake SnowPro Core", year: 2021 },
  ],
  volunteering: "Mentor, association de reconversion vers les métiers de la donnée · depuis 2020",
  activity: { when: "il y a 3 semaines", title: "Deux ans de dbt en banque : ce qui a vraiment changé pour l’équipe" },
  recommendations: [
    {
      quote: "Léa a structuré notre équipe data en deux ans, avec une vraie exigence sur la qualité et beaucoup d’humanité.",
      author: "Directeur des risques, Banque Saône",
    },
  ],
  facts: { sectorYears: 7, sector: "banque et fintech", english: "capacité professionnelle complète" },
};

const TECH = ["Snowflake", "Databricks", "Airflow", "Spark", "AWS", "GCP", "PostgreSQL", "Power BI", "Looker", "Git", "Kafka"];
const KNOW = ["Management d’équipe", "Gouvernance des données", "Données réglementaires", "Recrutement", "Feuille de route data", "Qualité des données"];
const ACTIVITY = [
  "Ce que trois ans de plateforme data m’ont appris sur la qualité",
  "Recruter des analytics engineers : nos erreurs et ce qui a marché",
  "Pourquoi nous avons remplacé nos tableaux de bord par des modèles dbt",
];
const ENGLISH = ["capacité professionnelle complète", "courant", "professionnel"];

const REGIONS: [RegExp, string][] = [
  [/lyon|villeurbanne|écully|caluire/i, "Auvergne-Rhône-Alpes"],
  [/paris|boulogne|levallois|défense/i, "Île-de-France"],
  [/nantes|herblain|rezé/i, "Pays de la Loire"],
  [/bordeaux|mérignac|pessac/i, "Nouvelle-Aquitaine"],
];

function regionOf(city: string): string {
  return REGIONS.find(([re]) => re.test(city))?.[1] ?? "France";
}

export function profileOf(c: Candidate): Profile {
  if (c.id === "rd-lea") return LEA;
  const rnd = seeded(`profile:${c.id}`);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const startYear = 2026 - c.years;
  const currentYears = Math.max(2, Math.min(c.years - 2, 3 + Math.floor(rnd() * 4)));
  const first = c.name.split(" ")[0];
  const tech = TECH.filter(() => rnd() < 0.45).slice(0, 6);
  const english = pick(ENGLISH);
  return {
    headline: `${c.role} chez ${c.company}`,
    region: c.location ? `${c.location}, ${regionOf(c.location)}` : "Localisation non renseignée",
    connections: `${300 + Math.floor(rnd() * 200)}+ relations`,
    readOn: "profil lu le 2 octobre 2026",
    about: `${c.role} chez ${c.company}, ${c.years} ans dans la donnée. J’aime construire des équipes solides et des plateformes que les métiers utilisent vraiment.`,
    experiences: [
      {
        company: c.company,
        contract: "CDI",
        summary: `CDI · ${currentYears} ans${c.location ? ` · ${c.location}` : ""}`,
        roles: [
          {
            title: c.role,
            period: `janv. ${2026 - currentYears} – aujourd’hui · ${currentYears} ans`,
            text: c.why + ".",
            tags: ["Python", "SQL", ...tech.slice(0, 3)],
          },
        ],
      },
      {
        company: pick(["Atelier Numérique", "Groupe Hexa", "Mutuelle du Rhône", "Transports Confluence"]),
        contract: "CDI",
        summary: `CDI · ${startYear} – ${2026 - currentYears} · ${c.years - currentYears} ans`,
        roles: [
          {
            title: pick(["Data Engineer", "Data Analyst", "Analytics Engineer", "Consultant data"]),
            period: `${startYear} – ${2026 - currentYears}`,
            text: "Mise en place des premiers pipelines et des tableaux de bord pour les équipes métier.",
            tags: ["SQL", ...tech.slice(3, 5)],
          },
        ],
      },
    ],
    skills: {
      asked: [
        { name: "Python", reco: 5 + Math.floor(rnd() * 30) },
        { name: "SQL", reco: 5 + Math.floor(rnd() * 30) },
      ],
      tech,
      know: KNOW.filter(() => rnd() < 0.5).slice(0, 4),
    },
    education: [{ title: pick(["Master Informatique", "Diplôme d’ingénieur, spécialité données", "Master Statistique et data science"]), school: "[Établissement]", period: `${startYear - 5} – ${startYear}` }],
    languages: [
      { name: "Français", level: "langue maternelle" },
      { name: "Anglais", level: english },
    ],
    certifications: rnd() < 0.5 ? [{ name: "Snowflake SnowPro Core", year: 2020 + Math.floor(rnd() * 5) }] : [],
    activity: rnd() < 0.6 ? { when: `il y a ${1 + Math.floor(rnd() * 5)} semaines`, title: pick(ACTIVITY) } : undefined,
    recommendations: [{ quote: `${first} sait faire grandir une équipe et garder le cap sur ce qui compte pour les métiers.`, author: `Manager, ${c.company}` }],
    facts: { sectorYears: Math.max(2, c.years - 3), sector: "banque", english },
  };
}
