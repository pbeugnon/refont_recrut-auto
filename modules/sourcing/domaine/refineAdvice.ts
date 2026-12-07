import { fieldText, funnelOf } from "../../../packages/socle/domaine/data/campaign";
import { FIELDS, FIELD_BY_KEY, type FieldKey } from "../../../packages/socle/domaine/data/fields";
import type { AdviceChart, Campaign, PortraitChange, RefineAdvice, RefineSuggestion } from "../../../packages/socle/domaine/data/types";
import type { FilterKey, FilterLine, FiltersRequest, FiltersResponse } from "./base/types";
import { formatNumber, joinFr } from "../../../packages/socle/domaine/transverse/text";

// Speedway 03b « Affiner la recherche » : talking about the filters of a launched campaign with the
// assistant (« je n’ai pas assez de résultats », « quel filtre est le plus restrictif ? »). The
// filters are counted in the base (POST /api/base/filtres); Groq answers from those numbers
// (server/conseil.ts) and, when it is resting or off the numbers, the answer is written here from
// the same numbers. The assistant may suggest one wider filter; the recruiter sees its effect and
// confirms it with « Mettre à jour la recherche », as for any other change (REC-214).

/** The field of the fiche behind each filter of the base. */
const FIELD_OF: Record<Exclude<FilterKey, "profile">, FieldKey> = {
  experience: "seniority",
  location: "location",
  skills: "skills",
  languages: "languages",
  sectors: "sectors",
  contract: "contract",
};

// ---------- The campaign as filters ----------

/** « 5 à 10 ans », « 8 à 20 ans et plus », « 5 ans minimum », « au moins 8 ans ». */
export function readYears(text: string | undefined): { min: number; max: number } | undefined {
  if (!text) return undefined;
  const range = text.match(/(\d{1,2})\s*(?:à|-|–)\s*(\d{1,2})/);
  if (range) {
    const min = Number(range[1]);
    const max = /et plus/i.test(text) ? 20 : Math.min(20, Number(range[2]));
    return min <= max ? { min, max } : undefined;
  }
  const atLeast = text.match(/(?:au moins|minimum|plus de)\s*(\d{1,2})|(\d{1,2})\s*ans?\s*(?:minimum|et plus|au moins)/i);
  if (atLeast) return { min: Number(atLeast[1] ?? atLeast[2]), max: 20 };
  const one = text.match(/(\d{1,2})\s*ans?/);
  return one ? { min: Number(one[1]), max: 20 } : undefined;
}

