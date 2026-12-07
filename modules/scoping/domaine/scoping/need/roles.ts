// The roles of the Speedway base (scripts/base/vocabulaire.ts, FAMILIES), with the years of
// experience their profiles usually have and their usual skills. A target profile is counted in the
// base by these titles (POST /api/base/compter matches a role or a headline containing one of them,
// as whole words). Kept here so that the browser does not load the whole vocabulary;
// server/scoping.ts checks the roles Groq proposes against the vocabulary itself.

import { norm } from "./text";

export type BaseRole = [title: string, min: number, max: number, skills: string[]];

export const BASE_ROLES: BaseRole[] = [
  ["Data Analyst", 0, 7, ["SQL", "Power BI", "Excel avancé", "Tableau"]],
  ["Data Engineer", 1, 9, ["Python", "SQL", "Spark", "Airflow", "Kafka"]],
  ["Analytics Engineer", 2, 9, ["dbt", "SQL", "Snowflake", "Looker"]],
  ["Data Scientist", 1, 10, ["Python", "Machine learning", "SQL"]],
  ["Machine Learning Engineer", 3, 12, ["Python", "Machine learning", "Docker", "MLflow"]],
  ["Consultant·e BI", 1, 12, ["Power BI", "SQL", "Qlik", "Talend"]],
  ["Lead Data Engineer", 6, 15, ["Python", "Spark", "Airflow", "Snowflake"]],
  ["Data Architect", 8, 20, ["Snowflake", "Databricks", "AWS", "Modélisation"]],
  ["Architecte cloud data", 8, 20, ["Snowflake", "AWS", "Terraform", "Databricks"]],
  ["PO Data", 4, 14, ["Méthodes agiles", "SQL", "Jira"]],
  ["Product Owner technique", 5, 14, ["Méthodes agiles", "AWS", "Jira", "Snowflake", "Terraform"]],
  ["Data Manager", 7, 18, ["Gouvernance des données", "SQL"]],
  ["Responsable BI", 8, 20, ["Power BI", "SQL", "Talend"]],
  ["Head of Data", 10, 20, ["Gouvernance des données", "Snowflake"]],
  ["Data Steward", 2, 12, ["Gouvernance des données", "Collibra", "SQL"]],
  ["Lead Data Scientist", 7, 16, ["Python", "Machine learning"]],
  ["Administrateur·rice systèmes", 0, 18, ["Linux", "VMware", "Active Directory"]],
  ["Ingénieur·e DevOps", 1, 12, ["Kubernetes", "Terraform", "GitLab CI", "Docker"]],
  ["Ingénieur·e cloud", 2, 12, ["AWS", "Azure", "Terraform"]],
  ["SRE", 3, 14, ["Kubernetes", "Prometheus", "Grafana", "Go"]],
  ["Platform Engineer", 4, 14, ["Kubernetes", "ArgoCD", "Helm"]],
  ["Architecte cloud", 8, 20, ["AWS", "Azure", "Terraform", "FinOps"]],
  ["Lead DevOps", 7, 16, ["Kubernetes", "Terraform"]],
  ["Ingénieur·e réseau", 1, 20, ["Cisco", "Fortinet", "Réseaux"]],
  ["Consultant·e FinOps", 4, 14, ["FinOps", "AWS", "Azure"]],
  ["Développeur·se full stack", 0, 12, ["TypeScript", "React", "Node.js", "PostgreSQL"]],
  ["Développeur·se back-end Java", 0, 15, ["Java", "Spring", "PostgreSQL", "Kafka"]],
  ["Développeur·se front-end", 0, 10, ["TypeScript", "React", "Angular", "CSS"]],
  ["Développeur·se mobile", 1, 12, ["Kotlin", "Swift", "Flutter"]],
  ["Développeur·se .NET", 0, 15, ["C#", ".NET", "SQL Server", "Azure"]],
  ["Développeur·se Python", 0, 12, ["Python", "Django", "FastAPI"]],
  ["Développeur·se PHP", 0, 12, ["PHP", "Symfony", "MySQL"]],
  ["Tech Lead", 6, 16, ["Java", "TypeScript", "Microservices"]],
  ["Lead Developer", 6, 15, ["TypeScript", "Node.js"]],
  ["Architecte logiciel", 10, 20, ["Microservices", "Java", "Kafka"]],
  ["Engineering Manager", 9, 20, ["Méthodes agiles"]],
  ["Business Analyst", 1, 12, ["Rédaction de spécifications", "SQL", "Recette"]],
  ["Product Owner", 2, 14, ["Scrum", "Jira", "Méthodes agiles"]],
  ["Product Manager", 4, 16, ["Discovery", "Méthodes agiles"]],
  ["Scrum Master", 3, 15, ["Scrum", "Kanban", "Jira"]],
  ["Coach agile", 8, 20, ["SAFe", "Scrum", "Conduite du changement"]],
  ["Chef·fe de projet", 3, 20, ["Gestion de projet", "MS Project"]],
  ["Chef·fe de projet MOA", 3, 20, ["Gestion de projet", "Recette", "Rédaction de spécifications"]],
  ["PMO", 2, 15, ["Gestion de projet", "Excel avancé", "Reporting"]],
  ["Directeur·rice de projet", 12, 20, ["Gestion de projet", "Conduite du changement"]],
  ["Head of Product", 10, 20, ["Discovery"]],
  ["UX Designer", 1, 12, ["Figma", "UX", "Tests utilisateurs"]],
  ["Comptable", 0, 20, ["Comptabilité générale", "Sage", "Excel avancé"]],
  ["Contrôleur·se de gestion", 1, 15, ["Contrôle de gestion", "Excel avancé", "Power BI"]],
  ["Contrôleur·se de gestion industriel", 3, 15, ["Comptabilité analytique", "SAP CO"]],
  ["Analyste financier", 1, 10, ["Modélisation financière", "Excel avancé"]],
  ["Responsable comptable", 8, 20, ["Clôture", "IFRS"]],
  ["Responsable consolidation", 8, 20, ["Consolidation IFRS", "IFRS", "Tagetik"]],
  ["Trésorier·ère", 5, 20, ["Trésorerie", "Kyriba"]],
  ["Credit manager", 3, 15, ["Recouvrement", "SAP FI"]],
  ["RAF", 10, 20, ["Clôture", "Fiscalité"]],
  ["DAF", 14, 20, ["Consolidation IFRS", "Budget et prévisions"]],
  ["Consultant·e finance", 2, 14, ["Anaplan", "Consolidation IFRS"]],
  ["Auditeur·rice", 0, 8, ["Audit", "IFRS"]],
  ["Consultant·e SAP FI/CO", 1, 20, ["SAP FI", "SAP CO", "SAP S/4HANA"]],
  ["Consultant·e SAP MM/SD", 1, 20, ["SAP MM", "SAP SD"]],
  ["Consultant·e SAP PP/QM", 2, 20, ["SAP PP", "SAP QM"]],
  ["Développeur·se ABAP", 0, 20, ["ABAP", "SAP Fiori"]],
  ["Consultant·e S/4HANA", 3, 20, ["SAP S/4HANA", "SAP HANA"]],
  ["Architecte SAP", 10, 20, ["SAP S/4HANA", "SAP BTP"]],
  ["Chef·fe de projet ERP", 8, 20, ["Gestion de projet", "SAP S/4HANA"]],
  ["Consultant·e Microsoft Dynamics", 1, 15, ["Dynamics 365"]],
  ["Analyste SOC", 0, 8, ["SIEM", "Splunk", "Gestion des incidents"]],
  ["Ingénieur·e sécurité", 2, 15, ["Firewall", "Fortinet", "IAM"]],
  ["Pentester", 1, 12, ["Tests d’intrusion", "Burp Suite", "Python"]],
  ["Consultant·e GRC", 2, 16, ["ISO 27001", "EBIOS RM", "Gestion des risques"]],
  ["Architecte sécurité", 8, 20, ["Zero Trust", "IAM", "Azure"]],
  ["RSSI", 12, 20, ["ISO 27001", "NIS2", "Gestion des risques"]],
  ["Ingénieur·e IAM", 2, 14, ["IAM", "Active Directory", "Okta"]],
  ["Responsable SOC", 7, 18, ["SIEM", "Gestion des incidents"]],
  ["Business Manager", 1, 15, ["Prospection", "Négociation", "ESN"]],
  ["Ingénieur·e d’affaires", 1, 15, ["Prospection", "Grands comptes", "Négociation"]],
  ["Account Manager", 2, 15, ["Grands comptes", "Salesforce"]],
  ["Chargé·e de recrutement", 0, 10, ["Recrutement", "Sourcing", "Entretiens"]],
  ["Talent Acquisition Manager", 4, 15, ["Recrutement", "Marque employeur"]],
  ["Responsable RH", 6, 20, ["Droit social", "SIRH", "Paie"]],
  ["HRBP", 5, 18, ["Droit social", "Gestion des talents"]],
  ["Directeur·rice commercial", 12, 20, ["Développement commercial", "Management d’équipe"]],
  ["Responsable d’agence", 10, 20, ["Développement commercial", "ESN"]],
  ["Head of Sales", 10, 20, ["SaaS B2B", "Développement commercial"]],
  ["Office manager", 1, 12, ["Services généraux", "Excel"]],
];

