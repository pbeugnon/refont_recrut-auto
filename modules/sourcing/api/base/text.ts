import { dayMonthOrdinal } from "../../../../packages/socle/domaine/transverse/text";
import { DAY, MIN } from "./shared";

// French words of the new routes of /api/base: dates said as the mockups say them, names as the
// screens show a colleague. Statuses are always written in words.

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « 14 h », « 9 h 30 ». */
export function timeShort(ts: number): string {
  const d = new Date(ts);
  const m = d.getMinutes();
  return `${d.getHours()} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Calendar days from `now` to `ts` (0 = same day, -1 = yesterday). */
export function dayOffset(ts: number, now: number): number {
  return Math.round((startOfDay(ts) - startOfDay(now)) / DAY);
}

/**
 * « le 2 octobre », « le 5 janvier »; the year only for another year more than six months away
 * (« le 14 septembre 2025 »).
 */
export function onDay(ts: number, now = Date.now()): string {
  const year = new Date(ts).getFullYear();
  const far = year !== new Date(now).getFullYear() && Math.abs(ts - now) > 183 * DAY;
  return `le ${dayMonthOrdinal(ts)}${far ? ` ${year}` : ""}`;
}

/** « aujourd’hui », « hier », else « le 2 octobre » (a day, without the time). */
export function dayLabel(ts: number, now = Date.now()): string {
  const days = dayOffset(ts, now);
  if (days === 0) return "aujourd’hui";
  if (days === -1) return "hier";
  return onDay(ts, now);
}

/**
 * When something happened (or will), as the second line of 00b « Dernière activité »:
 * « il y a 20 min », « ce matin », « aujourd’hui 14 h », « hier », « lundi », « demain 10 h »,
 * « le 2 octobre ».
 */
export function whenLabel(ts: number, now = Date.now()): string {
  const days = dayOffset(ts, now);
  const future = ts > now;
  if (!future && now - ts < 60 * MIN) {
    const min = Math.floor((now - ts) / MIN);
    return min < 1 ? "à l’instant" : `il y a ${min} min`;
  }
  if (days === 0) {
    if (future) return `aujourd’hui ${timeShort(ts)}`;
    const h = new Date(ts).getHours();
    return h < 12 ? "ce matin" : h < 18 ? "cet après-midi" : "ce soir";
  }
  if (days === -1) return "hier";
  if (days === 1) return `demain ${timeShort(ts)}`;
  if (days < 0 && days > -7) return WEEKDAYS[new Date(ts).getDay()];
  if (days > 0 && days < 7) return `${WEEKDAYS[new Date(ts).getDay()]} ${timeShort(ts)}`;
  return onDay(ts, now);
}

/** Working day (Monday to Friday). */
export function isWorkingDay(ts: number): boolean {
  const d = new Date(ts).getDay();
  return d !== 0 && d !== 6;
}

// ---------- People ----------
/** « JR » for Julien Ravel, « GP » for Gwenaëlle Peyrot. */
export function initialsOf(first: string, last: string): string {
  return `${first.charAt(0)}${last.charAt(0)}`.toLocaleUpperCase("fr");
}

/** « Julien R. », as the screens show a colleague. */
export function shortNameOf(first: string, last: string): string {
  return `${first} ${last.charAt(0).toLocaleUpperCase("fr")}.`;
}

/** « de Sarah », « d’Inès », « d’Hélène ». */
export function ofName(name: string): string {
  return /^[aeiouhàâäéèêëîïôöûüœ]/iu.test(name) ? `d’${name}` : `de ${name}`;
}

export function firstWord(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

// ---------- Lists and counts ----------
// What the recruiter typed (skills, sectors) is shown as typed, case included (REC-212).

/** Same items once, first occurrence kept. */
export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/** « 2 réponses », « 1 réponse ». */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n > 1 ? many : one}`;
}
