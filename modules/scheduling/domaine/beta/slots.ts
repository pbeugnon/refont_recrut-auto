import type { PipelineState } from "../../../../packages/socle/domaine/data/pipeline/types";
import { MIN } from "../../../../packages/socle/domaine/data/seed";
import { seeded } from "../../../scoring/contrat";
import { formatDayLong } from "../../../../packages/socle/domaine/dates";
import { capitalize } from "../../../../packages/socle/domaine/beta/format";

// Simulated Outlook availabilities (07). Everything is deterministic: the free slots of a
// group of people on a given day come from a seeded pattern, minus what is already booked in
// the POC (interviews to come, slots reserved by proposals waiting for an answer).

export const RECRUITER_ID = "pierre";

/** Default interviewer per campaign: one interviewer, who decides at porte 2 (Q14, Q16). */
export function defaultInterviewer(campaignId: string): string {
  if (campaignId === "directeur-financier") return "claire";
  return "marc";
}

export function interviewMinutes(campaignId: string): number {
  return campaignId === "directeur-financier" ? 60 : 45;
}

// ---------- Demo scenarios (États Beta) ----------

/** Julie Roche's Outlook authorisation has expired: her agenda cannot be read. */
export function agendaUnreadable(personId: string): boolean {
  return personId === "julie";
}

/** Claire Lenoir is fully booked in the first week shown, except on her own campaign. */
function fullyBooked(personId: string, campaignId: string, page: number): boolean {
  return personId === "claire" && campaignId !== "directeur-financier" && page === 0;
}

// ---------- What the candidate wrote ----------

export type DayPart = "matin" | "midi" | "apres-midi" | "fin";

export interface Wish {
  /** 0 = Sunday … 6 = Saturday. */
  weekday?: number;
  part?: DayPart;
}

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** « jeudi après-midi ou vendredi matin » from « Je suis disponible jeudi après-midi ou vendredi matin. » */
export function availabilityPhrase(replyText: string | undefined): string | undefined {
  const m = replyText?.match(/disponibles?\s+([^.!?]+)/i);
  return m?.[1]?.trim() || undefined;
}

export function parseWishes(phrase: string | undefined): Wish[] {
  if (!phrase) return [];
  const wishes: Wish[] = [];
  for (const piece of phrase.toLowerCase().split(/\s+ou\s+|,|\s+et\s+/)) {
    const weekday = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(piece));
    let part: DayPart | undefined;
    if (/fin de (journée|journee)|fin d.après-midi|en fin/.test(piece)) part = "fin";
    else if (/après-midi|apres-midi/.test(piece)) part = "apres-midi";
    else if (/matin/.test(piece)) part = "matin";
    else if (/midi/.test(piece)) part = "midi";
    if (weekday === -1 && !part) continue;
    wishes.push({ weekday: weekday === -1 ? undefined : weekday, part });
  }
  return wishes;
}

function partMatches(part: DayPart, hour: number): boolean {
  if (part === "matin") return hour < 12;
  if (part === "midi") return hour >= 11.5 && hour < 14;
  if (part === "fin") return hour >= 16.5;
  return hour >= 13.5;
}

/** Tag shown on a slot matching what the candidate wrote (« Matin », « Après-midi »…), if any. */
export function wishTag(ts: number, wishes: Wish[]): string | undefined {
  const d = new Date(ts);
  const hour = d.getHours() + d.getMinutes() / 60;
  const wish = wishes.find((w) => (w.weekday === undefined || w.weekday === d.getDay()) && (!w.part || partMatches(w.part, hour)));
  if (!wish) return undefined;
  if (wish.part === "fin") return "Fin de journée";
  if (wish.part === "midi") return "Midi";
  return hour < 12 ? "Matin" : "Après-midi";
}

export function dayMatchesWishes(dayTs: number, wishes: Wish[]): boolean {
  const wd = new Date(dayTs).getDay();
  return wishes.some((w) => w.weekday === undefined || w.weekday === wd);
}

