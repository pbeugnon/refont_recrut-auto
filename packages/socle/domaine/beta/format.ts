import { firstName } from "../data/campaign";
import type { Interview } from "../data/pipeline/types";
import { fullName, member } from "../data/team";
import { formatDayLong, formatDayMonthShort, formatTime } from "../dates";

// Small text helpers shared by the Beta screens (07 → 09b).

export function capitalize(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase("fr") + s.slice(1) : s;
}

/** « 18:42 » from milliseconds. Hours are folded into minutes, as in a recording. */
export function mmss(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** The candidate's reply without the greeting (« Avec plaisir, le sujet m’intéresse… »). */
export function replyBody(text: string): string {
  return text
    .replace(/^Bonjour[^,.]*[,.]\s*/i, "")
    .replace(/^merci pour votre message\.\s*/i, "")
    .trim();
}

/** « Jeudi 8 oct. ». */
export function dayShortCap(ts: number): string {
  const weekday = formatDayLong(ts).split(" ")[0];
  return `${capitalize(weekday)} ${formatDayMonthShort(ts)}`;
}

/** « jeudi 8 octobre, 14 h 00 – 14 h 45 ». */
export function slotRange(start: number, minutes: number): string {
  return `${formatDayLong(start)}, ${formatTime(start)} – ${formatTime(start + minutes * 60_000)}`;
}

export function interviewerName(i: Interview): string {
  return fullName(member(i.interviewerId));
}

export function interviewerFirst(i: Interview): string {
  return member(i.interviewerId).firstName;
}

/** End of the interview: when it was closed, or its planned end. */
export function endedAt(i: Interview): number {
  return i.endedAt ?? i.start + (i.durationMin ?? i.minutes) * 60_000;
}

export function candidateFirst(name: string): string {
  return firstName(name);
}

/** French number words for small counts (« trois créneaux »). */
export function countWord(n: number): string {
  return ["zéro", "un", "deux", "trois", "quatre", "cinq", "six"][n] ?? String(n);
}

/** Splits a summary around its emphasis (the reserve), or bolds the first sentence. */
export function splitSummary(summary: string, emphasis?: string): { before: string; bold: string; after: string } {
  if (emphasis) {
    const i = summary.indexOf(emphasis);
    if (i !== -1) return { before: summary.slice(0, i), bold: emphasis, after: summary.slice(i + emphasis.length) };
  }
  const i = summary.indexOf(". ");
  if (i === -1) return { before: "", bold: summary, after: "" };
  return { before: "", bold: summary.slice(0, i + 1), after: summary.slice(i + 1) };
}

/** « d’Inès », « de Sarah »: the elision before a first name or a full name. */
export function deName(name: string): string {
  return /^[aeiouyàâäéèêëîïôöùûü]/iu.test(name) ? `d’${name}` : `de ${name}`;
}
