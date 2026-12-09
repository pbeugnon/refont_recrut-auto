import type { Segment } from "../../../../packages/socle/domaine/data/types";
import { fullName, member } from "../../../../packages/socle/domaine/data/team";
import { formatDayLong, formatTime } from "../../../../packages/socle/domaine/dates";
import { countWord } from "../../../../packages/socle/domaine/beta/format";

// The message proposing slots (07), written by the assistant and updated live with the
// selected slots. Fixed structure of five paragraphs so that a paragraph retouched by the
// recruiter can be kept while the others are rewritten:
// 0 greeting · 1 introduction (assistant) · 2 slot list · 3 closing (assistant) · 4 signature.

export const SLOT_LIST_INDEX = 2;

const ORDINAL: Record<number, string> = { 1: "un premier échange", 2: "un deuxième entretien", 3: "un dernier entretien" };
const THANKS: Record<number, string> = {
  1: "Merci pour votre retour.",
  2: "Merci encore pour notre premier échange.",
  3: "Merci pour nos deux premiers échanges.",
};

export function slotLine(ts: number): string {
  return `${formatDayLong(ts)} à ${formatTime(ts)}`;
}

export interface SlotMessageInput {
  candidateFirst: string;
  recruiterFirst: string;
  n: 1 | 2 | 3;
  minutes: number;
  interviewerId?: string;
  slots: number[];
}

export function slotMessage(m: SlotMessageInput): Segment[][] {
  const duration = m.minutes === 60 ? "une heure" : `${m.minutes} minutes`;
  const who = m.interviewerId ? `, avec ${fullName(member(m.interviewerId))}, ${member(m.interviewerId).title}` : "";
  const count = m.slots.length;
  const list = count === 0 ? "" : count === 1 ? " Voici un créneau :" : ` Voici ${countWord(count)} créneaux :`;
  const intro = `${THANKS[m.n]} Je vous propose ${ORDINAL[m.n]} de ${duration} en visio${who}.${list}`;
  const closing =
    count <= 1
      ? "Dites-moi s’il vous convient, je vous envoie l’invitation dans la foulée."
      : "Dites-moi celui qui vous convient, je vous envoie l’invitation dans la foulée.";
  const sorted = [...m.slots].sort((a, b) => a - b);
  return [
    [{ text: `Bonjour ${m.candidateFirst},`, ai: false }],
    [{ text: intro, ai: true }],
    sorted.length ? [{ text: sorted.map((s) => `• ${slotLine(s)}`).join("\n"), ai: false }] : [],
    [{ text: closing, ai: true }],
    [{ text: `Bien à vous,\n${m.recruiterFirst}`, ai: false }],
  ];
}

export function paragraphText(p: Segment[] | undefined): string {
  return (p ?? []).map((s) => s.text).join("");
}