const BY_NORM = new Map(BASE_ROLES.map((r) => [norm(r[0]), r]));

/** Families of the base (scripts/base/vocabulaire.ts): the generic assistant looks for related roles in the same family. */
export type RoleFamily = "data" | "cloud" | "dev" | "produit" | "finance" | "erp" | "securite" | "business";

const FAMILY_ROLES: Record<RoleFamily, string[]> = {
  data: ["Data Analyst", "Data Engineer", "Analytics Engineer", "Data Scientist", "Machine Learning Engineer", "Consultant·e BI", "Lead Data Engineer", "Data Architect", "Architecte cloud data", "PO Data", "Product Owner technique", "Data Manager", "Responsable BI", "Head of Data", "Data Steward", "Lead Data Scientist"],
  cloud: ["Administrateur·rice systèmes", "Ingénieur·e DevOps", "Ingénieur·e cloud", "SRE", "Platform Engineer", "Architecte cloud", "Lead DevOps", "Ingénieur·e réseau", "Consultant·e FinOps"],
  dev: ["Développeur·se full stack", "Développeur·se back-end Java", "Développeur·se front-end", "Développeur·se mobile", "Développeur·se .NET", "Développeur·se Python", "Développeur·se PHP", "Tech Lead", "Lead Developer", "Architecte logiciel", "Engineering Manager"],
  produit: ["Business Analyst", "Product Owner", "Product Manager", "Scrum Master", "Coach agile", "Chef·fe de projet", "Chef·fe de projet MOA", "PMO", "Directeur·rice de projet", "Head of Product", "UX Designer"],
  finance: ["Comptable", "Contrôleur·se de gestion", "Contrôleur·se de gestion industriel", "Analyste financier", "Responsable comptable", "Responsable consolidation", "Trésorier·ère", "Credit manager", "RAF", "DAF", "Consultant·e finance", "Auditeur·rice"],
  erp: ["Consultant·e SAP FI/CO", "Consultant·e SAP MM/SD", "Consultant·e SAP PP/QM", "Développeur·se ABAP", "Consultant·e S/4HANA", "Architecte SAP", "Chef·fe de projet ERP", "Consultant·e Microsoft Dynamics"],
  securite: ["Analyste SOC", "Ingénieur·e sécurité", "Pentester", "Consultant·e GRC", "Architecte sécurité", "RSSI", "Ingénieur·e IAM", "Responsable SOC"],
  business: ["Business Manager", "Ingénieur·e d’affaires", "Account Manager", "Chargé·e de recrutement", "Talent Acquisition Manager", "Responsable RH", "HRBP", "Directeur·rice commercial", "Responsable d’agence", "Head of Sales", "Office manager"],
};

