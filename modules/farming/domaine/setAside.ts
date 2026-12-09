import { fieldText, firstName } from "../../../packages/socle/domaine/data/campaign";
import { defaultSteps } from "./data/pipeline/relations";
import type { Relation } from "../../../packages/socle/domaine/data/pipeline/types";
import type { Campaign, Candidate } from "../../../packages/socle/domaine/data/types";

// « Plus tard » at porte 1 → the candidate is set aside with a resume date read from the reply (10).

const DAY = 86_400_000;

function at9(ts: number): number {
  const d = new Date(ts);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

function nextMonthDay(month: number, day: number): number {
  const now = new Date();
  const d = new Date(now.getFullYear(), month, day, 9);
  if (d.getTime() < now.getTime()) d.setFullYear(d.getFullYear() + 1);
  return d.getTime();
}

/** Resume date suggested from what the candidate wrote. */
export function resumeFromReply(text: string): number {
  if (/six mois/i.test(text)) return at9(Date.now() + 182 * DAY);
  if (/trois mois/i.test(text)) return at9(Date.now() + 91 * DAY);
  if (/début d’année|début d'année|janvier/i.test(text)) return nextMonthDay(0, 5);
  if (/février/i.test(text)) return nextMonthDay(1, 2);
  if (/printemps/i.test(text)) return nextMonthDay(2, 21);
  return at9(Date.now() + 91 * DAY);
}

function shorten(text: string): string {
  const body = text.replace(/^(Bonjour|Merci)[^.]*\.\s*/i, "");
  return body.length > 60 ? `${body.slice(0, 58).trimEnd()}…` : body;
}

export function relationFor(c: Campaign, x: Candidate): Relation {
  const reply = x.conversation?.reply?.text ?? "";
  const resumeAt = resumeFromReply(reply);
  const city = fieldText(c, "location")?.split(/\s+ou\s+|,/)[0] ?? "";
  const title = c.title ? c.title.charAt(0).toLocaleUpperCase("fr") + c.title.slice(1) : "ce poste";
  return {
    id: `rel-${x.id}-${Date.now().toString(36)}`,
    campaignId: c.id,
    candidateId: x.id,
    since: Date.now(),
    resumeAt,
    origin: `« ${shorten(reply)} »`,
    quote: reply,
    status: "active",
    steps: defaultSteps(firstName(x.name), resumeAt, title, city),
  };
}
