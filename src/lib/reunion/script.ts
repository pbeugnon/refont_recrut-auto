import { DEMO_MEETING_ID, type TopicId } from "../../data/meeting";

// Speedway 01d · the scoping meeting with the Caisse Rhodanienne, as Speedway hears it: 33
// sentences over 42 minutes, consistent with the mockups 12-01d (state at 24:18) and 13-01e (the
// timestamps of the fiche). Each sentence is shown once it is finished; the marked ones write a
// row of the live fiche, cover a topic of the guide or raise the point to clarify. At the end the
// contradiction is still open, « processus » was never addressed and « envie » stayed vague: the
// three points of 01e « À clarifier avec le client ».

/** Speaker of a sentence: a participant of the meeting (data/meeting.ts), « me » (the recruiter), or « ? » (a live meeting, nobody picked). */
export type SpeakerId = string;

/** A row of the fiche that fills during the meeting (01d « La fiche du besoin se remplit »). */
export interface LiveFactInput {
  key: string;
  label: string;
  /** **bold** marks what the assistant adds (« sous le marché pour un architecte »). */
  value: string;
  /** Second of the sentence to listen again; kept when a later sentence completes the row. */
  at?: number;
}

export interface ScriptLine {
  /** Second where the sentence starts (shown « 09:45 »). */
  at: number;
  who: SpeakerId;
  text: string;
  /** « → Ce qui manque »: the passage is useful to the fiche. */
  tag?: string;
  /** Rows of the live fiche written (or completed) by this sentence. */
  facts?: LiveFactInput[];
  /** The headline of the live fiche. */
  headline?: string;
  /** Topics of the guide covered once the sentence is said. */
  covers?: TopicId[];
  /** « Point à clarifier avant la fin »: the sentence contradicts an earlier one. */
  conflict?: boolean;
}

/** Timestamps the fiche of 01e points to (« Réécouter à 04:12 »). */
export const AT = {
  objet: 4 * 60 + 12,
  equipe: 6 * 60 + 30,
  manque: 9 * 60 + 45,
  conflict: 12 * 60 + 30,
  demarrage: 14 * 60 + 20,
  duree: 14 * 60 + 40,
  rythme: 15 * 60 + 5,
  nonNegociable: 18 * 60 + 2,
  budget: 21 * 60 + 30,
  question: 23 * 60 + 55,
  reussite: 27 * 60 + 10,
} as const;

/** The meeting counts as 42 minutes, however early it is ended (01e « 42 min »). */
export const DEMO_DURATION = 42 * 60;

const m = (min: number, s: number) => min * 60 + s;

export const SUCCESS_QUOTE = "Les trois premiers domaines migrés, et l’ancien entrepôt coupé pour la finance.";

