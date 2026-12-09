import { fieldText, firstName } from "../../../../packages/socle/domaine/data/campaign";
import { getSettings, type Tone } from "../../../../packages/socle/web/data/settings";
import type { Campaign, Candidate, Draft, Segment } from "../../../../packages/socle/domaine/data/types";
import { profileOf } from "../../../../packages/socle/domaine/profiles";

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

// Mon compte (16): tone and « vous / tu » of the drafts. The POC rewrites its own sentences;
// the real assistant receives these settings in its instructions.
const TUTOIEMENT: [RegExp, string][] = [
  [/Auriez-vous/g, "Aurais-tu"],
  [/Seriez-vous disponible/g, "Serais-tu disponible"],
  [/de vous contacter/g, "de te contacter"],
  [/\bVotre publication\b/g, "Ta publication"],
  [/\bvotre publication\b/g, "ta publication"],
  [/\bvotre façon\b/g, "ta façon"],
  [/\bVotre\b/g, "Ton"],
  [/\bvotre\b/g, "ton"],
  [/\bvous avez\b/g, "tu as"],
  [/\bvous êtes\b/g, "tu es"],
  [/\bà vous\b/g, "à toi"],
  [/\bvous\b/g, "toi"],
];

function tutoie(text: string): string {
  return TUTOIEMENT.reduce((t, [re, to]) => t.replace(re, to), text);
}

const INTRO: Record<Tone, (poste: string) => string> = {
  warm: (poste) => `Je recrute un·e ${poste}, et votre parcours m’a tout de suite fait penser à vous. `,
  direct: (poste) => `Je recrute un·e ${poste}. `,
  formal: (poste) => `Je me permets de vous contacter au sujet d’un poste de ${poste}. `,
};

const ASK: Record<Tone, string> = {
  warm: "Auriez-vous vingt minutes pour en parler, cette semaine ou la suivante ?",
  direct: "Vingt minutes cette semaine pour en parler ?",
  formal: "Seriez-vous disponible pour un échange d’une vingtaine de minutes, cette semaine ou la suivante ?",
};

const CLOSING: Record<Tone, string> = { warm: "Bien à vous,", direct: "À bientôt,", formal: "Bien cordialement," };

/** A value of the company profile still waiting for Diametral (« [Présentation…] »). */
const isPlaceholder = (s: string) => !s.trim() || s.trim().startsWith("[");

export function composeDraft(candidate: Candidate, campaign: Campaign): Segment[][] {
  const { account, company } = getSettings();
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

  const poste = `${title}${location ? ` basé·e à ${location}` : ""}`;
  // 20 · « Ce que l’assistant dit de vous »: used as written, never invented.
  const pitch = isPlaceholder(company.pitch) ? undefined : company.pitch.trim();
  const signature = account.signature.trim() || account.firstName.trim();

  const paragraphs: Segment[][] = [
    [me(`Bonjour ${first},`)],
    [ai(hook)],
    [
      me(INTRO[account.tone](poste)),
      ai(`Le poste consiste à structurer l’équipe autour de ${shortSkills(fieldText(campaign, "skills"))}${sectorPhrase(fieldText(campaign, "sectors"))}.`),
      ...(pitch ? [ai(` ${pitch}`)] : []),
    ],
    [me(ASK[account.tone])],
    [me(`${CLOSING[account.tone]}${signature ? `\n${signature}` : ""}`)],
  ];
  return account.address === "tu" ? paragraphs.map((p) => p.map((s) => ({ ...s, text: tutoie(s.text) }))) : paragraphs;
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
