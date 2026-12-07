import type { IncomingMessage, ServerResponse } from "node:http";
import { existsSync, statSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import type {
  BaseFacets,
  BaseInfo,
  BaseMembership,
  BaseRelation,
  BaseSituation,
  BaseStage,
  BaseStatus,
  CountRequest,
  FiltersRequest,
  FacetOption,
  ProfileDetail,
  SearchRequest,
  SearchResponse,
  Stats,
  StatsPeriod,
  StatsRecruiter,
} from "../domaine/base/types";
import type { Experience, Profile } from "../../../packages/socle/domaine/profiles";
import { NO_FILTERS, SENIORITY_BUCKETS, entryKey, extendSkills, search, type BaseEntry } from "../domaine/transverse/search";
import { dayMonthOrdinal } from "../../../packages/socle/domaine/transverse/text";
import type { GroqEnv } from "../../../packages/socle/api/groq";
import { filtersAdvice } from "./conseil";
import { campaignDetail, campaignsBase } from "./base/campaigns";
import { clientBase } from "./base/clients";
import { consultantsBase } from "./base/consultants";
import { countBase } from "./base/count";
import { filtersBase } from "./base/filters";
import { BadRequest, DAY, DB_PATH, NotFound, dayNumber, hash, moveDays, placeholders, withDb, type Snapshot } from "./base/shared";

// /api/base — read-only API over data/speedway.db, the fictitious Speedway base (npm run base),
// served by the Vite dev (and preview) server like /api/scoping. Nothing is ever written here.
//
//   GET  /etat               → BaseStatus (404 when the base is missing)
//   GET  /facettes           → BaseFacets: filter options of 15 · Base de profils
//   POST /profils            → SearchResponse: the search of 15, run with the screen's own matching
//   GET  /profils/:id        → ProfileDetail: the full profile (« Ouvrir le profil complet »)
//   GET  /statistiques?periode=30&equipe=all&campagne=all → Stats for 19 · Monitoring
//   POST /compter            → CountResponse: profiles of the base per target profile (01·0, 01, 01b, 01e)
//   GET  /consultants?competences=&metiers=&disponible_avant=&limite= → ConsultantsResponse (01e)
//   GET  /campagnes?etat=&responsable=&q=&tri=&decalage=&limite= → CampaignsResponse (00b)
//   GET  /campagnes/:id      → BaseCampaignDetail: a campaign shaped for the store (00b, 01·0)
//   GET  /clients?nom=       → BaseClient: what is known of a client (01c)
//
// The base is opened for each request and closed right after, so that `npm run base` can replace
// the file while the server runs (Windows locks open files). The profiles are kept in memory for
// the search, until the file changes. Dates: the base is generated for a day (its anchor); when
// the server is still running on a later day, every date is moved by whole days to stay current.
// The routes of Speedway live in server/base/ (count, consultants, campaigns, clients).

// ---------- Snapshot (profiles in memory) ----------
interface ProfileRow {
  id: string;
  name: string;
  role: string;
  company: string;
  city: string | null;
  years: number;
  skills: string;
  languages: string;
  sector: string;
  summary: string;
  situation: BaseSituation;
  read_ms: number;
  live: number;
}

let snapshot: Snapshot | undefined;

/** A profile outside any campaign gets a stable A Player match, used if it is added to one. */
function poolMatch(id: string): number {
  return 95 + (hash(id) % 5);
}

const LIVE_MEMBERSHIP = `
  SELECT cc.profile_id, count(*) AS n
  FROM campaign_candidates cc JOIN campaigns c ON c.id = cc.campaign_id
  WHERE c.status IN ('active', 'searching') AND cc.removed_ms IS NULL
    AND coalesce(cc.intent, '') NOT IN ('later', 'not_interested')
    AND cc.stage NOT IN ('ecarte', 'retire', 'mis_de_cote')
  GROUP BY cc.profile_id`;

function count<T>(items: T[], key: (x: T) => string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of items) for (const k of key(x)) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

function sortedOptions(m: Map<string, number>, limit = Infinity): FacetOption[] {
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .slice(0, limit)
    .map(([value, n]) => ({ value, label: value, count: n }));
}

const SITUATION_LABEL: Record<BaseSituation, string> = {
  campaign: "Dans un projet",
  contacted: "Déjà contacté·e",
  aside: "Mis·e de côté",
  never: "Jamais contacté·e",
};

function load(): Snapshot | undefined {
  if (!existsSync(DB_PATH)) return (snapshot = undefined);
  const today = dayNumber(new Date());
  const key = `${statSync(DB_PATH).mtimeMs}|${today}`;
  if (snapshot?.key === key) return snapshot;

  return withDb((db) => {
    const meta = Object.fromEntries((db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));
    const [y, m, d] = meta.anchor_day.split("-").map(Number);
    const shiftDays = today - dayNumber(new Date(y, m - 1, d));
    const rows = db
      .prepare(
        `WITH live AS (${LIVE_MEMBERSHIP})
         SELECT p.id, p.name, p.role, p.company, p.city, p.years, p.skills, p.languages, p.sector, p.summary, p.situation, p.read_ms,
                coalesce(live.n, 0) AS live
         FROM profiles p LEFT JOIN live ON live.profile_id = p.id`,
      )
      .all() as unknown as ProfileRow[];

    const skillCount = new Map<string, number>();
    const entries: BaseEntry[] = rows.map((r) => {
      const skills = JSON.parse(r.skills) as string[];
      for (const s of skills) skillCount.set(s, (skillCount.get(s) ?? 0) + 1);
      const base: BaseInfo = { situation: r.situation, live: r.situation === "campaign" ? Math.max(1, r.live) : 0 };
      return {
        key: entryKey(r.name, r.company),
        candidate: { id: r.id, name: r.name, role: r.role, company: r.company, location: r.city ?? undefined, years: r.years, why: r.summary, match: poolMatch(r.id), status: "to_approach" },
        memberships: [],
        base,
        readOn: moveDays(r.read_ms, shiftDays),
        skills,
        languages: (JSON.parse(r.languages) as [string, string][]).map(([name, level]) => ({ name, level })),
        sector: r.sector,
        experiences: [],
      };
    });
    const skills = [...skillCount.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
    // The server matches with the same vocabulary as the screen.
    extendSkills(skills);

    const situations = count(entries, (e) => [e.base!.situation]);
    const facets: BaseFacets = {
      seniority: SENIORITY_BUCKETS.map((b) => ({ value: b.id, label: b.label, count: entries.filter((e) => b.test(e.candidate.years)).length })),
      languages: sortedOptions(count(entries, (e) => e.languages.map((l) => l.name).filter((n) => n !== "Français"))),
      sectors: sortedOptions(count(entries, (e) => [e.sector])),
      // 460 companies: the 40 most present, the others are found by typing their name.
      companies: sortedOptions(count(entries, (e) => [e.candidate.company]), 40),
      situation: (["campaign", "contacted", "aside", "never"] as BaseSituation[]).map((s) => ({ value: s, label: SITUATION_LABEL[s], count: situations.get(s) ?? 0 })),
    };

    const status: BaseStatus = {
      available: true,
      version: Number(meta.version),
      seed: meta.seed,
      anchorDay: meta.anchor_day,
      shiftDays,
      total: Number(meta.total),
      counts: JSON.parse(meta.counts) as Record<string, number>,
      skills,
    };
    snapshot = { key, shiftDays, status, entries, byId: new Map(entries.map((e) => [e.candidate.id, e])), facets };
    return snapshot;
  });
}

// ---------- Profiles: page details ----------
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function ym(s: string): [number, number] {
  const [y, m] = s.split("-").map(Number);
  return [y, m];
}

function ymLabel(s: string): string {
  const [y, m] = ym(s);
  return `${MONTHS[m - 1]} ${y}`;
}

function months(start: string, end: string | null): number {
  const [y1, m1] = ym(start);
  const now = new Date();
  const [y2, m2] = end ? ym(end) : [now.getFullYear(), now.getMonth() + 1];
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1) + 1);
}

