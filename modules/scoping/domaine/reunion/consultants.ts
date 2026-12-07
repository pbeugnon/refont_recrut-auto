import type { BaseConsultant, ConsultantsRequest } from "../../../sourcing/domaine/base/types";

// Speedway 01e « D’abord chez Diametral »: the agency's consultants free for the start of the
// mission. The meeting said « début janvier »: the first working day of the coming January, and a
// consultant still counts when free within two weeks of it.

const DAY = 86_400_000;
const MONTH = new Intl.DateTimeFormat("fr-FR", { month: "long" });

/** « Début janvier »: the first working day after January 1st (this January until the 15th, else the next one). */
export function missionStart(now = Date.now()): number {
  const today = new Date(now);
  const year = today.getMonth() === 0 && today.getDate() <= 15 ? today.getFullYear() : today.getFullYear() + 1;
  const d = new Date(year, 0, 2);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** « janvier ». */
export function startMonth(now = Date.now()): string {
  return MONTH.format(missionStart(now));
}

/** 01e shows the first two. */
export const SHOWN_CONSULTANTS = 2;

/**
 * The request of 01e: architects and PO Data who know Snowflake or AWS, free by the start + 2 weeks.
 * The base keeps a consultant on the role OR on one skill (an SRE who knows AWS…), the most relevant
 * first: enough are asked for to keep only the close ones (see closeMatches).
 */
export function consultantsRequest(now = Date.now()): ConsultantsRequest {
  return { skills: ["Snowflake", "AWS"], roles: ["Architecte data", "PO Data"], availableBy: missionStart(now) + 14 * DAY, limit: 50 };
}

/** « correspondent à la mission »: the role asked AND at least one of the skills asked. */
export function closeMatches(results: BaseConsultant[]): BaseConsultant[] {
  return results.filter((c) => !!c.matched?.role && c.matched.skills.length > 0);
}

/** « 2 consultants disponibles en janvier correspondent à la mission. » */
export function consultantsSentence(n: number, month: string): string {
  if (n === 0) return `Aucun consultant disponible en ${month} ne correspond à la mission pour l’instant.`;
  return n === 1
    ? `1 consultant disponible en ${month} correspond à la mission.`
    : `${n} consultants disponibles en ${month} correspondent à la mission.`;
}
