import { A_PLAYER_THRESHOLD, fieldText } from "../../../../packages/socle/domaine/data/campaign";
import { checkedTargets, type Need, type TargetProfile } from "../../../scoping/domaine/data/need";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import type { SearchRequest, SearchResponse, SearchResult } from "../base/types";
import { makeCandidate, type CandidateContext } from "../../../scoring/domaine/candidates";
import { NO_FILTERS, entryKey, skillsInText, type BaseEntry, type Criterion } from "../transverse/search";
import { fold, joinFr, wordIndex } from "../../../../packages/socle/domaine/transverse/text";

// Speedway · after 01b « Lancer la recherche »: « La base est analysée en premier : ces N profils
// sont classés dès le lancement ». The profiles of the Speedway base (POST /api/base/profils) that
// hold a checked target are matched like the count of 01b (role, one of the target's skills,
// years of the range), scored against the need, and only the A Players (≥ 95 %) join the campaign,
// best first. LinkedIn comes next: its finds are simulated (lib/candidates.ts).

const LANGUAGES = ["anglais", "allemand", "espagnol", "italien", "néerlandais", "portugais", "chinois", "arabe"];

/** Roles a target looks for in the base; without a query, its title. */
export function targetRoles(t: TargetProfile): string[] {
  return t.query?.roles.length ? t.query.roles : [t.title];
}

/** Skills every profile needs: the technologies understood and the skills named by the required common points. */
export function needSkills(need: Need): string[] {
  const tech = need.lines.filter((l) => l.key.startsWith("tech:") && (l.provenance === "said" || l.provenance === "deduced")).map((l) => l.label);
  const common = need.common.filter((c) => !c.kind).flatMap((c) => skillsInText(c.text));
  const out: string[] = [];
  for (const s of [...tech, ...common]) if (!out.some((o) => fold(o) === fold(s))) out.push(s);
  return out;
}

/** Languages a required common point asks for (« Anglais professionnel » → anglais), folded. */
function needLanguages(need: Need): string[] {
  const texts = need.common.filter((c) => !c.kind).map((c) => fold(c.text));
  return LANGUAGES.filter((l) => texts.some((t) => wordIndex(t, fold(l)) >= 0)).map(fold);
}

/** « Secteur banque · apprécié » → « banque ». */
function needSector(need: Need): string | undefined {
  const point = need.common.find((c) => c.kind !== "toClarify" && /^secteur\s/iu.test(c.text));
  return point?.text.replace(/^secteur\s+/iu, "").replace(/\s*·.*$/u, "").trim() || undefined;
}

function sectorMatches(sector: string, wanted: string): boolean {
  const a = fold(sector);
  const b = fold(wanted);
  return !!a && !!b && (a.includes(b) || b.includes(a));
}

function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);
}

/** « anglais courant », « notions d’anglais ». */
function languageText(name: string, level: string): string {
  const lang = name.toLocaleLowerCase("fr");
  if (/notions/iu.test(level)) return `notions d’${lang}`;
  if (/capacit/iu.test(level)) return `${lang} professionnel`;
  return `${lang} ${level}`.trim();
}

/** A spoken language that answers the need (notions do not). */
function speaks(e: BaseEntry, lang: string): { name: string; level: string } | undefined {
  return e.languages.find((l) => fold(l.name) === lang && !/notions/iu.test(l.level));
}

interface Context {
  skills: string[];
  languages: string[];
  sector?: string;
  min: number;
  max: number;
}

/** « Pourquoi ce profil »: what of the need the profile shows; the base's own summary otherwise. */
function whyOf(e: BaseEntry, t: TargetProfile, ctx: Context): string {
  const wanted = [...ctx.skills, ...(t.query?.skills ?? [])];
  const skills = e.skills.filter((s) => wanted.some((w) => fold(w) === fold(s))).slice(0, 3);
  const sector = ctx.sector && sectorMatches(e.sector, ctx.sector) ? `secteur ${e.sector.toLocaleLowerCase("fr")}` : "";
  const spoken = ctx.languages.map((l) => speaks(e, l)).find(Boolean);
  const head = [skills.length ? joinFr(skills) : "", sector].filter(Boolean).join(", ");
  const tail = spoken ? languageText(spoken.name, spoken.level) : "";
  const why = capitalize([head, tail].filter(Boolean).join(" ; ") || e.candidate.why);
  // The role does not say which target the person answers (« Product Owner » for « PO technique, profil architecte »).
  return wordIndex(fold(e.candidate.role), fold(t.title)) >= 0 ? why : `${t.title} · ${why}`;
}