function duration(n: number): string {
  const y = Math.floor(n / 12);
  const m = n % 12;
  return [y ? `${y} an${y > 1 ? "s" : ""}` : "", m ? `${m} mois` : ""].filter(Boolean).join(" ");
}

interface ExperienceRow {
  profile_id: string;
  position: number;
  title: string;
  company: string;
  city: string | null;
  start_ym: string;
  end_ym: string | null;
  contract: string;
  description: string | null;
  tags: string;
}

interface MembershipRow {
  profile_id: string;
  campaign_id: string;
  name: string;
  status: string;
  match: number;
  stage: BaseStage;
  intent: BaseMembership["intent"] | null;
  approached_ms: number | null;
  last_activity_ms: number;
  owner: string;
}

interface RelationRow {
  profile_id: string;
  kind: BaseRelation["kind"];
  reason: string;
  resume_ms: number | null;
  owner: string;
}

function membershipsOf(db: DatabaseSync, ids: string[], shiftDays: number): Map<string, BaseMembership[]> {
  const out = new Map<string, BaseMembership[]>();
  if (!ids.length) return out;
  const rows = db
    .prepare(
      `SELECT cc.profile_id, cc.campaign_id, c.name, c.status, cc.match, cc.stage, cc.intent, cc.approached_ms, cc.last_activity_ms,
              t.first_name || ' ' || t.last_name AS owner
       FROM campaign_candidates cc JOIN campaigns c ON c.id = cc.campaign_id JOIN team t ON t.id = c.owner_id
       WHERE cc.profile_id IN (${placeholders(ids.length)})
       ORDER BY cc.last_activity_ms DESC`,
    )
    .all(...ids) as unknown as MembershipRow[];
  for (const r of rows) {
    const list = out.get(r.profile_id) ?? [];
    list.push({
      campaignId: r.campaign_id,
      campaignName: r.name,
      live: r.status === "active" || r.status === "searching",
      owner: r.owner,
      match: r.match,
      stage: r.stage,
      intent: r.intent ?? undefined,
      approachedAt: r.approached_ms === null ? undefined : moveDays(r.approached_ms, shiftDays),
      lastActivityAt: moveDays(r.last_activity_ms, shiftDays),
    });
    out.set(r.profile_id, list);
  }
  return out;
}

