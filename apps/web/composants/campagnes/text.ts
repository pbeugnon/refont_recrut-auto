import { dayDiff, formatTimeShort } from "../../../../packages/socle/domaine/dates";
import { dayMonthOrdinal, fold } from "../../../../packages/socle/domaine/transverse/text";

// Speedway 00b · the words of a row, said as the base says them (server/base/text.ts), so that a
// campaign of the store and a campaign of the base read alike in the same table.

const MIN = 60_000;
const DAY = 86_400_000;
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « le 2 octobre », « le 1er décembre »; the year only for another year more than six months away. */
export function onDay(ts: number, now: number): string {
  const year = new Date(ts).getFullYear();
  const far = year !== new Date(now).getFullYear() && Math.abs(ts - now) > 183 * DAY;
  return `le ${dayMonthOrdinal(ts)}${far ? ` ${year}` : ""}`;
}

/** « aujourd’hui », « hier », else « le 2 octobre » (a day, without the time). */
export function dayLabel(ts: number, now: number): string {
  const days = dayDiff(ts, now);
  if (days === 0) return "aujourd’hui";
  if (days === -1) return "hier";
  return onDay(ts, now);
}

/**
 * Second line of « Dernière activité »: « il y a 20 min », « ce matin », « aujourd’hui 14 h »,
 * « hier », « lundi », « demain 10 h », « le 2 octobre ».
 */
export function whenLabel(ts: number, now: number): string {
  const days = dayDiff(ts, now);
  const future = ts > now;
  if (!future && now - ts < 60 * MIN) {
    const min = Math.floor((now - ts) / MIN);
    return min < 1 ? "à l’instant" : `il y a ${min} min`;
  }
  if (days === 0) {
    if (future) return `aujourd’hui ${formatTimeShort(ts)}`;
    const h = new Date(ts).getHours();
    return h < 12 ? "ce matin" : h < 18 ? "cet après-midi" : "ce soir";
  }
  if (days === -1) return "hier";
  if (days === 1) return `demain ${formatTimeShort(ts)}`;
  if (days < 0 && days > -7) return WEEKDAYS[new Date(ts).getDay()];
  if (days > 0 && days < 7) return `${WEEKDAYS[new Date(ts).getDay()]} ${formatTimeShort(ts)}`;
  return onDay(ts, now);
}

/** « de Sarah », « d’Inès », « d’Hélène ». */
export function ofName(name: string): string {
  return /^[aeiouhàâäéèêëîïôöûüœ]/iu.test(name) ? `d’${name}` : `de ${name}`;
}

/** « 2 réponses », « 1 réponse », « 0 réponse ». */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n > 1 ? many : one}`;
}

export function capitalize(text: string | undefined): string | undefined {
  const t = text?.trim();
  return t ? t.charAt(0).toLocaleUpperCase("fr") + t.slice(1) : undefined;
}

/** Words of a search, case- and accent-blind (« Poste, ville, compétence… »). */
export function searchTokens(q: string): string[] {
  return fold(q.trim())
    .split(/\s+/)
    .filter(Boolean);
}

/** Every word of the search appears in the (folded) text of the campaign, as the base searches. */
export function matchesTokens(haystack: string, tokens: string[]): boolean {
  return tokens.every((t) => haystack.includes(t));
}