const LINES: ScriptLine[] = [
  { at: m(0, 18), who: "me", text: "Bonjour à tous les deux, et merci pour ce temps. Marc m’a parlé d’un projet data : racontez-moi." },
  { at: m(1, 5), who: "hv", text: "Bonjour. C’est notre grand chantier de l’année, et nous avons besoin d’aide pour le mener." },
  { at: m(2, 40), who: "md", text: "Thomas, vous pouvez rappeler où vous en êtes aujourd’hui ?" },
  {
    at: AT.objet,
    who: "tr",
    text: "On migre notre entrepôt de données on-premise vers Snowflake, sur AWS. Les premiers flux sont en test.",
    tag: "Objet",
    headline: "Migrer l’entrepôt de données vers Snowflake",
    covers: ["mission"],
  },
  { at: m(5, 20), who: "me", text: "Qui travaille sur le projet aujourd’hui ?" },
  {
    at: AT.equipe,
    who: "tr",
    text: "Quatre data engineers en interne, et un chef de projet côté métier, qui vient de la finance.",
    tag: "Équipe en place",
    facts: [{ key: "equipe", label: "Équipe en place", value: "4 data engineers internes, un chef de projet métier" }],
  },
  { at: m(8, 5), who: "me", text: "Et qu’est-ce qui vous manque pour avancer ?" },
  {
    at: AT.manque,
    who: "tr",
    text: "Aujourd’hui, quand il faut choisir entre deux options d’architecture, on n’a personne pour trancher.",
    tag: "Ce qui manque",
    facts: [{ key: "manque", label: "Ce qui manque", value: "Quelqu’un pour trancher l’architecture" }],
    covers: ["equipe"],
  },
  { at: m(11, 10), who: "md", text: "Donc vous cherchez plutôt un architecte ?" },
  {
    at: AT.conflict,
    who: "hv",
    text: "Mais on n’a pas besoin d’un architecte, il nous faut surtout quelqu’un qui pilote.",
    tag: "à vérifier",
    headline: "Piloter la migration de l’entrepôt de données vers Snowflake",
    facts: [{ key: "manque", label: "Ce qui manque", value: "Le pilotage, et quelqu’un pour trancher l’architecture", at: AT.manque }],
    conflict: true,
  },
  { at: m(13, 35), who: "me", text: "Côté calendrier, quand faudrait-il démarrer ?" },
  {
    at: AT.demarrage,
    who: "hv",
    text: "Idéalement la personne démarre début janvier, pour neuf mois au moins.",
    tag: "Démarrage, durée",
    facts: [{ key: "demarrage", label: "Démarrage", value: "Début janvier · 9 mois au moins" }],
    covers: ["demarrage"],
  },
  {
    at: AT.duree,
    who: "tr",
    text: "Et c’est renouvelable : le programme court sur toute l’année prochaine.",
    tag: "Durée",
    facts: [{ key: "demarrage", label: "Démarrage", value: "Début janvier · 9 mois au moins, renouvelable", at: AT.demarrage }],
  },
  {
    at: AT.rythme,
    who: "hv",
    text: "On demande trois jours par semaine sur site, à Lyon. Le reste peut se faire à distance.",
    tag: "Rythme",
    facts: [{ key: "rythme", label: "Rythme", value: "3 jours par semaine sur site, à Lyon" }],
  },
  { at: m(16, 40), who: "me", text: "Qu’est-ce qui est indispensable dans le parcours de la personne ?" },
  {
    at: AT.nonNegociable,
    who: "tr",
    text: "Ce qui est non négociable, c’est d’avoir déjà fait une migration Snowflake en production.",
    tag: "Non négociable",
    facts: [{ key: "nonNegociable", label: "Non négociable", value: "Une migration Snowflake déjà menée en production" }],
    covers: ["nonNegociable"],
  },
  { at: m(19, 50), who: "md", text: "Et côté budget, vous avez une enveloppe en tête ?" },
  {
    at: AT.budget,
    who: "hv",
    text: "Côté budget, on part sur 750 à 850 euros par jour.",
    tag: "Budget",
    facts: [{ key: "budget", label: "Budget", value: "750 à 850 € par jour · **sous le marché pour un architecte**" }],
    covers: ["budget"],
  },
  { at: m(22, 45), who: "tr", text: "C’est l’enveloppe validée avec la direction financière pour cette année." },
  { at: AT.question, who: "me", text: "Et l’équipe sur place, elle est composée comment ?" },
  { at: m(24, 14), who: "hv", text: "Les quatre data engineers sont à Lyon, avec moi. Le chef de projet métier nous rejoint deux jours par semaine." },
  { at: m(25, 40), who: "me", text: "Dans six mois, qu’est-ce qui vous fera dire que c’était le bon choix ?" },
  {
    at: AT.reussite,
    who: "hv",
    text: SUCCESS_QUOTE,
    tag: "Réussite à 6 mois",
    facts: [{ key: "reussite", label: "Réussite à 6 mois", value: `« ${SUCCESS_QUOTE} »` }],
    covers: ["reussite"],
  },
  { at: m(28, 30), who: "tr", text: "La finance d’abord, puis les risques, puis le marketing : c’est l’ordre prévu." },
  { at: m(30, 5), who: "md", text: "Chez Diametral, deux consultants ont déjà mené ce type de migration. Je regarde leurs disponibilités pour janvier." },
  { at: m(31, 50), who: "me", text: "Côté outils, l’équipe travaille déjà avec dbt ?" },
  { at: m(32, 55), who: "tr", text: "Oui, dbt et Airflow, et Terraform pour l’infrastructure AWS." },
  // The guide suggests « Ce qui donnera envie au candidat »: the answer stays vague (01e « rien de précis n’a été dit »).
  { at: m(33, 35), who: "me", text: "Et qu’est-ce qui donnera envie à un très bon profil de vous rejoindre ?" },
  { at: m(34, 0), who: "hv", text: "C’est un beau projet, je pense. Il faudra aussi embarquer l’équipe interne : elle découvre Snowflake." },
  { at: m(36, 20), who: "me", text: "C’est noté. Je vous envoie la fiche du besoin juste après la réunion, pour que vous la validiez." },
  { at: m(37, 45), who: "hv", text: "Parfait. Je la relirai avec Thomas." },
  { at: m(39, 30), who: "md", text: "On revient vers vous très vite avec des profils." },
  { at: m(41, 20), who: "hv", text: "Merci à vous deux, à bientôt." },
];

/** How long a sentence takes to say: about 2.5 words a second. */
export function spokenFor(line: ScriptLine): number {
  const words = line.text.split(/\s+/).filter(Boolean).length;
  return Math.min(12, Math.max(2, words / 2.5));
}

/** Second where the sentence is finished, and shown in the transcript. */
export function shownAt(line: ScriptLine): number {
  return line.at + spokenFor(line);
}

/** The scripted transcript of a meeting of the agenda, when the demo has one. */
export function scriptFor(meetingId: string | undefined): ScriptLine[] | undefined {
  return meetingId === DEMO_MEETING_ID ? LINES : undefined;
}

/** « Point à clarifier avant la fin » (01d). */
export const CONFLICT = {
  text: "Hélène dit ne pas avoir besoin d’un architecte (12:30), Thomas dit que personne ne tranche l’architecture (09:45).",
  ask: "Si un choix d’architecture bloque le projet, qui tranchera ?",
  at: [AT.manque, AT.conflict],
};