// ---------- Days and slots ----------

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function addDays(ts: number, n: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

function isWorkingDay(ts: number): boolean {
  const wd = new Date(ts).getDay();
  return wd !== 0 && wd !== 6;
}

const MORNING: [number, number][] = [
  [9, 0],
  [9, 30],
  [10, 0],
  [11, 0],
];
const AFTERNOON: [number, number][] = [
  [14, 0],
  [14, 30],
  [15, 0],
];
const LATE: [number, number][] = [
  [16, 30],
  [17, 0],
  [17, 30],
];

/** Lead time: a slot is proposed at least two hours ahead. */
const LEAD = 120 * MIN;

/** First day of the first week shown: today if a slot can still be proposed, tomorrow otherwise. */
function firstDay(now: number): number {
  const today = startOfDay(now);
  const lastToday = today + (17 * 60 + 30) * MIN;
  let d = isWorkingDay(today) && lastToday > now + LEAD ? today : addDays(today, 1);
  while (!isWorkingDay(d)) d = addDays(d, 1);
  return d;
}

/** The five working days of week page `page` (0 = from today or tomorrow). */
export function weekDays(page: number, now = Date.now()): number[] {
  let d = addDays(firstDay(now), 7 * page);
  while (!isWorkingDay(d)) d = addDays(d, 1);
  const days: number[] = [];
  while (days.length < 5) {
    if (isWorkingDay(d)) days.push(d);
    d = addDays(d, 1);
  }
  return days;
}

export function dayTitle(dayTs: number): string {
  return capitalize(formatDayLong(dayTs));
}

interface Busy {
  start: number;
  end: number;
}

/** What is already booked for these people in the POC: interviews to come, reserved slots. */
export function bookedFor(pipeline: PipelineState, people: string[], ignoreProposalId?: string): Busy[] {
  const busy: Busy[] = [];
  for (const i of pipeline.interviews) {
    if (i.status === "done") continue;
    // The recruiter attends every interview.
    if (people.includes(RECRUITER_ID) || people.includes(i.interviewerId)) busy.push({ start: i.start, end: i.start + i.minutes * MIN });
  }
  for (const p of pipeline.proposals) {
    if (p.status !== "sent" || p.id === ignoreProposalId) continue;
    if (!p.participantIds.some((id) => people.includes(id))) continue;
    for (const s of p.slots) busy.push({ start: s, end: s + p.minutes * MIN });
  }
  return busy;
}

export interface DaySlots {
  day: number;
  slots: number[];
}

export interface SlotQuery {
  /** People whose agenda is read (the recruiter, and the interviewer when readable). */
  people: string[];
  campaignId: string;
  minutes: number;
  page: number;
  booked: Busy[];
  now?: number;
  /**
   * The recruiter's real Outlook calendar, when connected: the slots are then the hours of
   * OUTLOOK_HOURS left free in it (and by the POC's bookings), instead of the simulated pattern.
   * The other members' calendars stay simulated in the POC (fictitious people).
   */
  outlookBusy?: Busy[];
}

/** Hours offered when the real calendar is read. */
export const OUTLOOK_HOURS: [number, number][] = [
  [9, 0],
  [10, 0],
  [11, 0],
  [14, 0],
  [15, 0],
  [16, 30],
  [17, 30],
];

/** Free slots common to every person read, for the five days of the page. */
export function freeSlots(q: SlotQuery): DaySlots[] {
  const now = q.now ?? Date.now();
  const key = [...q.people].sort().join("+");
  const full = q.people.some((id) => fullyBooked(id, q.campaignId, q.page));
  if (q.outlookBusy) {
    const busy = [...q.booked, ...q.outlookBusy];
    return weekDays(q.page, now).map((day) => ({
      day,
      slots: OUTLOOK_HOURS.map(([h, m]) => day + (h * 60 + m) * MIN)
        .filter((s) => s > now + LEAD)
        .filter((s) => !busy.some((b) => s < b.end && s + q.minutes * MIN > b.start)),
    }));
  }
  return weekDays(q.page, now).map((day) => {
    if (full) return { day, slots: [] };
    const d = new Date(day);
    const rnd = seeded(`slots:${key}:${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    const pick = (pool: [number, number][], count: number) => {
      const copy = [...pool];
      const out: [number, number][] = [];
      while (out.length < count && copy.length) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
      return out;
    };
    const times = [...pick(MORNING, rnd() < 0.5 ? 2 : 1), ...pick(AFTERNOON, 1), ...pick(LATE, rnd() < 0.8 ? 1 : 0)];
    const slots = times
      .map(([h, m]) => day + (h * 60 + m) * MIN)
      .filter((s) => s > now + LEAD)
      .filter((s) => !q.booked.some((b) => s < b.end && s + q.minutes * MIN > b.start))
      .sort((a, b) => a - b);
    return { day, slots };
  });
}

/** The assistant's preselection: up to three free slots matching what the candidate wrote. */
export function assistantPick(days: DaySlots[], wishes: Wish[], max = 3): number[] {
  const all = days.flatMap((d) => d.slots);
  if (!wishes.length) return all.slice(0, max);
  return all.filter((s) => wishTag(s, wishes)).slice(0, max);
}