function relationsOf(db: DatabaseSync, ids: string[], shiftDays: number): Map<string, BaseRelation> {
  const out = new Map<string, BaseRelation>();
  if (!ids.length) return out;
  const rows = db
    .prepare(
      `SELECT r.profile_id, r.kind, r.reason, r.resume_ms, t.first_name || ' ' || t.last_name AS owner
       FROM relations r JOIN team t ON t.id = r.owner_id
       WHERE r.status = 'active' AND r.profile_id IN (${placeholders(ids.length)})
       ORDER BY r.created_ms`,
    )
    .all(...ids) as unknown as RelationRow[];
  for (const r of rows) {
    out.set(r.profile_id, { kind: r.kind, reason: r.reason, resumeAt: r.resume_ms === null ? undefined : moveDays(r.resume_ms, shiftDays), owner: r.owner });
  }
  return out;
}

function experiencesOf(db: DatabaseSync, ids: string[], max = 99): Map<string, ExperienceRow[]> {
  const out = new Map<string, ExperienceRow[]>();
  if (!ids.length) return out;
  const rows = db
    .prepare(
      `SELECT profile_id, position, title, company, city, start_ym, end_ym, contract, description, tags
       FROM experiences WHERE profile_id IN (${placeholders(ids.length)}) AND position < ? ORDER BY profile_id, position`,
    )
    .all(...ids, max) as unknown as ExperienceRow[];
  for (const r of rows) out.set(r.profile_id, [...(out.get(r.profile_id) ?? []), r]);
  return out;
}

/** « depuis 2021 · Lyon », « 2019 – 2020 »: the short periods of the preview (15). */
function shortPeriod(x: ExperienceRow, first: boolean): string {
  const start = ym(x.start_ym)[0];
  if (!x.end_ym) return `depuis ${start}${first && x.city ? ` · ${x.city}` : ""}`;
  const end = ym(x.end_ym)[0];
  return start === end ? String(start) : `${start} – ${end}`;
}

// ---------- Full profile (LinkedIn-like, as lib/profiles.ts) ----------
const KNOW_HOW =
  /^(?:Gestion|Management|Méthodes|Conduite|Recette|Reporting|Négociation|Recrutement|Prospection|Gouvernance|Budget|Consolidation|Clôture|Audit|Fiscalité|Contrôle|Pédagogie|Discovery|Sourcing|Entretiens|Droit|Paie|Comptabilité|Trésorerie|Services|Grands comptes|Développement commercial|Marque|Modélisation|Rédaction)/u;

const RECOMMENDATIONS = [
  "{first} tient ses engagements et sait embarquer une équipe sur un sujet difficile.",
  "Un vrai sens du résultat : avec {first}, les sujets avancent, et proprement.",
  "{first} écoute, structure, puis livre. Une collaboration que je recommande sans hésiter.",
  "Rigueur, pédagogie et beaucoup de recul : {first} a été un appui précieux pour toute l’équipe.",
];

interface DetailRow {
  id: string;
  first_name: string;
  name: string;
  role: string;
  headline: string;
  company: string;
  sector: string;
  city: string | null;
  region: string | null;
  years: number;
  skills: string;
  languages: string;
  summary: string;
  about: string;
  degree: string | null;
  certifications: string;
  situation: BaseSituation;
  read_ms: number;
}

