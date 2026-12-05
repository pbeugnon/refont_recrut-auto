// A job posting given as the first message (01·0 « Partir d’une fiche de poste »): summarised into
// the lines of the need, with the recruiter's words kept as written (REC-212). The assistant then
// challenges the mission directly when the posting says it.

import type { Ctx, LineDraft } from "./types";
import { line } from "./domains/shared";
import { cap, clean, joinFr, norm } from "./text";

/** A long first message, or one laid out in lines, reads as a posting rather than a sentence. */
export function looksLikePosting(text: string): boolean {
  const words = text.trim().split(/\s+/).length;
  const lines = text.split(/\n/).filter((l) => l.trim()).length;
  return words >= 90 || (lines >= 5 && words >= 40);
}

const HEADING = /^(?:#+\s*)?(missions?|vos missions|responsabilit\p{L}*|le poste|poste|profil(?: recherch\p{L}*)?|votre profil|comp[ée]tences|qualifications|conditions|avantages|l['’]entreprise|qui sommes-nous|contexte|description)\s*:?\s*$/iu;
const BULLET = /^\s*(?:[-•*·▪–]|\d+[.)])\s+/u;
const MISSION_VERBS =
  /\b(piloter|pilotera|mener|mènera|accompagner|accompagnera|d[ée]velopper|d[ée]veloppera|concevoir|concevra|assurer|assurera|prendre en charge|g[ée]rer|g[ée]rera|structurer|structurera|participer|participera|encadrer|encadrera|animer|animera|construire|construira|d[ée]ployer|d[ée]ploiera|migrer|livrer|ouvrir|ouvrira|reprendre|optimiser|fiabiliser|mettre en place|rattach[ée]e?)\b/iu;

/** At most `max` characters, cut at a word, without a dangling punctuation. */
function shorten(s: string, max = 140): string {
  const t = clean(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${clean(cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)))}…`;
}

function plainLines(text: string): string[] {
  return text
    .split(/\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** « (H/F) », « - F/H/X »: the legal mention of a posting, not part of the trade. */
const GENDER_MARK = /\s*[-–—]?\s*\(?\b[HFX]\s*\/\s*[HFX](?:\s*\/\s*[HFX])?\b\)?/giu;

/** The title of the posting: its first line when it is short and not a sentence. */
export function postingTitle(text: string): string | undefined {
  const first = plainLines(text)[0];
  if (!first || HEADING.test(first)) return undefined;
  const t = clean(first.replace(/^(?:#+\s*|intitul[ée](?:\s+du\s+poste)?\s*:\s*|poste\s*:\s*|offre\s*:\s*)/iu, "").replace(GENDER_MARK, ""));
  if (!t || t.split(" ").length > 9 || /[.!?]$/.test(first.trim())) return undefined;
  return t;
}

/** The bullets under « Missions » (or the first bullets of the posting): what the person will do. */
export function postingTasks(text: string): string[] {
  const lines = plainLines(text);
  const out: string[] = [];
  let inMissions = false;
  for (const l of lines) {
    if (HEADING.test(l)) {
      inMissions = /mission|responsabilit|le poste|description/i.test(norm(l));
      continue;
    }
    if (inMissions && BULLET.test(l)) out.push(cap(shorten(l.replace(BULLET, ""), 110)));
    if (out.length >= 3) break;
  }
  if (out.length) return out;
  return lines
    .filter((l) => BULLET.test(l) && MISSION_VERBS.test(l))
    .slice(0, 3)
    .map((l) => cap(shorten(l.replace(BULLET, ""), 110)));
}

const MISSION_LABEL = /^(?:missions?|objet|objectif|contexte|description|le poste)\s*:\s*/iu;

/** The sentence that says the mission, as written. */
export function postingMission(text: string): string | undefined {
  const sentences = text
    .replace(/\n+/g, " \n ")
    .split(/(?<=[.!?;])\s+|\s\n\s/)
    .map((s) => s.trim())
    .filter((s) => s && !HEADING.test(s) && !BULLET.test(s));
  const found = sentences.find((s) => MISSION_VERBS.test(s) && s.split(" ").length >= 5);
  // « Mission : piloter la refonte… »: the label is not part of the mission.
  return found ? cap(shorten(found.replace(MISSION_LABEL, ""))) : undefined;
}

/** The lines of a posting: title, client, mission, tools, languages and conditions. */
export function postingLines(ctx: Ctx, text: string): LineDraft[] {
  const out: LineDraft[] = [];
  const title = postingTitle(text) ?? (ctx.requested ? cap(ctx.requested.title) : undefined);
  if (title) out.push(line("poste", "Poste", title, "said"));
  const mission = postingMission(text);
  if (mission) out.push(line("objet", "Objet", mission, "said"));
  if (ctx.client) out.push(line("client", "Client", ctx.client.value, "said"));
  if (ctx.team) out.push(line("equipe", "Équipe en place", ctx.team.value, "said"));
  if (ctx.tech.length) out.push(line("outils", "Outils", joinFr(ctx.tech.slice(0, 6)), "said"));
  if (ctx.languages.length) out.push(line("langues", "Langues", joinFr(ctx.languages), "said"));
  for (const c of ctx.conditions) out.push(line(c.key, c.label, c.value, "said", "conditions"));
  return out;
}
