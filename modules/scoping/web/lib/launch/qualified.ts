import { FIT_LABEL, checkedTargets, experienceLabel, needLine, rankOrdinal, type CommonPoint, type Need, type NeedLine, type TargetProfile } from "../../../domaine/data/need";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { stripMarks } from "../marks";

// Speedway 01b « Le besoin qualifié (avant lancement) »: what the screen reads from the need.
// A need written in the conversation (01) comes with its tasks, evolution, common points and
// cards; a need filled from a meeting (01e) or by another assistant may lack some of them: the
// screen then derives them from the need's own words, or hides the section (never an empty box).

const understood = (l: NeedLine) => l.provenance === "said" || l.provenance === "deduced";

function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);
}

/** « Mission migration cloud », else the campaign title, else « Sans titre ». */
export function needName(campaign: Campaign): string {
  const name = campaign.need?.name?.trim() || campaign.title?.trim();
  return name ? capitalize(name) : "Sans titre";
}

/** « 3 profils cibles », « 1 profil cible ». */
export function targetsLabel(n: number): string {
  return n > 1 ? `${n} profils cibles` : `${n} profil cible`;
}

/**
 * « au lieu d’un PO » when the first change of the need starts from the title asked at first
 * (« Un PO », « Une directrice financière », « Un·e Responsable data »); undefined otherwise.
 */
export function insteadOf(need: Need): string | undefined {
  const from = need.evolution[0]?.from;
  if (!from) return undefined;
  const plain = stripMarks(from)
    .replace(/^[\s«“"‹]+|[\s»”"›.!]+$/gu, "")
    .trim();
  const m = plain.match(/^(un·e|une|un)\s+(.+)$/iu);
  if (!m || m[2].split(/\s+/).length > 6) return undefined;
  return `au lieu d’${m[1].toLocaleLowerCase("fr")} ${m[2]}`;
}

/** « Mission migration cloud : 3 profils cibles au lieu d’un PO ». */
export function qualifiedTitle(campaign: Campaign): string {
  const need = campaign.need;
  const n = need ? checkedTargets(need).length : 0;
  const instead = need ? insteadOf(need) : undefined;
  return `${needName(campaign)} : ${targetsLabel(n)}${instead ? ` ${instead}` : ""}`;
}

/** « **3 profils** capables de… »: the row of the evolution that counts the target profiles. */
const COUNTED_ROW = /^\*\*\d+ profils?\*\*/u;

/**
 * « Comment le besoin a évolué ». The assistant wrote « **3 profils** capables de… » for the targets
 * checked at that exchange; the recruiter may have checked or unchecked some since, so that row
 * always counts the targets checked now (01b's title, « Commun aux N profils » and the launch do
 * too), and goes away when none is.
 */
export function evolutionOf(need: Need): { from: string; to: string }[] {
  const n = checkedTargets(need).length;
  return need.evolution.flatMap((step) => {
    if (!COUNTED_ROW.test(step.to)) return [step];
    if (n === 0) return [];
    const rest = step.to.replace(COUNTED_ROW, "");
    const agreed = n > 1 ? rest.replace(/\bcapable\b/u, "capables") : rest.replace(/\bcapables\b/u, "capable");
    return [{ from: step.from, to: `**${n} profil${n > 1 ? "s" : ""}**${agreed}` }];
  });
}

/** « Ce que la personne devra faire »: the tasks of the need, else what the mission and the gap say. */
export function tasksOf(need: Need): string[] {
  if (need.tasks.length) return need.tasks;
  return ["objet", "manque"]
    .map((key) => needLine(need, key))
    .filter((l): l is NeedLine => !!l && understood(l) && !!l.value.trim())
    .map((l) => l.value);
}

/**
 * « Commun aux N profils »: the common points of the need, else the non-negotiable point and the
 * technologies understood (required), then what is still unclear (« Durée et lieu à préciser »).
 */
export function commonOf(need: Need): CommonPoint[] {
  if (need.common.length) return need.common;
  const out: CommonPoint[] = [];
  const must = needLine(need, "nonNegociable");
  if (must && understood(must) && must.value.trim()) out.push({ text: must.value });
  for (const l of need.lines) if (l.key.startsWith("tech:") && understood(l)) out.push({ text: l.label });
  for (const l of need.lines) {
    if (l.key === "objet") continue;
    if (l.provenance === "unclear" || l.provenance === "asking") out.push({ text: `${l.label} à préciser`, kind: "toClarify" });
  }
  return out;
}

/** The text of a common point as shown: an appreciated or unclear point always says so in words. */
export function commonText(point: CommonPoint): string {
  if (point.kind === "appreciated" && !/appr[ée]ci[ée]/iu.test(point.text)) return `${point.text} · apprécié`;
  if (point.kind === "toClarify" && !/pr[ée]ciser|clarifier|[ée]claircir/iu.test(point.text)) return `${point.text} · à préciser`;
  return point.text;
}

export interface TargetCardView {
  experience?: string;
  mustKnow?: string;
  caveat?: { label: string; text: string };
  /** « 1er choix · très adapté ». */
  rankLabel: string;
}

/**
 * « 2ᵉ choix · très adapté, rare ». The assistant wrote its label for the order of the last exchange;
 * the recruiter may have unchecked a target since, so the ordinal always follows the current rank.
 */
function rankLabelOf(target: TargetProfile, rank: number): string {
  const stored = target.card?.rankLabel;
  if (stored && /^\S+ choix\b/u.test(stored)) return stored.replace(/^\S+ choix/u, `${rankOrdinal(rank)} choix`);
  return `${rankOrdinal(rank)} choix · ${FIT_LABEL[target.fit].toLocaleLowerCase("fr")}${target.budgetNote ? `, ${target.budgetNote}` : ""}`;
}

/**
 * The 01b card of a target: as written by the assistant, else derived from its experience and its
 * risk. Never « Doit savoir » from the pitch: the pitch describes the profile (« Le titre demandé au
 * départ. »), it is not something the person must know.
 */
export function cardOf(target: TargetProfile, rank: number, need: Need): TargetCardView {
  if (target.card) return { ...target.card, rankLabel: rankLabelOf(target, rank) };
  const risk = target.risk.replace(/^risques?\s*:\s*/iu, "").trim();
  const range = experienceLabel(need.experience);
  return {
    experience: target.minYears ? `${target.minYears} ans et plus` : range,
    caveat: risk ? { label: "Point de vigilance", text: capitalize(risk) } : undefined,
    rankLabel: rankLabelOf(target, rank),
  };
}

/** The plan B the recruiter left unchecked (footnote « Le plan B, … peut être ajouté plus tard »). */
export function planBOf(need: Need): TargetProfile | undefined {
  return need.targets.find((t) => !t.checked && t.tag?.kind === "planB");
}

/** Where « Revenir à la conversation » leads: the meeting sheet (01e) for a need filled from a meeting. */
export function conversationPath(campaign: Campaign): string {
  const need = campaign.need;
  const fromMeeting = !!campaign.meeting || !!need?.meetingId || need?.origin === "meeting";
  return fromMeeting ? `/campagnes/${campaign.id}/reunion/fiche` : `/campagnes/${campaign.id}/cadrage`;
}

/** « Puis environ 315 profils à analyser sur LinkedIn »: counted, else the need's figure, else the market of the checked targets. */
export function linkedinOf(need: Need, counted: number | undefined): number {
  return counted ?? need.linkedin ?? checkedTargets(need).reduce((n, t) => n + t.total, 0);
}