function lowerFirst(s: string): string {
  return /^[A-Z]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

function fullProfile(r: DetailRow, xps: ExperienceRow[], shiftDays: number): Profile {
  const h = hash(r.id);
  const skills = JSON.parse(r.skills) as string[];
  const languages = (JSON.parse(r.languages) as [string, string][]).map(([name, level]) => ({ name, level }));
  const readMs = moveDays(r.read_ms, shiftDays);

  const experiences: Experience[] = [];
  const spans: { start: string; end: string | null; city: string | null }[] = [];
  for (const x of xps) {
    const role = {
      title: x.title,
      period: `${ymLabel(x.start_ym)} – ${x.end_ym ? ymLabel(x.end_ym) : "aujourd’hui"} · ${duration(months(x.start_ym, x.end_ym))}`,
      text: x.description ?? undefined,
      tags: JSON.parse(x.tags) as string[],
    };
    const last = experiences[experiences.length - 1];
    if (last && last.company === x.company) {
      last.roles.push(role);
      spans[spans.length - 1].start = x.start_ym;
    } else {
      experiences.push({ company: x.company, contract: x.contract, summary: "", roles: [role] });
      spans.push({ start: x.start_ym, end: x.end_ym, city: x.city });
    }
  }
  experiences.forEach((e, i) => {
    const s = spans[i];
    const span = duration(months(s.start, s.end));
    e.summary = [e.contract, s.end ? `${ymLabel(s.start)} – ${ymLabel(s.end)} · ${span}` : span, s.city].filter(Boolean).join(" · ");
  });

  const main = skills.slice(0, 2);
  const rest = skills.slice(2);
  const recommended = h % 5 < 2;
  const previous = experiences[1]?.company ?? r.company;
  return {
    headline: r.headline,
    region: r.city ? (r.region && r.region !== "Étranger" ? `${r.city}, ${r.region}` : r.city) : "Localisation non renseignée",
    connections: h % 4 === 0 ? "500+ relations" : `${120 + (h % 380)} relations`,
    readOn: `profil lu le ${dayMonthOrdinal(readMs)} ${new Date(readMs).getFullYear()}`,
    about: r.about,
    experiences,
    skills: {
      asked: main.map((name, i) => ({ name, reco: 2 + ((h >>> (i * 5)) % 31) })),
      tech: rest.filter((s) => !KNOW_HOW.test(s)),
      know: rest.filter((s) => KNOW_HOW.test(s)),
    },
    // Diplôme sensible: the level is shown, no school is ever stored in the base.
    education: r.degree ? [{ title: r.degree, school: "", period: "" }] : [],
    languages,
    certifications: JSON.parse(r.certifications) as { name: string; year: number }[],
    recommendations: recommended
      ? [{ quote: RECOMMENDATIONS[h % RECOMMENDATIONS.length].replace("{first}", r.first_name), author: `${h % 2 ? "Manager" : "Collègue"}, ${previous}` }]
      : [],
    facts: {
      sectorYears: Math.max(1, r.years - 2),
      sector: lowerFirst(r.sector),
      english: languages.find((l) => l.name === "Anglais")?.level ?? "non renseigné",
    },
  };
}

function detail(snap: Snapshot, id: string): ProfileDetail | undefined {
  const entry = snap.byId.get(id);
  if (!entry) return undefined;
  return withDb((db) => {
    const row = db
      .prepare(
        `SELECT id, first_name, name, role, headline, company, sector, city, region, years, skills, languages, summary, about, degree,
                certifications, situation, read_ms
         FROM profiles WHERE id = ?`,
      )
      .get(id) as unknown as DetailRow | undefined;
    if (!row) return undefined;
    const xps = experiencesOf(db, [id]).get(id) ?? [];
    return {
      candidate: entry.candidate,
      profile: fullProfile(row, xps, snap.shiftDays),
      base: { ...entry.base!, memberships: membershipsOf(db, [id], snap.shiftDays).get(id) ?? [], relation: relationsOf(db, [id], snap.shiftDays).get(id) },
    };
  });
}

// ---------- Search (15) ----------
function searchBase(snap: Snapshot, body: Partial<SearchRequest>): SearchResponse {
  const started = performance.now();
  const exclude = new Set(body.exclude ?? []);
  const found = search(snap.entries, body.criteria ?? [], { ...NO_FILTERS, ...body.filters }, body.freeText ?? "");
  const kept = exclude.size ? found.filter((r) => !exclude.has(r.entry.key)) : found;
  const page = kept.slice(0, Math.min(500, Math.max(1, body.limit ?? 60)));
  const ids = page.map((r) => r.entry.candidate.id);
  const results = withDb((db) => {
    const xps = experiencesOf(db, ids, 3);
    const memberships = membershipsOf(db, ids, snap.shiftDays);
    const relations = relationsOf(db, ids, snap.shiftDays);
    return page.map((r) => {
      const id = r.entry.candidate.id;
      const rows = xps.get(id) ?? [];
      return {
        score: r.score,
        hits: r.hits,
        entry: {
          ...r.entry,
          experiences: rows.map((x, i) => ({ title: x.title, company: x.company, period: shortPeriod(x, i === 0) })),
          base: { ...r.entry.base!, memberships: memberships.get(id) ?? [], relation: relations.get(id) },
        },
      };
    });
  });
  return { total: kept.length, results, ms: Math.round(performance.now() - started) };
}

// ---------- Statistics (19) ----------
const PERIOD_DAYS: Record<StatsPeriod, number> = { "7": 7, "30": 30, "90": 90, all: Infinity };

interface Scope {
  sql: string;
  params: string[];
}

function scopeOf(team: string, campaign: string): Scope {
  const parts: string[] = [];
  const params: string[] = [];
  if (team !== "all") {
    parts.push("c.owner_id = ?");
    params.push(team);
  }
  if (campaign !== "all") {
    parts.push("c.id = ?");
    params.push(campaign);
  }
  return { sql: parts.length ? ` AND ${parts.join(" AND ")}` : "", params };
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : 0);

function statistics(snap: Snapshot, period: StatsPeriod, team: string, campaign: string): Stats {
  return withDb((db) => {
    const one = (sql: string, ...params: (string | number)[]) => {
      const row = db.prepare(sql).get(...params) as object | undefined;
      return row ? Number(Object.values(row)[0] ?? 0) : 0;
    };
    const all = <T>(sql: string, ...params: (string | number)[]) => db.prepare(sql).all(...params) as unknown as T[];
    const nowDb = moveDays(Date.now(), -snap.shiftDays);
    const days = PERIOD_DAYS[period] ?? 30;
    const start = Number.isFinite(days) ? nowDb - days * DAY : 0;
    const prevStart = Number.isFinite(days) ? start - days * DAY : 0;
    const s = scopeOf(team, campaign);
    const onlyCampaign = scopeOf("all", campaign);

    const messagesIn = (a: number, b: number, sc: Scope = s) =>
      one(`SELECT count(*) FROM messages m JOIN campaigns c ON c.id = m.campaign_id WHERE m.direction = 'out' AND m.sent_ms >= ? AND m.sent_ms < ?${sc.sql}`, a, b, ...sc.params);
    const replyRate = (a: number, b: number) => {
      const r = db
        .prepare(
          `SELECT count(*) AS n, coalesce(sum(cc.replied_ms IS NOT NULL), 0) AS replied
           FROM campaign_candidates cc JOIN campaigns c ON c.id = cc.campaign_id
           WHERE cc.approached_ms >= ? AND cc.approached_ms < ?${s.sql}`,
        )
        .get(a, b, ...s.params) as { n: number; replied: number };
      return pct(r.replied, r.n);
    };
    const offerDays = (a: number, b: number) =>
      median(
        all<{ d: number }>(
          `SELECT (o.created_ms - cc.approached_ms) / 86400000.0 AS d
           FROM offers o JOIN campaign_candidates cc ON cc.id = o.candidate_id JOIN campaigns c ON c.id = o.campaign_id
           WHERE o.created_ms >= ? AND o.created_ms < ? AND cc.approached_ms IS NOT NULL${s.sql}`,
          a,
          b,
          ...s.params,
        ).map((r) => r.d),
      );

    // Key figures.
    const messages = messagesIn(start, nowDb + 1);
    const previousMessages = Number.isFinite(days) ? messagesIn(prevStart, start) : 0;
    const rate = replyRate(start, nowDb + 1);
    const interviews = db
      .prepare(
        `SELECT count(*) AS n, coalesce(sum(i.n = 3), 0) AS third FROM interviews i JOIN campaigns c ON c.id = i.campaign_id
         WHERE i.status = 'mene' AND i.scheduled_ms >= ? AND i.scheduled_ms <= ?${s.sql}`,
      )
      .get(start, nowDb, ...s.params) as { n: number; third: number };
    const hires = one(
      `SELECT count(*) FROM offers o JOIN campaigns c ON c.id = o.campaign_id WHERE o.status = 'signee' AND o.decided_ms >= ? AND o.decided_ms <= ?${s.sql}`,
      start,
      nowDb,
      ...s.params,
    );
    const medianDays = offerDays(start, nowDb + 1);
    const previousMedian = Number.isFinite(days) ? offerDays(prevStart, start) : null;

    // Funnel of the period.
    const eligible =
      campaign !== "all"
        ? one(`SELECT coalesce(eligible, 0) FROM campaigns c WHERE c.id = ?`, campaign)
        : one(`SELECT coalesce(sum(c.eligible), 0) FROM campaigns c WHERE c.launched_ms >= ? AND c.launched_ms <= ?${s.sql}`, start, nowDb, ...s.params);
    const inPeriod = (column: string) =>
      one(`SELECT count(*) FROM campaign_candidates cc JOIN campaigns c ON c.id = cc.campaign_id WHERE cc.${column} >= ? AND cc.${column} <= ?${s.sql}`, start, nowDb, ...s.params);
    const aPlayers = inPeriod("added_ms");
    const approached = inPeriod("approached_ms");
    const replied = inPeriod("replied_ms");
    const inInterview = one(
      `SELECT count(DISTINCT i.candidate_id) FROM interviews i JOIN campaigns c ON c.id = i.campaign_id
       WHERE i.status != 'annule' AND i.scheduled_ms >= ? AND i.scheduled_ms <= ?${s.sql}`,
      start,
      nowDb,
      ...s.params,
    );
    const offers = one(`SELECT count(*) FROM offers o JOIN campaigns c ON c.id = o.campaign_id WHERE o.created_ms >= ? AND o.created_ms <= ?${s.sql}`, start, nowDb, ...s.params);
    const offersAccepted = one(
      `SELECT count(*) FROM offers o JOIN campaigns c ON c.id = o.campaign_id
       WHERE o.created_ms >= ? AND o.created_ms <= ? AND o.status IN ('signature', 'signee')${s.sql}`,
      start,
      nowDb,
      ...s.params,
    );

    // Eight complete weeks, Monday to Sunday, on today's calendar.
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const weekStarts = Array.from({ length: 9 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() - (8 - i) * 7);
      return d.getTime();
    });
    const sent = all<{ sent_ms: number; replied: number }>(
      `SELECT m.sent_ms, (cc.replied_ms IS NOT NULL AND cc.replied_ms > m.sent_ms) AS replied
       FROM messages m JOIN campaign_candidates cc ON cc.id = m.candidate_id JOIN campaigns c ON c.id = m.campaign_id
       WHERE m.direction = 'out' AND m.kind IN ('approche', 'relance') AND m.sent_ms >= ? AND m.sent_ms < ?${s.sql}`,
      moveDays(weekStarts[0], -snap.shiftDays),
      moveDays(weekStarts[8], -snap.shiftDays),
      ...s.params,
    );
    const weeks = weekStarts.slice(0, 8).map((startMs, i) => {
      const a = moveDays(startMs, -snap.shiftDays);
      const b = moveDays(weekStarts[i + 1], -snap.shiftDays);
      const inWeek = sent.filter((m) => m.sent_ms >= a && m.sent_ms < b);
      return { start: startMs, sent: inWeek.length, replies: inWeek.filter((m) => m.replied).length };
    });

    // The base of profiles: global, it does not follow the filters.
    const total = snap.entries.length;
    const growth = one(`SELECT count(*) FROM profiles WHERE added_ms >= ?`, nowDb - 30 * DAY);
    const areas = all<{ label: string; value: number }>(`SELECT area AS label, count(*) AS value FROM profiles WHERE area IS NOT NULL GROUP BY area ORDER BY value DESC`);
    const located = areas.reduce((n, a) => n + a.value, 0);
    const top5 = areas.slice(0, 5);
    const freshness = db
      .prepare(`SELECT coalesce(sum(read_ms >= ?), 0) AS recent, coalesce(sum(read_ms < ? AND read_ms >= ?), 0) AS year FROM profiles`)
      .get(nowDb - 91 * DAY, nowDb - 91 * DAY, nowDb - 365 * DAY) as { recent: number; year: number };
    const recent = pct(freshness.recent, total);
    const year = pct(freshness.year, total);
    const situations = count(snap.entries, (e) => [e.base!.situation]);

    // The assistant.
    const drafts = db
      .prepare(
        `SELECT count(*) AS n, coalesce(sum(m.edited = 0), 0) AS untouched FROM messages m JOIN campaigns c ON c.id = m.campaign_id
         WHERE m.kind = 'approche' AND m.direction = 'out' AND m.sent_ms >= ? AND m.sent_ms <= ?${s.sql}`,
      )
      .get(start, nowDb, ...s.params) as { n: number; untouched: number };
    const replies = one(
      `SELECT count(*) FROM messages m JOIN campaigns c ON c.id = m.campaign_id WHERE m.kind = 'reponse' AND m.sent_ms >= ? AND m.sent_ms <= ?${s.sql}`,
      start,
      nowDb,
      ...s.params,
    );
    const corrections = one(
      `SELECT count(*) FROM events e JOIN campaigns c ON c.id = e.campaign_id WHERE e.kind = 'lecture.corrigee' AND e.at_ms >= ? AND e.at_ms <= ?${s.sql}`,
      start,
      nowDb,
      ...s.params,
    );
    const scoping = db
      .prepare(
        `SELECT avg(c.fields_understood) AS fields, avg(c.scoping_messages) AS messages FROM campaigns c
         WHERE c.fields_understood IS NOT NULL AND c.created_ms >= ? AND c.created_ms <= ?${s.sql}`,
      )
      .get(start, nowDb, ...s.params) as { fields: number | null; messages: number | null };
    const withoutTranscript = one(
      `SELECT count(*) FROM meetings mt JOIN campaigns c ON c.id = mt.campaign_id WHERE mt.recorded = 0 AND mt.held_ms >= ? AND mt.held_ms <= ?${s.sql}`,
      start,
      nowDb,
      ...s.params,
    );

    // By recruiter: every person who leads campaigns; the campaign filter applies, not the team one.
    const owners = all<{ id: string; name: string; live: number }>(
      `SELECT t.id, t.first_name || ' ' || t.last_name AS name, coalesce(sum(c.status IN ('active', 'searching')), 0) AS live
       FROM team t JOIN campaigns c ON c.owner_id = t.id WHERE 1 = 1${onlyCampaign.sql} GROUP BY t.id`,
      ...onlyCampaign.params,
    );
    const byOwner = <T extends { owner: string }>(sql: string, ...params: (string | number)[]) => new Map(all<T>(sql, ...params).map((r) => [r.owner, r]));
    const ownerMessages = byOwner<{ owner: string; n: number }>(
      `SELECT c.owner_id AS owner, count(*) AS n FROM messages m JOIN campaigns c ON c.id = m.campaign_id
       WHERE m.direction = 'out' AND m.sent_ms >= ? AND m.sent_ms <= ?${onlyCampaign.sql} GROUP BY c.owner_id`,
      start,
      nowDb,
      ...onlyCampaign.params,
    );
    const ownerRates = byOwner<{ owner: string; n: number; replied: number }>(
      `SELECT c.owner_id AS owner, count(*) AS n, coalesce(sum(cc.replied_ms IS NOT NULL), 0) AS replied
       FROM campaign_candidates cc JOIN campaigns c ON c.id = cc.campaign_id
       WHERE cc.approached_ms >= ? AND cc.approached_ms <= ?${onlyCampaign.sql} GROUP BY c.owner_id`,
      start,
      nowDb,
      ...onlyCampaign.params,
    );
    const ownerInterviews = byOwner<{ owner: string; n: number }>(
      `SELECT c.owner_id AS owner, count(*) AS n FROM interviews i JOIN campaigns c ON c.id = i.campaign_id
       WHERE i.status = 'mene' AND i.scheduled_ms >= ? AND i.scheduled_ms <= ?${onlyCampaign.sql} GROUP BY c.owner_id`,
      start,
      nowDb,
      ...onlyCampaign.params,
    );
    const ownerHires = byOwner<{ owner: string; n: number }>(
      `SELECT c.owner_id AS owner, count(*) AS n FROM offers o JOIN campaigns c ON c.id = o.campaign_id
       WHERE o.status = 'signee' AND o.decided_ms >= ? AND o.decided_ms <= ?${onlyCampaign.sql} GROUP BY c.owner_id`,
      start,
      nowDb,
      ...onlyCampaign.params,
    );
    const teamRows: StatsRecruiter[] = owners
      .map((o) => {
        const rate = ownerRates.get(o.id);
        return {
          id: o.id,
          name: o.name,
          campaigns: o.live,
          messages: ownerMessages.get(o.id)?.n ?? 0,
          rate: rate ? pct(rate.replied, rate.n) : 0,
          interviews: ownerInterviews.get(o.id)?.n ?? 0,
          hires: ownerHires.get(o.id)?.n ?? 0,
        };
      })
      .sort((a, b) => Number(b.id === "pierre") - Number(a.id === "pierre") || b.messages - a.messages || a.name.localeCompare(b.name, "fr"));

    const teamScope = scopeOf(team, "all");
    const campaigns = all<{ id: string; name: string; ownerId: string }>(
      `SELECT c.id, c.name, c.owner_id AS ownerId FROM campaigns c
       WHERE (c.status IN ('active', 'searching') OR c.last_activity_ms >= ?)${teamScope.sql}
       ORDER BY c.last_activity_ms DESC LIMIT 60`,
      start,
      ...teamScope.params,
    );

    return {
      kpis: {
        activeCampaigns: one(`SELECT count(*) FROM campaigns c WHERE c.status IN ('active', 'searching')${s.sql}`, ...s.params),
        newCampaigns: one(`SELECT count(*) FROM campaigns c WHERE c.launched_ms >= ? AND c.launched_ms <= ?${s.sql}`, start, nowDb, ...s.params),
        messages,
        messagesDelta: Number.isFinite(days) && previousMessages > 0 ? Math.round((100 * (messages - previousMessages)) / previousMessages) : null,
        rate,
        rateDelta: Number.isFinite(days) ? rate - replyRate(prevStart, start) : null,
        interviews: interviews.n,
        thirdInterviews: interviews.third,
        hires,
        inSignature: one(`SELECT count(*) FROM offers o JOIN campaigns c ON c.id = o.campaign_id WHERE o.status = 'signature'${s.sql}`, ...s.params),
        medianDays: medianDays === null ? null : Math.round(medianDays),
        medianDelta: medianDays !== null && previousMedian !== null ? Math.round(medianDays) - Math.round(previousMedian) : null,
      },
      funnel: [
        { label: "Profils éligibles", value: eligible },
        { label: "A Players", value: aPlayers },
        { label: "Approchés", value: approached },
        { label: "Ont répondu", value: replied },
        { label: "En entretien", value: inInterview },
        { label: "Offre", value: offers },
        { label: "Embauche", value: hires },
      ],
      offersAccepted,
      conversions: [pct(replied, approached), pct(inInterview, replied), pct(hires, offers)],
      weeks,
      base: {
        total,
        growth,
        seniority: SENIORITY_BUCKETS.map((b) => ({ label: b.label, value: snap.entries.filter((e) => b.test(e.candidate.years)).length })),
        locations: top5,
        otherLocations: located - top5.reduce((n, a) => n + a.value, 0),
        sectors: snap.facets.sectors.slice(0, 5).map((o) => ({ label: o.label, value: o.count })),
        skills: snap.status.skills.slice(0, 9).map((label) => ({ label, value: snap.entries.filter((e) => e.skills.includes(label)).length })),
        freshness: [recent, year, Math.max(0, 100 - recent - year)],
        situation: {
          campaign: pct(situations.get("campaign") ?? 0, total),
          contacted: pct(situations.get("contacted") ?? 0, total),
          aside: pct(situations.get("aside") ?? 0, total),
          never: pct(situations.get("never") ?? 0, total),
        },
      },
      assistant: {
        untouchedDrafts: pct(drafts.untouched, drafts.n),
        correctedReadings: pct(corrections, replies),
        corrections,
        replies,
        fieldsPerScoping: Math.round((scoping.fields ?? 0) * 10) / 10,
        messagesPerScoping: Math.round(scoping.messages ?? 0),
        meetingsWithoutTranscript: withoutTranscript,
      },
      team: teamRows,
      campaigns,
    };
  });
}