/** The roles of each family that lead a team or a function, the most senior last. */
export const LEAD_ROLES: Record<RoleFamily, string[]> = {
  data: ["Lead Data Engineer", "Data Manager", "Head of Data"],
  cloud: ["Lead DevOps", "Architecte cloud"],
  dev: ["Tech Lead", "Lead Developer", "Engineering Manager"],
  produit: ["Head of Product", "Directeur·rice de projet"],
  finance: ["Responsable comptable", "RAF", "DAF"],
  erp: ["Chef·fe de projet ERP", "Architecte SAP"],
  securite: ["Responsable SOC", "RSSI"],
  business: ["Directeur·rice commercial", "Responsable d’agence", "Talent Acquisition Manager", "Responsable RH"],
};

export const FAMILY_LABEL: Record<RoleFamily, string> = {
  data: "data",
  cloud: "cloud",
  dev: "développement",
  produit: "produit et projet",
  finance: "finance",
  erp: "ERP",
  securite: "cybersécurité",
  business: "commercial et RH",
};

const FAMILY_OF = new Map<string, RoleFamily>(
  (Object.entries(FAMILY_ROLES) as [RoleFamily, string[]][]).flatMap(([family, roles]) => roles.map((r) => [r, family] as [string, RoleFamily])),
);

/** Family of a base role. */
export function familyOf(role: string): RoleFamily | undefined {
  return FAMILY_OF.get(role);
}