/** Adequacy to the need, in percent. Below 95 the profile is read but is not an A Player. */
function qualityOf(e: BaseEntry, t: TargetProfile, ctx: Context): number {
  const owned = ctx.skills.filter((s) => e.skills.some((x) => fold(x) === fold(s))).length;
  // A required skill nobody can see on the profile: not an A Player.
  if (ctx.skills.length && owned === 0) return 90;
  const coverage = ctx.skills.length ? owned / ctx.skills.length : 1;
  let m = 95 + (coverage >= 1 ? 2 : coverage >= 0.5 ? 1 : 0) + (t.fit >= 4 ? 1 : 0);
  if (ctx.sector && sectorMatches(e.sector, ctx.sector)) m += 1;
  if (ctx.languages.some((l) => !speaks(e, l))) m -= 3;
  if (t.minYears && e.candidate.years < t.minYears) m -= 3;
  return Math.min(99, m);
}

async function postSearch(request: SearchRequest, signal?: AbortSignal): Promise<SearchResponse> {
  const res = await fetch("/api/base/profils", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  // A static host answers index.html: not the base.
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw new Error(`${res.status}`);
  return (await res.json()) as SearchResponse;
}

interface Found {
  result: SearchResult;
  target: TargetProfile;
  /** Position of the target among the checked ones (0 = first choice). */
  rank: number;
  /** Adequacy to the need (qualityOf). */
  quality: number;
  speaks: boolean;
}

/** Shares of `cap` proportional to `sizes`, at least one for every non-empty group, never above its size. */
function allocate(cap: number, sizes: number[]): number[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  if (!total || cap <= 0) return sizes.map(() => 0);
  const shares = sizes.map((n) => (n ? Math.min(n, Math.max(1, Math.round((cap * n) / total))) : 0));
  let sum = shares.reduce((a, b) => a + b, 0);
  while (sum > cap) {
    let i = -1;
    shares.forEach((s, j) => {
      if (s > 1 && (i < 0 || s > shares[i])) i = j;
    });
    if (i < 0) break;
    shares[i]--;
    sum--;
  }
  while (sum < cap) {
    let i = -1;
    shares.forEach((s, j) => {
      if (s < sizes[j] && (i < 0 || sizes[j] - s > sizes[i] - shares[i])) i = j;
    });
    if (i < 0) break;
    shares[i]++;
    sum++;
  }
  return shares;
}

const better = (a: Found, b: Found) =>
  b.quality - a.quality ||
  a.rank - b.rank ||
  Number(b.speaks) - Number(a.speaks) ||
  b.result.score - a.result.score ||
  b.result.entry.readOn - a.result.entry.readOn ||
  a.result.entry.candidate.name.localeCompare(b.result.entry.candidate.name, "fr");

export interface BaseHarvest {
  /** A Players of the base for this campaign, best first (ids `<campaign>--<profile>`). */
  aPlayers: Candidate[];
  /** Distinct profiles of the base holding a checked target (what 01b counts). */
  matching: number;
}

/**
 * The A Players of the base for a need-based campaign. `planned`: the number of profiles 01b showed
 * (useNeedCounts), which sets how many of them can reach 95 %: roughly three times its square root,
 * 40 at most, as the campaigns of the base (8 to 70 A Players).
 */
export async function harvestBase(campaign: Campaign, planned: number | undefined, signal?: AbortSignal): Promise<BaseHarvest> {
  const need = campaign.need;
  const targets = need ? checkedTargets(need) : [];
  if (!need || !targets.length) return { aPlayers: [], matching: 0 };

  const range = need.experience;
  const ctx: Context = {
    skills: needSkills(need),
    languages: needLanguages(need),
    sector: needSector(need),
    min: range?.min ?? 0,
    max: range && range.max < 20 ? range.max : Infinity,
  };
  const seniority: Criterion[] = range
    ? [{ key: "seniority", label: "Séniorité", value: range.max >= 20 ? `${range.min} ans et plus` : `${range.min} à ${range.max} ans` }]
    : [];

  // One request per role: the base ranks first the profiles whose role holds the whole phrase.
  const jobs = targets.flatMap((target, rank) => targetRoles(target).map((role) => ({ target, rank, role })));
  const pages = await Promise.all(
    jobs.map((j) =>
      postSearch({ criteria: [{ key: "title", label: "Poste", value: j.role }, ...seniority], filters: NO_FILTERS, freeText: "", limit: 400, exclude: [] }, signal),
    ),
  );

  // Matched as the count of 01b; a profile holding two targets counts for the better ranked one.
  const byProfile = new Map<string, Found>();
  pages.forEach((page, i) => {
    const { target, rank, role } = jobs[i];
    const phrase = fold(role).replace(/\s+/g, " ").trim();
    const skills = target.query?.skills;
    for (const result of page.results) {
      const e = result.entry;
      const x = e.candidate;
      if (wordIndex(fold(x.role), phrase) < 0) continue;
      if (x.years < ctx.min || x.years > ctx.max) continue;
      if (skills?.length && !e.skills.some((s) => skills.some((w) => fold(w) === fold(s)))) continue;
      const known = byProfile.get(x.id);
      if (known && known.rank <= rank) continue;
      byProfile.set(x.id, { result, target, rank, quality: qualityOf(e, target, ctx), speaks: ctx.languages.every((l) => !!speaks(e, l)) });
    }
  });

  const eligible = [...byProfile.values()].filter((f) => f.quality >= A_PLAYER_THRESHOLD);
  const n = planned ?? byProfile.size;
  const cap = Math.min(eligible.length, Math.max(3, Math.min(40, Math.round(3 * Math.sqrt(n)))));
  const groups = targets.map((_, rank) => eligible.filter((f) => f.rank === rank).sort(better));
  const shares = allocate(cap, groups.map((g) => g.length));
  // Never twice the same person: one entry per name and company.
  const seen = new Set<string>();
  const chosen = groups
    .flatMap((g, i) => g.slice(0, shares[i]))
    .sort(better)
    .filter((f) => !seen.has(f.result.entry.key) && !!seen.add(f.result.entry.key));

  // Shown best first, from 99 % down to 95 %, more of them near the threshold (as in a real
  // campaign); never above the profile's own adequacy.
  const aPlayers = chosen.map((f, i): Candidate => {
    const e = f.result.entry;
    const x = e.candidate;
    return {
      id: `${campaign.id}--${x.id}`,
      name: x.name,
      role: x.role,
      company: x.company,
      location: x.location,
      years: x.years,
      why: whyOf(e, f.target, ctx),
      match: Math.min(f.quality, 99 - Math.floor(5 * Math.sqrt(i / chosen.length))),
      status: "to_approach",
    };
  });
  return { aPlayers, matching: byProfile.size };
}

/** « Prénom Nom|Entreprise », the identity used to never add the same person twice. */
export function personKey(x: Pick<Candidate, "name" | "company">): string {
  return entryKey(x.name, x.company);
}

/**
 * A profile found on LinkedIn for a need-based campaign (simulated): one of the checked targets in
 * turn, its role, the years of the range, the skills of the need. Undefined when nothing new comes.
 */
export function linkedinCandidate(campaign: Campaign, index: number, taken: Set<string>): Candidate | undefined {
  const need = campaign.need;
  const targets = need ? checkedTargets(need) : [];
  if (!need || !targets.length) return undefined;
  const target = targets[index % targets.length];
  const roles = targetRoles(target);
  const range = need.experience;
  const lo = Math.max(range?.min ?? 3, target.minYears ?? 0);
  const hi = range && range.max < 20 ? Math.max(lo, range.max) : lo + 6;
  const skills = needSkills(need);
  const ctx: CandidateContext = {
    location: fieldText(campaign, "location"),
    skills: skills.length ? joinFr(skills.slice(0, 2)) : fieldText(campaign, "skills"),
    sectors: fieldText(campaign, "sectors"),
    seniority: `${lo} à ${hi} ans`,
    roles: [roles[0]],
  };
  for (let k = 0; k < 20; k++) {
    const x = makeCandidate(`${campaign.id}-li`, index + k * 1000, ctx);
    if (!taken.has(personKey(x))) return x;
  }
  return undefined;
}
