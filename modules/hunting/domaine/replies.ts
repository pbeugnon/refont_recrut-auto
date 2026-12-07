import { firstName } from "../../../packages/socle/domaine/data/campaign";
import { CURRENT_USER } from "../../../packages/socle/domaine/data/user";
import type { Candidate, Intent, Reading, Score } from "../../../packages/socle/domaine/data/types";
import { seeded } from "../../scoring/domaine/candidates";

// Simulated LinkedIn replies and the assistant's reading of them (porte 1).
// The reading applies by itself (Q5); the recruiter can change it.

const SLOTS = ["jeudi après-midi ou vendredi matin", "mardi en fin de journée", "lundi ou mardi matin", "mercredi midi"];

export function makeReply(c: Candidate, seed = 0): { text: string; intent: Intent } {
  const rnd = seeded(`reply:${c.id}:${seed}`);
  const roll = rnd();
  if (roll < 0.6) {
    const slot = SLOTS[Math.floor(rnd() * SLOTS.length)];
    return {
      intent: "interested",
      text: `Bonjour ${CURRENT_USER.firstName}, merci pour votre message. Avec plaisir, le sujet m’intéresse. Je suis disponible ${slot}.`,
    };
  }
  if (roll < 0.82) {
    return {
      intent: "later",
      text: "Bonjour, merci de penser à moi. Je viens de prendre de nouvelles fonctions : pouvez-vous me recontacter dans six mois ?",
    };
  }
  return { intent: "not_interested", text: "Merci pour votre message, mais je ne suis pas en recherche et mon poste actuel me convient." };
}

function when(text: string): string {
  const m = text.match(/(?:dans|d’ici|d'ici)\s+(\S+ mois)/i);
  if (m) return `dans ${m[1]}`;
  if (/janvier|début d’année/i.test(text)) return "en début d’année";
  if (/février/i.test(text)) return "en février";
  return "plus tard";
}

export function readReply(c: Candidate, text: string, intent: Intent): { reading: Reading; score: Score } {
  const first = firstName(c.name);
  const slot = text.match(/disponible (.+?)\.?$/)?.[1];
  const summary: Record<Intent, string> = {
    interested: slot ? `Intérêt confirmé. ${first} propose : ${slot}.` : `Intérêt confirmé. ${first} est prêt·e à en parler.`,
    later: `Pas maintenant. ${first} demande à être recontacté·e ${when(text)}.`,
    not_interested: `${first} n’est pas en recherche et décline pour l’instant.`,
  };
  // Score set at the first reply (A very good, B with reserves). C is only ever the recruiter's choice.
  const score: Score = intent === "interested" ? "A" : "B";
  return { reading: { intent, summary: summary[intent], status: "done" }, score };
}

export function readingFor(c: Candidate, intent: Intent): string {
  const first = firstName(c.name);
  if (intent === "interested") return `Intérêt confirmé pour ${first}.`;
  if (intent === "later") return `${first} préfère être recontacté·e plus tard.`;
  return `${first} n’est pas intéressé·e pour l’instant.`;
}
