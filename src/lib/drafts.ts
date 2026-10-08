import { fieldText, firstName } from "../data/campaign";
import { CURRENT_USER } from "../data/user";
import type { Campaign, Candidate, Draft, Segment } from "../data/types";
import { profileOf } from "./profiles";

// Approach drafts, written per profile from the campaign and the profile (04).
// Personalised sentences are the assistant's (highlighted until retouched); the
// greeting, the pitch frame and the signature are the recruiter's template.
// The closing question is gender-neutral: no agreement is inferred from a name.

const me = (text: string): Segment => ({ text, ai: false });
const ai = (text: string): Segment => ({ text, ai: true });

const TECH = ["Python", "SQL", "dbt", "Spark", "Snowflake", "Databricks", "Airflow", "Power BI", "SAP", "Excel", "IFRS", "Java", "React"];

/** « Python, SQL et dbt » from « Python et SQL indispensables, dbt c’est un plus ». */
function shortSkills(skills?: string): string {
  if (!skills) return "la donnée";
  const found = TECH.filter((t) => new RegExp(`\\b${t}\\b`, "i").test(skills));
  if (found.length >= 2) return `${found.slice(0, -1).join(", ")} et ${found[found.length - 1]}`;
  return skills.split(/ indispensables?| obligatoires?|,/i)[0].trim();
}

function sectorPhrase(sectors?: string): string {
  if (!sectors) return "";
  return /banque/i.test(sectors) ? ", dans un environnement bancaire" : `, dans le secteur ${sectors}`;
}

export function composeDraft(candidate: Candidate, campaign: Campaign): Segment[][] {
  const profile = profileOf(candidate);
  const first = firstName(candidate.name);
  const title = campaign.title ? campaign.title.charAt(0).toLocaleUpperCase("fr") + campaign.title.slice(1) : "profil";
  const location = fieldText(campaign, "location");

  let hook: string;
  if (candidate.id === "rd-lea") {
    hook = "J’ai lu votre article sur deux ans de dbt en banque : la façon dont vous avez fait grandir l’équipe de 4 à 12 personnes m’a marqué.";
  } else if (profile.activity) {
    hook = `J’ai lu votre publication « ${profile.activity.title} » : elle dit beaucoup de votre façon de faire grandir une équipe.`;
  } else {
    hook = `Votre parcours chez ${candidate.company}, où vous êtes ${candidate.role}, a retenu mon attention.`;
  }

  return [
    [me(`Bonjour ${first},`)],
    [ai(hook)],
    [
      me(`Je recrute un·e ${title}${location ? ` basé·e à ${location}` : ""}, et votre parcours m’a tout de suite fait penser à vous. `),
      ai(`Le poste consiste à structurer l’équipe autour de ${shortSkills(fieldText(campaign, "skills"))}${sectorPhrase(fieldText(campaign, "sectors"))}.`),
    ],
    [me("Auriez-vous vingt minutes pour en parler, cette semaine ou la suivante ?")],
    [me(`Bien à vous,\n${CURRENT_USER.firstName}`)],
  ];
}

export function newDraft(candidate: Candidate, campaign: Campaign, status: Draft["status"] = "ready"): Draft {
  return { paragraphs: composeDraft(candidate, campaign), status, reviewed: false, edited: false };
}

export function draftText(paragraphs: Segment[][]): string {
  return paragraphs.map((p) => p.map((s) => s.text).join("")).join("\n\n");
}

/** First personalised sentence, for previews (04b). */
export function draftPreview(paragraphs: Segment[][]): string {
  const firstAi = paragraphs.flat().find((s) => s.ai)?.text;
  const text = firstAi ?? paragraphs[1]?.map((s) => s.text).join("") ?? "";
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
}

/** Truncates the draft to its first `chars` characters (streaming reveal). */
export function revealDraft(paragraphs: Segment[][], chars: number): Segment[][] {
  const out: Segment[][] = [];
  let left = chars;
  for (const p of paragraphs) {
    if (left <= 0) break;
    const para: Segment[] = [];
    for (const s of p) {
      if (left <= 0) break;
      para.push({ ...s, text: s.text.slice(0, left) });
      left -= s.text.length;
    }
    out.push(para);
    left -= 2;
  }
  return out;
}

export function draftLength(paragraphs: Segment[][]): number {
  return draftText(paragraphs).length;
}
