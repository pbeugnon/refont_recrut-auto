import type { PipelineState } from "../../../../../packages/socle/web/data/pipeline";
import type { Interview, SlotProposal } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { member, type TeamMember } from "../../../../../packages/socle/domaine/data/team";
import { dayDiff, formatTimeShort } from "../../../../../packages/socle/domaine/dates";

// Selectors of 17 · Rendez-vous: confirmed interviews and slot proposals waiting for the
// candidate's choice, as synchronised with Outlook. Also used by the sidebar count.

export type AgendaScope = "mine" | "team";

const WEEKDAY_SHORT = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });

/** The recruiter sits in every interview; a Business Manager only in the ones they run. */
export function isMineInterview(i: Interview, me: TeamMember | undefined): boolean {
  return !me || me.role === "recruteur" || i.interviewerId === me.id;
}

export function isMineProposal(p: SlotProposal, me: TeamMember | undefined): boolean {
  return !me || me.role === "recruteur" || p.participantIds.includes(me.id);
}

function inScope<T>(items: T[], scope: AgendaScope, mine: (x: T) => boolean): T[] {
  return scope === "team" ? items : items.filter(mine);
}

/** Interviews still to hold (confirmed or in progress), soonest first. */
export function upcomingInterviews(p: PipelineState, me?: TeamMember, scope: AgendaScope = "mine"): Interview[] {
  return inScope(
    p.interviews.filter((i) => i.status !== "done"),
    scope,
    (i) => isMineInterview(i, me),
  ).sort((a, b) => a.start - b.start);
}

/** Slots sent to a candidate who has not chosen yet, by first slot. */
export function pendingProposals(p: PipelineState, me?: TeamMember, scope: AgendaScope = "mine"): SlotProposal[] {
  return inScope(
    p.proposals.filter((x) => x.status === "sent" && x.slots.length > 0),
    scope,
    (x) => isMineProposal(x, me),
  ).sort((a, b) => firstSlot(a) - firstSlot(b));
}

/** Interviews held, most recent first. */
export function pastInterviews(p: PipelineState, me?: TeamMember, scope: AgendaScope = "mine"): Interview[] {
  return inScope(
    p.interviews.filter((i) => i.status === "done"),
    scope,
    (i) => isMineInterview(i, me),
  ).sort((a, b) => b.start - a.start);
}

/** Count for the « Rendez-vous » entry of the sidebar (interviews to come). */
export function upcomingCount(p: PipelineState, me?: TeamMember): number {
  return upcomingInterviews(p, me).length;
}

/** The interview shown in the « next appointment » card: not over yet. */
export function nextInterview(interviews: Interview[], now = Date.now()): Interview | undefined {
  return interviews.find((i) => i.status === "live" || i.start + i.minutes * 60_000 > now);
}

export function sortedSlots(p: SlotProposal): number[] {
  return [...p.slots].sort((a, b) => a - b);
}

/** First slot still to come (or the first one when all are past). */
export function firstSlot(p: SlotProposal, now = Date.now()): number {
  const slots = sortedSlots(p);
  return slots.find((s) => s > now) ?? slots[0] ?? 0;
}

/** « ven. 9 h 30 · lun. 9 h · lun. 14 h 30 ». */
export function slotsShort(p: SlotProposal): string {
  return sortedSlots(p)
    .map((s) => `${WEEKDAY_SHORT.format(s)} ${formatTimeShort(s)}`)
    .join(" · ");
}

/** « lun. 10 h ». */
export function dayTimeShort(ts: number): string {
  return `${WEEKDAY_SHORT.format(ts)} ${formatTimeShort(ts)}`;
}

/** « 45 min », « 1 h », « 1 h 30 ». */
export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** Who runs the interview of a proposal: the first participant who is not the recruiter. */
export function proposalInterviewerId(p: SlotProposal): string {
  return p.participantIds.find((id) => member(id).role !== "recruteur") ?? p.participantIds[0] ?? "pierre";
}

/** Monday 00:00 of the week of `ts`. */
export function weekStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Weeks between the week of `now` and the week of `ts` (0 = this week, 1 = next week). */
export function weekDiff(ts: number, now = Date.now()): number {
  return Math.round(dayDiff(weekStart(ts), weekStart(now)) / 7);
}
