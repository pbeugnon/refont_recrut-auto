import { FIELDS, countFilled, type FieldKey } from "./fields";
import type { Campaign, Candidate, CandidateStatus, Intent, Score } from "./types";

export const A_PLAYER_THRESHOLD = 95;

/** Profiles shown in the campaign: A Players not removed by the recruiter (REC-218). */
export function selectedCandidates(c: Campaign): Candidate[] {
  return c.candidates.filter((x) => !x.removedAt && x.outAtVersion === undefined).sort((a, b) => b.match - a.match);
}

export function removedCandidates(c: Campaign): Candidate[] {
  return c.candidates.filter((x) => x.removedAt).sort((a, b) => (b.removedAt ?? 0) - (a.removedAt ?? 0));
}

/** Profiles that fell under 95 % after a change of the portrait (they come back if it is undone). */
export function outCandidates(c: Campaign): Candidate[] {
  return c.candidates.filter((x) => !x.removedAt && x.outAtVersion !== undefined);
}

export function isApproached(x: Candidate): boolean {
  return x.status === "sent" || x.status === "replied";
}

/** Candidates still waiting for a first approach, best match first. Écartés (C) excluded. */
export function toApproach(c: Campaign): Candidate[] {
  return selectedCandidates(c).filter((x) => !isApproached(x) && x.score !== "C");
}

export interface Funnel {
  eligible: number;
  aPlayers: number;
  approached: number;
  replies: number;
}

export function funnelOf(c: Campaign): Funnel {
  const selected = selectedCandidates(c);
  return {
    eligible: c.search?.total ?? c.eligible ?? 0,
    aPlayers: selected.length,
    approached: selected.filter(isApproached).length,
    replies: selected.filter((x) => x.status === "replied").length,
  };
}

/** A field as displayed: the value as typed, followed by what was added while refining. */
export function fieldText(c: Campaign, key: FieldKey): string | undefined {
  const parts = [c.fields[key], ...c.additions.filter((a) => a.key === key).map((a) => a.value)].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

export function filledCount(c: Campaign): number {
  return FIELDS.filter((f) => fieldText(c, f.key)).length || countFilled(c.fields);
}

/** One-line portrait for campaign headers, as in the candidates mockup (03). Values inserted as typed (REC-212). */
export function shortPortrait(c: Campaign): string {
  const v = (k: FieldKey) => fieldText(c, k);
  const main = [v("seniority"), v("location") && `basé·e à ${v("location")}`, v("skills"), v("languages"), v("degree"), v("contract")].filter(Boolean);
  const extra = [
    v("currentCompanies") && `aujourd’hui chez ${v("currentCompanies")}`,
    v("excludedCompanies") && `jamais chez ${v("excludedCompanies")}`,
    v("sectors") && `secteur ${v("sectors")}`,
    v("companyTypes"),
    v("careerProgression"),
  ].filter(Boolean);
  return [main.join(", "), ...extra].filter(Boolean).join(" · ");
}

export const CANDIDATE_STATUS_LABEL: Record<CandidateStatus, string> = {
  to_approach: "À approcher",
  draft_ready: "Brouillon prêt",
  sent: "Envoyé · en attente",
  replied: "A répondu",
};

export const INTENT_LABEL: Record<Intent, string> = {
  interested: "Intéressé·e",
  not_interested: "Pas intéressé·e",
  later: "Plus tard",
};

export const SCORE_LABEL: Record<Score, string> = {
  A: "A · très bon",
  B: "B · avec réserves",
  C: "C · écarté",
};

export const SCORE_LONG_LABEL: Record<Score, string> = {
  A: "A · très bon candidat",
  B: "B · bon candidat avec des réserves",
  C: "C · écarté du parcours",
};

export function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

export function relativeTime(ts: number | undefined, prefix = ""): string {
  if (!ts) return "";
  const min = Math.round((Date.now() - ts) / 60_000);
  if (min < 1) return `${prefix}à l’instant`.trim();
  if (min < 60) return `${prefix}il y a ${min} min`.trim();
  const h = Math.round(min / 60);
  if (h < 24) return `${prefix}il y a ${h} h`.trim();
  const d = Math.round(h / 24);
  return `${prefix}il y a ${d} j`.trim();
}

const DATE_FMT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const DATE_LONG_FMT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const DATETIME_FMT = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const TIME_FMT = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit" });

export function formatDay(ts: number): string {
  return DATE_FMT.format(ts);
}
export function formatDate(ts: number): string {
  return DATE_LONG_FMT.format(ts);
}
/** « lundi 5 octobre, 9 h 12 » or « aujourd’hui, 10 h 41 ». */
export function formatMoment(ts: number): string {
  const time = TIME_FMT.format(ts).replace(":", " h ");
  const today = new Date();
  const d = new Date(ts);
  if (d.toDateString() === today.toDateString()) return `aujourd’hui, ${time}`;
  return `${DATETIME_FMT.format(ts).replace(/\s*à\s*\d.*$/, "")}, ${time}`;
}

export interface TodayItem {
  count: number;
  label: string;
  context: string;
  to: string;
}

/** What waits for the recruiter today (00): unread replies and drafts not reviewed yet. */
export function todayOf(campaigns: Campaign[]): { replies: number; drafts: number; items: TodayItem[] } {
  const items: TodayItem[] = [];
  let replies = 0;
  let drafts = 0;
  for (const c of campaigns) {
    if (c.status === "scoping") continue;
    const selected = selectedCandidates(c);
    const unread = selected.filter((x) => x.status === "replied" && !x.conversation?.replyRead);
    const toReview = selected.filter((x) => x.status === "draft_ready" && x.draft && !x.draft.reviewed);
    const title = c.title ?? "Sans titre";
    if (unread.length) {
      replies += unread.length;
      items.push({
        count: unread.length,
        label: unread.length > 1 ? "Réponses à lire" : "Réponse à lire",
        context: unread.length === 1 ? `${title} · ${unread[0].name}` : title,
        to: `/campagnes/${c.id}/messages/${unread[0].id}`,
      });
    }
    if (toReview.length) {
      drafts += toReview.length;
      items.push({
        count: toReview.length,
        label: toReview.length > 1 ? "Brouillons à relire" : "Brouillon à relire",
        context: title,
        to: `/campagnes/${c.id}/approche/${toReview[0].id}`,
      });
    }
  }
  return { replies, drafts, items };
}