/** The other roles of a family, as base roles. */
export function familyRoles(family: RoleFamily): BaseRole[] {
  return FAMILY_ROLES[family].map((title) => BY_NORM.get(norm(title))).filter((r): r is BaseRole => !!r);
}

export function roleInfo(title: string): BaseRole | undefined {
  return BY_NORM.get(norm(title));
}

/** « Chef·fe de projet » → « chef de projet »: the inclusive endings do not count when comparing. */
function plain(s: string): string {
  return norm(s)
    .replace(/·(?:e|fe|se|rice|ère|ere|le)\b/g, "")
    .replace(/\(e\)|\.e\b/g, "");
}

const STOP = new Set(["de", "du", "des", "la", "le", "les", "d", "l", "en", "et", "a", "un", "une", "pour", "avec"]);

function words(s: string): string[] {
  return plain(s)
    .split(/[^a-z0-9/+#.]+/)
    .filter((w) => w && !STOP.has(w));
}

/** The base title of a role, whatever its spelling (« architecte cloud data » → « Architecte cloud data »). */
export function baseRole(title: string): string | undefined {
  return BY_NORM.get(norm(title))?.[0] ?? BASE_ROLES.find((r) => plain(r[0]) === plain(title))?.[0];
}

/** Typical years of the profiles of these roles. */
export function yearsOf(roles: string[]): [number, number] {
  const known = roles.map((r) => BY_NORM.get(norm(r))).filter((r): r is BaseRole => !!r);
  if (!known.length) return [3, 15];
  return [Math.min(...known.map((r) => r[1])), Math.max(...known.map((r) => r[2]))];
}

/** Short titles of the trade that name one role of the base (« un PO », « un dev », « une commerciale »), on the plain words. */
const SHORT_TITLES: [RegExp, string][] = [
  [/^po$/, "Product Owner"],
  [/^pm$/, "Product Manager"],
  [/^(cdp|cp|chef projet)$/, "Chef·fe de projet"],
  [/^(dev|developpeur|developpeuse|developpeur web)$/, "Développeur·se full stack"],
  [/^devops$/, "Ingénieur·e DevOps"],
  [/^(cdg|controleur gestion|controleuse gestion)$/, "Contrôleur·se de gestion"],
  [/^(commercial|commerciale|sales|vendeur|vendeuse)$/, "Business Manager"],
  [/^(recruteur|recruteuse)$/, "Chargé·e de recrutement"],
  [/^(rh|drh|responsable ressources humaines)$/, "Responsable RH"],
  [/^(architecte|architecte technique)$/, "Architecte logiciel"],
];

/**
 * Roles of the base for a title said by the recruiter (« chef de projet digital » → « Chef·fe de projet »):
 * a role whose words are all in the title, or a title of two words or more whose words are all in the role.
 */
export function rolesFor(title: string): string[] {
  const said = words(title);
  if (!said.length) return [];
  const exact = baseRole(title);
  if (exact) return [exact];
  const short = SHORT_TITLES.find(([re]) => re.test(said.join(" ")))?.[1];
  if (short) return [short];
  const found = BASE_ROLES.filter(([role]) => {
    const w = words(role);
    return w.every((x) => said.includes(x)) || (said.length >= 2 && said.every((x) => w.includes(x)));
  }).map((r) => r[0]);
  // The most precise roles first (« Chef·fe de projet MOA » before « Chef·fe de projet »).
  return found.sort((a, b) => words(b).length - words(a).length).slice(0, 3);
}

/** Roles of the base named in a text as whole words (« il manque un data engineer » → « Data Engineer »), the longest first. */
export function mentionedRoles(text: string): string[] {
  const flat = (s: string) => plain(s).replace(/[^a-z0-9/+#.]+/g, " ").trim();
  const hay = ` ${flat(text)} `;
  return BASE_ROLES.map((r) => r[0])
    .filter((role) => {
      const needle = flat(role);
      return needle.length > 1 && hay.includes(` ${needle} `);
    })
    .sort((a, b) => words(b).length - words(a).length);
}

/** Roles of the base whose usual skills include the technologies said, the best covered first. */
export function rolesWithSkills(tech: string[]): BaseRole[] {
  if (!tech.length) return [];
  const wanted = tech.map(norm);
  return BASE_ROLES.map((r) => ({ r, n: r[3].filter((s) => wanted.includes(norm(s))).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.r);
}
