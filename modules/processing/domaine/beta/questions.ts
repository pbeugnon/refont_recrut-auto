import { fieldText } from "../../../../packages/socle/domaine/data/campaign";
import { FIELD_BY_KEY, REQUIRED_FIELDS, type FieldKey } from "../../../../packages/socle/domaine/data/fields";
import type { Interview, Question } from "../../../../packages/socle/domaine/data/pipeline/types";
import { newId } from "../../../../packages/socle/domaine/ids";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { techsIn } from "./portrait";
import { deName } from "../../../../packages/socle/domaine/beta/format";

// The interview trame proposed by the assistant (08), from the portrait and the profile.
// Used when a candidate picks a slot (07) and when the interviewer asks for the next interview.

const MAX = 6;

function q(text: string, tag: string, short: string): Question {
  return { id: newId("q"), text, tag, short };
}

const MISSING: Partial<Record<FieldKey, [string, string]>> = {
  degree: ["Quel est votre parcours de formation, et qu’en utilisez-vous encore ?", "Parcours de formation"],
  contract: ["Quel type de contrat recherchez-vous, et à partir de quand seriez-vous disponible ?", "Type de contrat et disponibilité"],
  languages: ["Dans quelles langues travaillez-vous au quotidien ?", "Langues au quotidien"],
  location: ["Où souhaitez-vous être basé·e, et quelle place pour le télétravail ?", "Lieu de travail"],
  seniority: ["Depuis combien d’années exercez-vous ce métier ?", "Années d’expérience"],
  skills: ["Sur quelles compétences êtes-vous le plus solide aujourd’hui ?", "Compétences clés"],
};

/** « de dbt », « d’Excel », « de la consolidation IFRS ». */
function of(tech: string): string {
  if (tech === "IFRS") return "de la consolidation IFRS";
  return /^[aeiouyéèAEIOUYÉ]/.test(tech) ? `d’${tech}` : `de ${tech}`;
}

function firstInterview(c: Campaign, x: Candidate): Question[] {
  const opening = q(`Racontez-moi votre rôle de ${x.role} chez ${x.company} : par où avez-vous commencé ?`, "Séniorité", `Votre rôle chez ${x.company}`);
  const added = c.additions.slice(0, 2).map((a) => {
    const label = FIELD_BY_KEY[a.key].label;
    return techsIn(a.value).length
      ? q(`Avez-vous déjà travaillé sur ${a.value} ? Qu’en avez-vous retiré ?`, label, `${a.value} ?`)
      : q(`Le portrait mentionne désormais « ${a.value} » : qu’en est-il pour vous ?`, label, `« ${a.value} »`);
  });
  const missing = REQUIRED_FIELDS.filter((f) => !fieldText(c, f.key) && MISSING[f.key]).map((f) => {
    const [text, short] = MISSING[f.key]!;
    return q(text, f.label, short);
  });
  const skills = techsIn(c.fields.skills);
  const secondary = skills.length >= 2 ? skills[skills.length - 1] : undefined;
  const skill = secondary
    ? q(`Quelle est la place ${of(secondary)} dans votre façon de travailler aujourd’hui ?`, "Compétences", `La place ${of(secondary)} aujourd’hui`)
    : undefined;
  const motivation = q("Qu’est-ce qui vous ferait quitter votre poste actuel ?", "Motivation", "Qu’est-ce qui vous ferait partir ?");
  const list = [opening, ...added, ...(skill ? [skill] : []), ...missing, motivation];
  // Too many topics: the secondary skill goes first, then the extra additions.
  if (list.length > MAX && skill) list.splice(list.indexOf(skill), 1);
  while (list.length > MAX) list.splice(list.length - 2, 1);
  return list;
}

/**
 * What a previous report left open, to be asked again: what does not match first, then what
 * matches in part, then what is still to check (the verdicts of the assistant's report). Labels
 * keep their capitals after the first letter (« Spark », « SQL »).
 */
const RESERVES = ["Ne correspond pas", "Correspond en partie", "À vérifier"];
function reservesOf(previous: Interview[]): { label: string; n: number }[] {
  const all = previous.flatMap((i) =>
    (i.report?.status === "ready" ? i.report.items : [])
      .filter((it) => it.verdict && RESERVES.includes(it.verdict))
      .map((it) => ({ label: it.label, n: i.n, rank: RESERVES.indexOf(it.verdict!) })),
  );
  const seen = new Set<string>();
  return all
    .sort((x, y) => x.rank - y.rank || x.n - y.n)
    .filter((r) => !seen.has(r.label) && !!seen.add(r.label))
    .map(({ label, n }) => ({ label, n }));
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function secondInterview(previous: Interview[]): Question[] {
  const reserves = reservesOf(previous)
    .slice(0, 2)
    .map((r) => q(`Lors du premier entretien, nous avons parlé ${deName(lowerFirst(r.label))}. Pouvez-vous me donner un exemple concret ?`, r.label, `Réserve : ${lowerFirst(r.label)}`));
  return [
    ...reserves,
    q("Comment travailleriez-vous avec l’équipe en place ?", "Équipe", "Travail avec l’équipe"),
    q("Quelle serait votre première priorité dans le poste ?", "Projection", "Première priorité"),
    q("Comment décririez-vous votre façon de manager ?", "Management", "Façon de manager"),
    q("Quelles sont vos attentes en matière de rémunération ?", "Rémunération", "Attentes de rémunération"),
    q("Qu’attendez-vous de votre prochain manager ?", "Motivation", "Attentes vis-à-vis du manager"),
  ].slice(0, MAX);
}

function thirdInterview(previous: Interview[]): Question[] {
  const reserve = reservesOf(previous)
    .slice(0, 1)
    .map((r) => q(`Où en êtes-vous sur ${lowerFirst(r.label)}, depuis nos derniers échanges ?`, r.label, `Réserve : ${lowerFirst(r.label)}`));
  return [
    q("Qu’avez-vous retenu de vos échanges avec l’équipe ?", "Motivation", "Retour sur les échanges"),
    q("Quelle serait votre feuille de route pour les six premiers mois ?", "Projection", "Les six premiers mois"),
    ...reserve,
    q("Quel est votre préavis, et quelle date d’arrivée envisagez-vous ?", "Conditions", "Préavis et date d’arrivée"),
    q("Avez-vous d’autres processus en cours ?", "Calendrier", "Autres processus"),
    q("Quelles questions avez-vous encore sur le poste ?", "Questions", "Ses questions"),
  ].slice(0, MAX);
}

/** Questions for interview `n`, from the portrait, the profile and the previous reports. */
export function generateQuestions(c: Campaign, x: Candidate, n: 1 | 2 | 3, previous: Interview[]): Question[] {
  if (n === 1) return firstInterview(c, x);
  if (n === 2) return secondInterview(previous);
  return thirdInterview(previous);
}
