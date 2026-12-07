import { formatDate } from "../../../../packages/socle/domaine/data/campaign";
import { isoToTs } from "../data/pipeline/offers";
import { dayDiff, formatDayMonth, formatDayMonthShort, formatTime } from "../../../../packages/socle/domaine/dates";

// Wording helpers for the offer screens (11 → 14). Every date is computed from timestamps.

const WORDS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"];

/** « trois » (up to twelve), digits beyond. */
export function numberWord(n: number): string {
  return WORDS[n] ?? String(n);
}

/** « d’Agathe », « de Bastien ». */
export function deName(name: string): string {
  return /^[aeiouyéèêàâîïôû]/i.test(name) ? `d’${name}` : `de ${name}`;
}

/** « 4 nov. ». */
export function shortDay(ts: number): string {
  return formatDayMonthShort(ts);
}

/** « 4 nov. à 9 h 02 ». */
export function dayAndTime(ts: number): string {
  return `${formatDayMonthShort(ts)} à ${formatTime(ts)}`;
}

/** « 4 nov., 9 h 02 » (history). */
export function historyMoment(ts: number): string {
  return `${formatDayMonthShort(ts)}, ${formatTime(ts)}`;
}

/** « 1er novembre 2026 ». */
export function longDate(ts: number): string {
  return formatDate(ts).replace(/^1 /, "1er ");
}

/** « 1er novembre ». */
export function dayMonth(ts: number): string {
  return formatDayMonth(ts).replace(/^1 /, "1er ");
}

/** An ISO date as « 15 octobre 2026 », or undefined. */
export function isoLong(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const ts = isoToTs(iso);
  return ts === undefined ? iso : longDate(ts);
}

/** « ce matin », « cet après-midi », « ce soir », « hier », « le 5 octobre ». */
export function whenSent(ts: number): string {
  const diff = dayDiff(ts);
  if (diff === 0) {
    const h = new Date(ts).getHours();
    return h < 12 ? "ce matin" : h < 18 ? "cet après-midi" : "ce soir";
  }
  if (diff === -1) return "hier";
  return `le ${dayMonth(ts)}`;
}

/** « aujourd’hui, 15 octobre », « demain, 16 octobre », « le 20 octobre ». */
export function deadlinePhrase(ts: number): string {
  const diff = dayDiff(ts);
  if (diff === 0) return `aujourd’hui, ${dayMonth(ts)}`;
  if (diff === 1) return `demain, ${dayMonth(ts)}`;
  if (diff < 0) return `dépassée depuis le ${dayMonth(ts)}`;
  return `le ${dayMonth(ts)}`;
}

/** Earliest start after a notice period: « début janvier », « mi-janvier », « fin janvier ». */
export function earliestStart(months: number, from = Date.now()): string {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  const month = new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(d);
  const day = d.getDate();
  if (day <= 10) return `début ${month}`;
  if (day <= 20) return `mi-${month}`;
  return `fin ${month}`;
}

/** Same day and time, a number of months later. */
export function addMonths(ts: number, months: number, hour = 9): number {
  const d = new Date(ts);
  d.setMonth(d.getMonth() + months);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

/** First sentence of a text, without its final period. */
export function firstSentence(text: string): string {
  const i = text.search(/[.!?](\s|$)/);
  return (i === -1 ? text : text.slice(0, i)).trim();
}