const FILLER = /\b(?:indispensables?|obligatoires?|c[’']est un plus|un plus|appréciée?s?|souhaitée?s?|idéalement|exigée?s?)\b/giu;

/** « Python et SQL indispensables, dbt c’est un plus » → Python, SQL, dbt. */
function split(text: string | undefined): string[] {
  return (text ?? "")
    .replace(FILLER, "")
    .split(/[,;/]|\bet\b|\bou\b/)
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 40);
}

/** The filters of a campaign as they stand (fields as typed, targets of the need). */
export function filtersRequestOf(c: Campaign): FiltersRequest | null {
  const skillsField = fieldText(c, "skills");
  const added = c.additions.filter((a) => a.key === "skills").map((a) => a.value);
  const fromNeed = (c.need?.targets ?? []).filter((t) => t.query && t.query.roles.length);
  const targets: FiltersRequest["targets"] = fromNeed.length
    ? fromNeed.map((t) => {
        // The skills removed from the fiche no longer filter; the ones added while refining do.
        const skills = skillsField ? [...new Set([...(t.query!.skills ?? []), ...(t.checked ? added : [])])] : [];
        return { id: t.id, title: t.title, roles: t.query!.roles, ...(skills.length ? { skills } : {}), checked: t.checked };
      })
    : c.title
      ? [
          {
            id: "poste",
            title: c.title.split(" · ")[0],
            roles: [c.title.split(" · ")[0]],
            ...(skillsField ? { skills: split(skillsField) } : {}),
            checked: true,
          },
        ]
      : [];
  if (!targets.length) return null;
  const experience = readYears(fieldText(c, "seniority")) ?? (c.need?.experience ? { min: c.need.experience.min, max: c.need.experience.max } : undefined);
  const text = (k: FieldKey) => fieldText(c, k) || undefined;
  return {
    targets,
    ...(experience ? { experience } : {}),
    ...(text("location") ? { location: text("location") } : {}),
    ...(text("languages") ? { languages: text("languages") } : {}),
    ...(text("sectors") ? { sectors: text("sectors") } : {}),
    ...(text("contract") ? { contract: text("contract") } : {}),
  };
}

// ---------- Reading the numbers ----------

const CHANGE = /^\s*(?:ra?joute|ajoute|inclus|intègre|retire|enlève|supprime|oublie|remplace|change|plutôt|finalement)/iu;
const ADVICE =
  /\?|pas assez|trop peu|peu de (?:résultats|profils|candidats)|plus de (?:résultats|profils|candidats)|ouvrir|élargi|restricti|bloqu|frein|filtre|conseil|recommand|que faire|comment/iu;

/** A question about the filters rather than a change to make (« ajoute Snowflake »). */
export function isAdviceQuestion(text: string): boolean {
  return !CHANGE.test(text) && ADVICE.test(text);
}

const n = formatNumber;

/** Filters the base applies, with what removing each one adds, most restrictive first. */
export function byRestriction(data: FiltersResponse): (FilterLine & { gain: number })[] {
  return data.lines
    .filter((l) => l.applied && l.without !== undefined)
    .map((l) => ({ ...l, gain: l.without! - data.total }))
    .sort((a, b) => b.gain - a.gain);
}

/** Wider versions of the filters, the one bringing the most first (widening before removing, at equal gain). */
export function byOpening(data: FiltersResponse): (FilterLine & { gain: number })[] {
  return data.lines
    .filter((l) => l.applied && l.relax)
    .map((l) => ({ ...l, gain: l.relax!.total - data.total }))
    .filter((l) => l.gain > 0)
    .sort((a, b) => b.gain - a.gain || (a.relax!.kind === "replace" ? -1 : 1));
}

const pairLabel = (data: FiltersResponse, keys: [FilterKey, FilterKey]) => keys.map((k) => data.lines.find((l) => l.key === k)?.label ?? k);

/** The filters written for Groq: every number it may quote. */
export function sheetOf(data: FiltersResponse): string {
  const out = [`Profils de la base qui passent tous les filtres aujourd’hui : ${n(data.total)}`];
  for (const l of data.lines) {
    if (l.key === "profile") {
      out.push(`${l.label} « ${l.value} » : ${n(data.roles)} profils de la base occupent ce poste, avant les autres filtres`);
      continue;
    }
    if (!l.applied) {
      out.push(`${l.label} « ${l.value} » [${l.key}] : ne filtre pas (${l.read})`);
      continue;
    }
    const parts = [`${l.label} « ${l.value} » [${l.key}], lu comme ${l.read}`];
    if (l.without !== undefined) parts.push(`sans ce filtre, de ${n(data.total)} à ${n(l.without)} profils (+${n(l.without - data.total)})`);
    if (l.relax)
      parts.push(`${l.relax.kind === "replace" ? `élargi à « ${l.relax.label} »` : l.relax.label}, de ${n(data.total)} à ${n(l.relax.total)} profils (+${n(l.relax.total - data.total)})`);
    out.push(parts.join(" ; "));
  }
  for (const p of data.pairs ?? []) {
    const [a, b] = pairLabel(data, p.keys);
    out.push(`Sans ${a.toLocaleLowerCase("fr")} ni ${b.toLocaleLowerCase("fr")} : de ${n(data.total)} à ${n(p.without)} profils (+${n(p.without - data.total)})`);
  }
  for (const p of data.planB) out.push(`Profil plan B non coché « ${p.title} » : en le cochant aussi, de ${n(data.total)} à ${n(p.total)} profils (+${n(p.total - data.total)})`);
  const restrictive = byRestriction(data).filter((l) => l.gain > 0);
  if (restrictive.length) out.push(`Filtres du plus au moins restrictif : ${restrictive.map((l) => `${l.label} [${l.key}] +${n(l.gain)}`).join(", ")}`);
  const opening = byOpening(data);
  if (opening.length)
    out.push(`Élargissements, du plus au moins utile : ${opening.map((l) => `${l.label} [${l.key}] → « ${l.relax!.label} » +${n(l.gain)}`).join(", ")}`);
  return out.join("\n");
}

const STATE: Record<string, string> = { deduced: " (déduit, à confirmer)", any: " (peu importe)", toCheck: " (à vérifier avec le client)" };

/** What the campaign is about, for the assistant to argue: the mission, the target profiles, the criteria, the list. */
export function contextOf(c: Campaign): string {
  const out: string[] = [];
  const need = c.need;
  if (need) {
    if (need.client) out.push(`Client : ${need.client}`);
    if (need.summary || need.headline) out.push(`Mission : ${need.summary || need.headline}`);
    for (const l of need.lines.filter((x) => x.provenance === "said" || x.provenance === "deduced").slice(0, 14))
      out.push(`${l.label} : ${l.value}${l.provenance === "deduced" ? " (déduit)" : ""}`);
    if (need.tasks.length) out.push(`À faire : ${need.tasks.slice(0, 5).join(" ; ")}`);
    if (need.budget) out.push(`Budget : ${need.budget.min} à ${need.budget.max}${need.budget.note ? ` (${need.budget.note})` : ""}`);
    for (const t of need.targets.slice(0, 6))
      out.push(`${t.checked ? "Profil cible coché" : "Profil plan B non coché"} « ${t.title} » : ${t.pitch}${t.risk ? ` ${t.risk}` : ""}`);
    const common = need.common.map((x) => `${x.text}${x.kind === "appreciated" ? " (apprécié)" : x.kind === "toClarify" ? " (à préciser)" : " (requis)"}`);
    if (common.length) out.push(`Commun aux profils : ${common.join(", ")}`);
    for (const x of need.criteria?.items ?? []) out.push(`Critère ${FIELD_BY_KEY[x.key].label} : ${x.value}${STATE[x.state] ?? ""}`);
  }
  if (!need?.criteria?.items.length) {
    for (const f of FIELDS) {
      const v = fieldText(c, f.key);
      if (v) out.push(`Critère ${f.label} : ${v}`);
    }
  }
  const f = funnelOf(c);
  out.push(`Liste du projet : ${f.aPlayers} A Players (au moins 95 % de correspondance), ${f.approached} approchés, ${f.replies} réponses`);
  return out.join("\n");
}

/** The chart under an answer: what each filter removes, from the counts of the base. */
export function chartOf(data: FiltersResponse): AdviceChart {
  return {
    total: data.total,
    bars: byRestriction(data).map((l) => ({ key: l.key, label: l.label, value: l.value, without: l.without! })),
  };
}

/** The change behind a suggestion, as the refine flow applies it. */
export function suggestionFor(c: Campaign, data: FiltersResponse, key: FilterKey): RefineSuggestion | undefined {
  if (key === "profile") return undefined;
  const line = data.lines.find((l) => l.key === key);
  if (!line?.relax || line.relax.total <= data.total) return undefined;
  const field = FIELD_OF[key];
  const previous = fieldText(c, field);
  const change: PortraitChange =
    line.relax.kind === "replace"
      ? { key: field, kind: "replace", value: line.relax.value, previous }
      : { key: field, kind: "remove", value: c.fields[field] ?? previous ?? line.value, previous };
  return { change, label: line.relax.label, filter: line.label, base: data.total, total: line.relax.total };
}

/** « la localisation », « l’expérience »: a filter inside a sentence. */
const THE: Record<FilterKey, string> = {
  profile: "le profil cible",
  experience: "l’expérience",
  location: "la localisation",
  skills: "les compétences",
  languages: "les langues",
  sectors: "le secteur",
  contract: "le type de contrat",
};

const capital = (t: string) => t.charAt(0).toLocaleUpperCase("fr") + t.slice(1);

const ASKS_CHART = /graphi|visuel|schéma|diagramme|courbe|histogramme|camembert|chart/iu;
const ASKS_OTHERS = /autres|le reste|tous les filtres|chaque filtre|détail|en entier|la suite/iu;
const ASKS_WHICH = /restricti|bloqu|frein|quel (?:filtre|critère)|lequel|limit/iu;
const WANTS_MORE = /pas assez|trop peu|peu de|plus de|ouvrir|élargi|que faire|comment|conseil/iu;

/** The answer written from the numbers alone (Groq resting, off the numbers, or no key). */
export function localAdvice(question: string, data: FiltersResponse): { text: string; suggest?: FilterKey; chart?: boolean } {
  const restrictive = byRestriction(data);
  const opening = byOpening(data);
  const idle = data.lines.filter((l) => !l.applied && l.key !== "profile");
  const top = restrictive[0];

  if (ASKS_CHART.test(question)) {
    const text = top && top.gain > 0
      ? `Voici ce que retire chaque filtre : chaque barre montre combien de profils de la base passeraient sans lui, contre ${n(data.total)} aujourd’hui. ${capital(THE[top.key])} se détache nettement.`
      : `Voici ce que retire chaque filtre : aucun ne pèse vraiment, les ${n(data.total)} profils sont tous ceux du poste.`;
    return { text, chart: true };
  }

  if (ASKS_OTHERS.test(question)) {
    const rest = restrictive.slice(1).filter((l) => l.gain > 0);
    const text = rest.length
      ? `${capital(joinFr(rest.map((l) => `${THE[l.key]} « ${l.value} » vous ferait passer de ${n(data.total)} à ${n(l.without!)}`)))}.`
      : "Les autres filtres ne retirent presque personne : l’essentiel se joue sur le premier.";
    const quiet = idle.length ? ` ${capital(joinFr(idle.map((l) => `${THE[l.key]} « ${l.value} »`)))} ne ${idle.length > 1 ? "filtrent" : "filtre"} rien dans la base.` : "";
    return { text: text + quiet };
  }

  const which = (() => {
    if (!top || top.gain <= 0) return `Aucun filtre ne retire à lui seul des profils : les ${n(data.total)} profils de la base qui passent sont tous ceux du poste.`;
    const next = restrictive.slice(1, 3).filter((l) => l.gain > 0);
    return [
      `Le filtre le plus restrictif est ${THE[top.key]} « ${top.value} » : sans lui, vous passeriez de ${n(data.total)} à ${n(top.without!)} profils dans la base.`,
      next.length ? `Viennent ensuite ${joinFr(next.map((l) => `${THE[l.key]} (+${n(l.gain)})`))}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  })();

  const more = (() => {
    const best = opening[0];
    const planB = [...data.planB].sort((a, b) => b.total - a.total)[0];
    const out: string[] = [];
    if (best) {
      out.push(
        best.relax!.kind === "replace"
          ? `Le levier le plus fort : passer ${THE[best.key]} à « ${best.relax!.label} », soit de ${n(data.total)} à ${n(best.relax!.total)} profils.`
          : `Le levier le plus fort : ne plus filtrer sur ${THE[best.key]} (${best.relax!.label.toLocaleLowerCase("fr")}), soit de ${n(data.total)} à ${n(best.relax!.total)} profils.`,
      );
      const second = opening[1];
      if (second)
        out.push(
          `Sinon, ${second.relax!.kind === "replace" ? `passer ${THE[second.key]} à « ${second.relax!.label} »` : `ne plus filtrer sur ${THE[second.key]}`} donnerait ${n(second.relax!.total)} profils.`,
        );
    } else {
      out.push("Même élargis un par un, vos filtres n’ajoutent personne : c’est le poste lui-même qui est rare dans la base.");
    }
    if (planB && planB.total > data.total) out.push(`Vous pouvez aussi cocher le profil « ${planB.title} » : ${n(planB.total)} profils.`);
    return out.join(" ");
  })();

  const asksWhich = ASKS_WHICH.test(question);
  const wantsMore = WANTS_MORE.test(question);
  if (asksWhich && !wantsMore) return { text: which, suggest: top?.relax && top.gain > 0 ? top.key : undefined };
  if (wantsMore && !asksWhich) return { text: `Aujourd’hui, ${n(data.total)} profils de la base passent tous vos filtres. ${more}`, suggest: opening[0]?.key };
  return { text: `${which}\n\n${more}`, suggest: opening[0]?.key };
}

// ---------- Asking Groq ----------

export interface AdviceTurn {
  role: "user" | "assistant";
  text: string;
}

const WAIT_MS = 16_000;

function inAbout(seconds: number): string {
  return seconds < 90 ? "dans une minute environ" : `dans ${Math.round(seconds / 60)} minutes environ`;
}

/** The assistant's answer about the filters: Groq when it answers within the numbers, else the numbers alone. */
export async function askAdvice(c: Campaign, question: string, data: FiltersResponse, history: AdviceTurn[]): Promise<RefineAdvice> {
  const open = data.lines.filter((l) => l.applied && l.relax && l.relax.total > data.total).map((l) => l.key);
  const asksChart = ASKS_CHART.test(question);
  const local = (note?: string): RefineAdvice => {
    const { text, suggest, chart } = localAdvice(question, data);
    const suggestion = suggest ? suggestionFor(c, data, suggest) : undefined;
    return { text, source: "local", ...(suggestion ? { suggestion } : {}), ...(chart ? { chart: chartOf(data) } : {}), ...(note ? { note } : {}) };
  };
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), WAIT_MS);
  try {
    const res = await fetch("/api/scoping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: giveUp.signal,
      body: JSON.stringify({ mode: "filtres", question, title: c.title ?? "", context: contextOf(c), sheet: sheetOf(data), open, history: history.slice(-8) }),
    });
    if (res.status === 429) {
      const body = (await res.json().catch(() => ({}))) as { retryAfter?: number };
      return local(`L’assistant en ligne a atteint son quota gratuit : réponse écrite à partir des chiffres de la base. Il revient ${inAbout(body.retryAfter ?? 60)}.`);
    }
    if (!res.ok) return local();
    const { reply, suggest, chart } = (await res.json()) as { reply: string; suggest: FilterKey | null; chart?: boolean };
    const suggestion = suggest ? suggestionFor(c, data, suggest) : undefined;
    return { text: reply, source: "groq", ...(suggestion ? { suggestion } : {}), ...(chart || asksChart ? { chart: chartOf(data) } : {}) };
  } catch {
    return local();
  } finally {
    clearTimeout(timer);
  }
}
