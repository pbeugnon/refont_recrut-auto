import { fieldText } from "../../../../packages/socle/domaine/data/campaign";
import { FIELD_BY_KEY, REQUIRED_FIELDS } from "../../../../packages/socle/domaine/data/fields";
import type { Interview } from "../../../../packages/socle/domaine/data/pipeline/types";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { formatDayMonthShort } from "../../../../packages/socle/domaine/dates";
import { profileOf } from "../../../../packages/socle/domaine/profiles";
import { capitalize } from "../../../../packages/socle/domaine/beta/format";

// What the portrait and the profile already tell about a candidate, for the interview
// preparation (08) and the assistant's questions, transcript and report.

const KNOWN_TECH = ["Python", "SQL", "dbt", "Databricks", "Snowflake", "Spark", "Airflow", "Power BI", "Looker", "Kafka", "AWS", "GCP", "SAP", "Excel", "IFRS", "US GAAP"];

/** Known tools named in a text, in order of appearance (« Databricks ou Snowflake » → both). */
export function techsIn(text: string | undefined): string[] {
  if (!text) return [];
  return KNOWN_TECH.map((t) => ({ t, i: text.toLowerCase().search(new RegExp(`\\b${t.toLowerCase()}\\b`)) }))
    .filter((x) => x.i !== -1)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.t);
}

/** Every tool visible on the candidate's profile. */
export function profileTech(x: Candidate): string[] {
  const p = profileOf(x);
  const words = [...p.skills.asked.map((s) => s.name), ...p.skills.tech, ...p.experiences.flatMap((e) => e.roles.flatMap((r) => r.tags)), ...techsIn(x.why)];
  return [...new Set(words)];
}

export interface CheckItem {
  label: string;
  sub: string;
}

/** « À vérifier pendant l’entretien »: required fields still empty, values added while refining, reserves. */
export function toVerify(c: Campaign, x: Candidate, previous: Interview[]): CheckItem[] {
  const items: CheckItem[] = [];
  const checked = new Set(previous.flatMap((i) => (i.report?.status === "ready" ? i.report.items : [])).filter((it) => it.verdict !== "Correspond en partie").map((it) => it.label));
  let first = true;
  for (const f of REQUIRED_FIELDS) {
    if (fieldText(c, f.key) || checked.has(f.label)) continue;
    items.push({ label: f.label, sub: first ? "Requis dans le portrait, encore « à préciser »" : "Requis, encore « à préciser »" });
    first = false;
  }
  const tech = profileTech(x).map((t) => t.toLowerCase());
  const profileText = `${x.why} ${x.role}`.toLowerCase();
  for (const a of c.additions) {
    const named = techsIn(a.value);
    const seen = named.length ? named.some((t) => tech.includes(t.toLowerCase())) : profileText.includes(a.value.toLowerCase());
    items.push({
      label: capitalize(a.value),
      sub: `Ajouté le ${formatDayMonthShort(a.at)} ; ${seen ? "visible sur son profil, à confirmer" : "rien de visible sur son profil"}`,
    });
  }
  for (const i of previous) {
    for (const it of i.report?.status === "ready" ? i.report.items : []) {
      if (it.verdict === "Correspond en partie") items.push({ label: it.label, sub: `Réserve de l’entretien ${i.n} : ${it.text}` });
    }
  }
  return items;
}

/** « Déjà vérifié sur le profil »: what the profile shows against the portrait. */
export function verifiedOnProfile(c: Campaign, x: Candidate): string[] {
  const p = profileOf(x);
  const out: string[] = [];
  out.push(`${x.years} ans d’expérience${x.location ? `, ${x.location}` : ""}`);
  const tech = profileTech(x).map((t) => t.toLowerCase());
  const asked = techsIn(c.fields.skills).filter((t) => tech.includes(t.toLowerCase()));
  out.push(asked.length ? asked.join(", ") : capitalize(x.why.split(/\s*;\s*/)[0]));
  if (c.fields.languages && /anglais/i.test(c.fields.languages)) {
    const level = p.facts.english;
    out.push(level === "capacité professionnelle complète" ? `Anglais, ${level}` : `Anglais ${level}`);
  }
  if (c.fields.sectors) out.push(`Secteur ${c.fields.sectors} (${x.company})`);
  if (c.fields.companyTypes) out.push(`${capitalize(c.fields.companyTypes)} (${x.company})`);
  return out;
}

export function isFieldMissing(c: Campaign, label: string): boolean {
  const def = Object.values(FIELD_BY_KEY).find((f) => f.label === label);
  return !!def && !fieldText(c, def.key);
}