// ---------- HTTP ----------
function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readJson<T>(req: IncomingMessage): Promise<T> {
  return new Promise((ok, ko) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      raw += chunk;
      if (raw.length > 1_000_000) ko(new Error("Requête trop grosse"));
    });
    req.on("end", () => {
      try {
        ok((raw ? JSON.parse(raw) : {}) as T);
      } catch (e) {
        ko(e as Error);
      }
    });
    req.on("error", ko);
  });
}

/** `groq`: for the advice on the filters (POST /conseil); without a key the client answers alone. */
export function baseHandler(groq?: GroqEnv) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname.replace(/\/+$/, "") || "/";
      // 03b « Affiner la recherche » : the client sends the filters already counted; the base is not read.
      if (req.method === "POST" && path === "/conseil") {
        if (!groq?.apiKey) return send(res, 503, { message: "GROQ_API_KEY manquante" });
        return await filtersAdvice(groq, await readJson<Record<string, unknown>>(req), res);
      }
      const snap = load();
      if (!snap) {
        send(res, 404, { available: false, message: "Base Speedway absente : lancez « npm run base »." });
        return;
      }
      if (req.method === "GET" && path === "/etat") return send(res, 200, snap.status);
      if (req.method === "GET" && path === "/facettes") return send(res, 200, snap.facets);
      if (req.method === "POST" && path === "/profils") return send(res, 200, searchBase(snap, await readJson<Partial<SearchRequest>>(req)));
      const one = path.match(/^\/profils\/([\w-]+)$/);
      if (req.method === "GET" && one) {
        const found = detail(snap, one[1]);
        return found ? send(res, 200, found) : send(res, 404, { message: "Profil inconnu" });
      }
      if (req.method === "GET" && path === "/statistiques") {
        const period = (url.searchParams.get("periode") ?? "30") as StatsPeriod;
        return send(res, 200, statistics(snap, period in PERIOD_DAYS ? period : "30", url.searchParams.get("equipe") ?? "all", url.searchParams.get("campagne") ?? "all"));
      }
      // Speedway (server/base/).
      if (req.method === "POST" && path === "/compter") {
        const body = await readJson<Partial<CountRequest>>(req).catch((e: Error) => {
          throw new BadRequest(`Requête illisible : ${e.message}`);
        });
        return send(res, 200, countBase(snap, body));
      }
      if (req.method === "POST" && path === "/filtres") {
        const body = await readJson<Partial<FiltersRequest>>(req).catch((e: Error) => {
          throw new BadRequest(`Requête illisible : ${e.message}`);
        });
        return send(res, 200, filtersBase(snap, body));
      }
      if (req.method === "GET" && path === "/consultants") return send(res, 200, consultantsBase(snap, url.searchParams));
      if (req.method === "GET" && path === "/campagnes") return send(res, 200, campaignsBase(snap, url.searchParams));
      const campaign = path.match(/^\/campagnes\/([\w-]+)$/);
      if (req.method === "GET" && campaign) return send(res, 200, campaignDetail(snap, campaign[1]));
      if (req.method === "GET" && path === "/clients") return send(res, 200, clientBase(snap, url.searchParams.get("nom")));
      send(res, 404, { message: `Route inconnue : ${req.method} /api/base${path}` });
    } catch (e) {
      if (e instanceof NotFound) return send(res, 404, { message: e.message });
      if (e instanceof BadRequest) return send(res, 400, { message: e.message });
      send(res, 500, { message: (e as Error).message });
    }
  };
}
