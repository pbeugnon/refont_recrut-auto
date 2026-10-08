// French date formats used across the screens. Hours are written « 14 h 00 ».

const WEEKDAY_LONG = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const WEEKDAY_SHORT = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const WEEKDAY = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const DAY_MONTH = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const DAY_MONTH_SHORT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

const DAY_MS = 86_400_000;

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** « 14 h 00 », « 9 h 30 ». */
export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
}

/** « 14 h » when on the hour, « 9 h 30 » otherwise. */
export function formatTimeShort(ts: number): string {
  const d = new Date(ts);
  return d.getMinutes() === 0 ? `${d.getHours()} h` : formatTime(ts);
}

/** « jeudi 8 octobre ». */
export function formatDayLong(ts: number): string {
  return WEEKDAY_LONG.format(ts);
}

/** « jeu. 8 oct. ». */
export function formatDayShort(ts: number): string {
  return WEEKDAY_SHORT.format(ts);
}

/** « 8 octobre ». */
export function formatDayMonth(ts: number): string {
  return DAY_MONTH.format(ts);
}

/** « 8 oct. ». */
export function formatDayMonthShort(ts: number): string {
  return DAY_MONTH_SHORT.format(ts);
}

/** Days between today and the given day (0 = today, 1 = tomorrow, -1 = yesterday). */
export function dayDiff(ts: number, now = Date.now()): number {
  return Math.round((startOfDay(ts) - startOfDay(now)) / DAY_MS);
}

/** « aujourd’hui », « demain », « hier », « jeudi » within a week, « 8 octobre » beyond. */
export function relativeDay(ts: number): string {
  const diff = dayDiff(ts);
  if (diff === 0) return "aujourd’hui";
  if (diff === 1) return "demain";
  if (diff === -1) return "hier";
  if (diff > 1 && diff < 7) return WEEKDAY.format(ts);
  if (diff < -1 && diff > -7) return `${WEEKDAY.format(ts)} dernier`;
  return DAY_MONTH.format(ts);
}

/** « aujourd’hui, 14 h 00 », « jeudi 8 octobre, 9 h 30 ». */
export function formatWhen(ts: number): string {
  const diff = dayDiff(ts);
  const day = diff === 0 ? "aujourd’hui" : diff === 1 ? "demain" : diff === -1 ? "hier" : formatDayLong(ts);
  return `${day}, ${formatTime(ts)}`;
}

/** Minutes from now (negative when past). */
export function minutesUntil(ts: number): number {
  return Math.round((ts - Date.now()) / 60_000);
}

/** « dans 25 min », « dans 2 h », « en cours », « il y a 3 h ». */
export function untilLabel(ts: number): string {
  const m = minutesUntil(ts);
  if (m > 0 && m < 60) return `dans ${m} min`;
  if (m >= 60 && m < 24 * 60) return `dans ${Math.round(m / 60)} h`;
  if (m <= 0 && m > -60) return "maintenant";
  if (m <= -60 && m > -24 * 60) return `il y a ${Math.round(-m / 60)} h`;
  return relativeDay(ts);
}
