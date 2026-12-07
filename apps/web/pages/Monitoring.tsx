import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../../../packages/socle/web/composants/AppShell";
import { displayTitle } from "../../../packages/socle/web/composants/portrait/Portrait";
import { useToast } from "../../../packages/socle/web/composants/Toast";
import { BarList, SplitBar, WeeklyBars, type Week } from "../../../packages/socle/web/composants/transverse/charts";
import { MenuButton } from "../../../packages/socle/web/composants/transverse/Menus";
import { useStore } from "../../../packages/socle/web/data/store";
import { useBaseStats, useBaseStatus } from "../../../modules/sourcing/web/lib/base/client";
import type { BaseSituation, Stats, StatsPeriod } from "../../../modules/sourcing/domaine/base/types";
import { formatDayMonth } from "../../../packages/socle/domaine/dates";
import { formatNumber } from "../../../packages/socle/domaine/transverse/text";

// 19 · Monitoring. With the Speedway base (npm run base, served by /api/base), every figure is
// computed from it for the period, the recruiter and the campaign chosen; the demo recruiter's
// campaigns in progress come from the store (the base gives him none, his are the store's).
// Without the base: the demo figures of the mockup, scaled by the filters so that the screen
// reacts like the real one. The base of profiles is global and does not follow the filters.
// « Exporter » downloads a CSV. No analysis by school (Diplôme sensible).
// TODO(Q23): who can see this screen (sponsor, managers, recruiters)? Should recruiters see « Par recruteur »?

const DAY = 86_400_000;

const PERIODS: { id: StatsPeriod; label: string; short: string; days: number; factor: number }[] = [
  { id: "7", label: "7 derniers jours", short: "7 jours", days: 7, factor: 0.24 },
  { id: "30", label: "30 derniers jours", short: "30 jours", days: 30, factor: 1 },
  { id: "90", label: "90 derniers jours", short: "90 jours", days: 90, factor: 2.7 },
  { id: "all", label: "Depuis le début", short: "depuis le début", days: Infinity, factor: 5.1 },
];

// ---------- Demo figures (without the base) ----------
/** Team figures of the mockup, for 30 days. */
const TEAM_30 = { messages: 312, rate: 34, interviews: 41, thirdInterviews: 12, hires: 3 };

/** The other recruiters of the team: fixed demo figures. */
const OTHERS = [
  { id: "julie", name: "Julie Roche", campaigns: 2, messages: 96, rate: 31, interviews: 12, hires: 1 },
  { id: "claire", name: "Claire Lenoir", campaigns: 2, messages: 88, rate: 33, interviews: 11, hires: 1 },
];
const PIERRE = { id: "pierre", name: "Pierre Beugnon", messages: 128, rate: 37, interviews: 18, hires: 1 };

const FUNNEL = [
  { label: "Profils éligibles", value: 2140 },
  { label: "A Players", value: 158 },
  { label: "Approchés", value: 136 },
  { label: "Ont répondu", value: 46 },
  { label: "En entretien", value: 23 },
  { label: "Offre", value: 5 },
  { label: "Embauche", value: 3 },
];

const WEEKLY: [number, number][] = [
  [28, 6],
  [26, 8],
  [35, 10],
  [33, 10],
  [42, 13],
  [37, 12],
  [52, 18],
  [42, 14],
];

const DEMO_BASE: Stats["base"] = {
  total: 12480,
  growth: 640,
  seniority: [
    { label: "Moins de 3 ans", value: 1870 },
    { label: "3 à 7 ans", value: 4510 },
    { label: "8 à 12 ans", value: 3620 },
    { label: "13 à 20 ans", value: 1760 },
    { label: "Plus de 20 ans", value: 720 },
  ],
  locations: [
    { label: "Île-de-France", value: 4980 },
    { label: "Lyon et environs", value: 2590 },
    { label: "Nantes", value: 940 },
    { label: "Lille", value: 810 },
    { label: "Bordeaux", value: 700 },
  ],
  otherLocations: 2460,
  sectors: [
    { label: "Banque", value: 2310 },
    { label: "Assurance", value: 1640 },
    { label: "Conseil", value: 1480 },
    { label: "Industrie", value: 1130 },
    { label: "Énergie", value: 760 },
  ],
  skills: [
    { label: "SQL", value: 5120 },
    { label: "Python", value: 4380 },
    { label: "Gestion de projet", value: 3960 },
    { label: "Excel avancé", value: 3410 },
    { label: "Power BI", value: 2270 },
    { label: "Consolidation IFRS", value: 1180 },
    { label: "Snowflake", value: 860 },
    { label: "dbt", value: 540 },
    { label: "Databricks", value: 470 },
  ],
  freshness: [58, 29, 13],
  situation: { campaign: 9, contacted: 0, aside: 2, never: 89 },
};

/** Mondays of the last eight complete weeks. */
function lastWeeks(): number[] {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const monday = d.getTime() - ((d.getDay() + 6) % 7) * DAY;
  return Array.from({ length: 8 }, (_, i) => monday - (8 - i) * 7 * DAY);
}

// ---------- What the screen shows ----------
interface Row {
  id: string;
  name: string;
  campaigns: number;
  messages: number;
  rate: number;
  interviews: number;
  hires: number;
}

interface KpiView {
  label: string;
  value: string;
  delta: string;
}

interface View {
  activeCampaigns: number;
  kpis: KpiView[];
  funnel: { label: string; value: number }[];
  conversions: string;
  weeks: Week[];
  base: Stats["base"];
  assistant: KpiView[];
  rows: Row[];
  campaigns: { id: string; name: string }[];
  note: string;
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
const plural = (n: number, one: string, many = `${one}s`) => (n > 1 ? many : one);
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

const SITUATION_TEXT: [BaseSituation, string][] = [
  ["campaign", "dans un projet"],
  ["contacted", "déjà contactés"],
  ["aside", "mis de côté"],
  ["never", "jamais contactés"],
];

function Kpi({ label, value, delta, assistant }: KpiView & { assistant?: boolean }) {
  return (
    <div className={`mo-kpi${assistant ? " mo-kpi--ai" : ""}`}>
      <span className="t-note muted">{label}</span>
      <b className="mo-kpi__value">{value}</b>
      <span className="mo-kpi__delta">{delta}</span>
    </div>
  );
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function Monitoring() {
  const { campaigns } = useStore();
  const toast = useToast();
  const [period, setPeriod] = useState<StatsPeriod>("30");
  const [team, setTeam] = useState("all");
  const [campaignId, setCampaignId] = useState("all");
  const { status } = useBaseStatus();
  const stats = useBaseStats(status ? { period, team, campaign: campaignId } : null);

  const p = PERIODS.find((x) => x.id === period) ?? PERIODS[1];
  const launched = useMemo(() => campaigns.filter((c) => c.status !== "scoping"), [campaigns]);
  const mine = campaigns.filter((c) => c.status === "active" || c.status === "searching").length;
  const mineInPeriod = launched.filter((c) => c.launchedAt && Date.now() - c.launchedAt <= p.days * DAY).length;
  // With the base, nothing is shown before its first figures (no flash of the demo ones).
  const waiting = status === undefined || (status !== null && !stats.data && !stats.error);

  const view: View = useMemo(() => {
    const live = stats.data;
    if (live) {
      // The demo recruiter's campaigns in progress are the store's.
      const withMine = (team === "all" || team === "pierre") && campaignId === "all";
      const k = live.kpis;
      const a = live.assistant;
      return {
        activeCampaigns: k.activeCampaigns + (withMine ? mine : 0),
        kpis: [
          { label: "Projets actifs", value: String(k.activeCampaigns + (withMine ? mine : 0)), delta: `+${k.newCampaigns + (withMine ? mineInPeriod : 0)} sur la période` },
          { label: "Messages envoyés", value: formatNumber(k.messages), delta: k.messagesDelta === null ? "depuis le début" : `${signed(k.messagesDelta)} % vs période précédente` },
          { label: "Taux de réponse", value: `${k.rate} %`, delta: k.rateDelta === null ? "depuis le début" : `${signed(k.rateDelta)} ${plural(Math.abs(k.rateDelta), "point")}` },
          {
            label: "Entretiens menés",
            value: formatNumber(k.interviews),
            delta: `dont ${k.thirdInterviews} ${plural(k.thirdInterviews, "entretien")} 3`,
          },
          {
            label: "Embauches",
            value: String(k.hires),
            delta: k.inSignature ? `${k.inSignature} ${plural(k.inSignature, "offre")} en signature` : "aucune offre en signature",
          },
          {
            label: "Approche → offre",
            value: k.medianDays === null ? "—" : `${k.medianDays} j`,
            delta: k.medianDays === null ? "pas d’offre sur la période" : `délai médian${k.medianDelta ? `, ${signed(k.medianDelta)} j` : ""}`,
          },
        ],
        funnel: live.funnel,
        conversions: `De l’approche à la réponse : ${live.conversions[0]} % · de la réponse à l’entretien : ${live.conversions[1]} % · de l’offre à l’embauche : ${live.conversions[2]} %`,
        weeks: live.weeks,
        base: live.base,
        assistant: [
          { label: "Brouillons envoyés sans retouche", value: `${a.untouchedDrafts} %`, delta: `${100 - a.untouchedDrafts} % personnalisés par le recruteur` },
          { label: "Lectures de réponse corrigées", value: `${a.correctedReadings} %`, delta: `« Changer » utilisé ${a.corrections} fois sur ${formatNumber(a.replies)}` },
          { label: "Champs compris par cadrage", value: `${decimal.format(a.fieldsPerScoping)} / 11`, delta: `en ${a.messagesPerScoping} messages en moyenne` },
          { label: "Comptes rendus sans transcription", value: String(a.meetingsWithoutTranscript), delta: "enregistrement refusé" },
        ],
        rows: live.team.map((r) => (r.id === "pierre" && campaignId === "all" ? { ...r, campaigns: r.campaigns + mine } : r)),
        campaigns: live.campaigns,
        note: `Base fictive Speedway : ${formatNumber(status?.counts.campaigns ?? 0)} projets et ${formatNumber(status?.counts.profiles ?? 0)} profils (npm run base).`,
      };
    }

    // Demo: a recruiter's part of the messages, then one campaign among that recruiter's (or the team's) campaigns.
    const rows = [{ ...PIERRE, campaigns: mine }, ...OTHERS];
    const activeCampaigns = team === "all" ? rows.reduce((n, r) => n + r.campaigns, 0) : rows.find((r) => r.id === team)?.campaigns ?? 0;
    const newCampaigns = team === "all" || team === "pierre" ? mineInPeriod : 0;
    const row = rows.find((r) => r.id === team);
    const teamShare = row ? row.messages / TEAM_30.messages : 1;
    const campaignShare = campaignId === "all" ? 1 : 1 / Math.max(2, activeCampaigns);
    const share = teamShare * campaignShare;
    const scale = (n: number, f = p.factor * share) => Math.round(n * f);
    const thirds = scale(TEAM_30.thirdInterviews);
    return {
      activeCampaigns,
      kpis: [
        { label: "Projets actifs", value: String(activeCampaigns), delta: `+${newCampaigns} sur la période` },
        { label: "Messages envoyés", value: formatNumber(scale(TEAM_30.messages)), delta: "+18 % vs période précédente" },
        { label: "Taux de réponse", value: `${row ? row.rate : TEAM_30.rate} %`, delta: "+4 points" },
        { label: "Entretiens menés", value: String(scale(TEAM_30.interviews)), delta: `dont ${thirds} entretien${thirds > 1 ? "s" : ""} 3` },
        { label: "Embauches", value: String(scale(TEAM_30.hires)), delta: "2 offres en signature" },
        { label: "Approche → offre", value: "24 j", delta: "délai médian, −3 j" },
      ],
      funnel: FUNNEL.map((f) => ({ ...f, value: scale(f.value) })),
      conversions: "De l’approche à la réponse : 34 % · de la réponse à l’entretien : 50 % · de l’offre à l’embauche : 60 %",
      weeks: lastWeeks().map((start, i) => ({ start, sent: Math.round(WEEKLY[i][0] * share), replies: Math.round(WEEKLY[i][1] * share) })),
      base: DEMO_BASE,
      assistant: [
        { label: "Brouillons envoyés sans retouche", value: "41 %", delta: "59 % personnalisés par le recruteur" },
        { label: "Lectures de réponse corrigées", value: "4 %", delta: "« Changer » utilisé 2 fois sur 46" },
        { label: "Champs compris par cadrage", value: "9,2 / 11", delta: "en 4 messages en moyenne" },
        { label: "Comptes rendus sans transcription", value: "2", delta: "enregistrement refusé" },
      ],
      rows: rows.map((r) => ({
        ...r,
        messages: scale(r.messages, p.factor * campaignShare),
        interviews: scale(r.interviews, p.factor * campaignShare),
        hires: scale(r.hires, p.factor * campaignShare),
      })),
      campaigns: launched.map((c) => ({ id: c.id, name: displayTitle(c.title) ?? "Sans titre" })),
      note: "Chiffres d’exemple pour la maquette.",
    };
  }, [stats.data, status, team, campaignId, mine, mineInPeriod, p, launched]);

  const weekMax = Math.max(10, Math.ceil(Math.max(...view.weeks.map((w) => w.sent)) / 10) * 10 + 10);
  const now = new Date();
  const base = view.base;
  const situation = SITUATION_TEXT.filter(([k]) => base.situation[k] > 0)
    .map(([k, text]) => `${base.situation[k]} % ${text}`)
    .join(" · ");
  const fresh = base.freshness;

  const chooseTeam = (id: string) => {
    setTeam(id);
    // The campaigns offered depend on the recruiter.
    if (stats.data) setCampaignId("all");
  };

  const exportCsv = () => {
    const lines = [
      ["Speedway · Monitoring", p.label, `Données au ${formatDayMonth(now.getTime())}`],
      [],
      ["Chiffre", "Valeur"],
      ...view.kpis.map((k) => [k.label, k.value]),
      [],
      ["Entonnoir", "Profils"],
      ...view.funnel.map((f) => [f.label, f.value]),
      [],
      ["Recruteur", "Projets", "Messages", "Réponse", "Entretiens", "Embauches"],
      ...view.rows.map((r) => [r.name, r.campaigns, r.messages, `${r.rate} %`, r.interviews, r.hires]),
    ];
    const csv = "﻿" + lines.map((l) => l.map(csvCell).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    const name = `speedway-monitoring-${p.id === "all" ? "depuis-le-debut" : `${p.days}-jours`}.csv`;
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ text: `Export téléchargé : ${name}` });
  };

  if (waiting) {
    return (
      <AppShell mobileTitle="Monitoring">
        <main className="page" aria-busy="true">
          <div className="mo">
            <div className="mo-head__text">
              <h1 className="t-title">Monitoring</h1>
              <span className="t-note muted" role="status">
                Calcul des chiffres de la base…
              </span>
            </div>
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell mobileTitle="Monitoring">
      <main className="page" aria-busy={stats.loading}>
        <div className="mo">
          <div className="mo-head">
            <div className="mo-head__text">
              <h1 className="t-title">Monitoring</h1>
              <span className="t-note muted">
                Comment l’équipe utilise Speedway, et de quoi est faite la base. Données au {formatDayMonth(now.getTime())}, {now.getHours()} h.
              </span>
            </div>
            <div role="group" aria-label="Filtres" className="mo-filters">
              <MenuButton
                className="tv-filter"
                menuLabel="Période"
                radio
                label={
                  <>
                    {p.label} <span aria-hidden="true">▾</span>
                  </>
                }
                items={PERIODS.map((x) => ({ key: x.id, label: x.label, checked: x.id === period, onSelect: () => setPeriod(x.id) }))}
              />
              <MenuButton
                className="tv-filter"
                menuLabel="Équipe"
                radio
                label={
                  <>
                    {team === "all" ? "Toute l’équipe" : view.rows.find((r) => r.id === team)?.name} <span aria-hidden="true">▾</span>
                  </>
                }
                items={[
                  { key: "all", label: "Toute l’équipe", checked: team === "all", onSelect: () => chooseTeam("all") },
                  ...view.rows.map((r) => ({ key: r.id, label: r.name, checked: team === r.id, onSelect: () => chooseTeam(r.id) })),
                ]}
              />
              <MenuButton
                className="tv-filter"
                menuLabel="Projets"
                radio
                align="end"
                label={
                  <>
                    {campaignId === "all" ? "Tous les projets" : view.campaigns.find((c) => c.id === campaignId)?.name ?? "Sans titre"}{" "}
                    <span aria-hidden="true">▾</span>
                  </>
                }
                items={[
                  { key: "all", label: "Tous les projets", checked: campaignId === "all", onSelect: () => setCampaignId("all") },
                  ...view.campaigns.map((c) => ({ key: c.id, label: c.name, checked: campaignId === c.id, onSelect: () => setCampaignId(c.id) })),
                ]}
              />
              <button type="button" className="btn btn--quiet btn--small mo-export" onClick={exportCsv}>
                Exporter
              </button>
            </div>
          </div>

          <section aria-label="Chiffres clés" className="mo-kpis">
            {view.kpis.map((k) => (
              <Kpi key={k.label} {...k} />
            ))}
          </section>

          <div className="mo-grid mo-grid--wide">
            <section className="mo-card" aria-labelledby="mo-funnel-h">
              <div className="mo-card__head">
                <h2 id="mo-funnel-h" className="mo-h3">
                  {campaignId === "all" ? "Entonnoir, tous projets" : "Entonnoir du projet"}
                </h2>
                <span className="t-note muted">{p.short}</span>
              </div>
              <BarList items={view.funnel} />
              <span className="t-note muted">{view.conversions}</span>
            </section>

            <section className="mo-card" aria-labelledby="mo-weeks-h">
              <div className="mo-card__head">
                <h2 id="mo-weeks-h" className="mo-h3">
                  Messages envoyés par semaine
                </h2>
                <ul className="mo-legend" aria-hidden="true">
                  <li>
                    <span className="mo-swatch mo-tone--chart" />
                    ont reçu une réponse
                  </li>
                  <li>
                    <span className="mo-swatch mo-tone--tint-2" />
                    sans réponse
                  </li>
                </ul>
              </div>
              <WeeklyBars weeks={view.weeks} max={weekMax} />
            </section>
          </div>

          <section className="mo-section" aria-labelledby="mo-base-h">
            <div className="mo-section__head">
              <h2 id="mo-base-h" className="t-section">
                La base de profils
              </h2>
              <span className="t-note muted">
                <b className="ink mo-total">{formatNumber(base.total)} profils</b> · +{formatNumber(base.growth)} sur 30 jours ·{" "}
                <Link to="/profils" className="mo-link">
                  Ouvrir la base
                </Link>
              </span>
            </div>
            <div className="mo-grid">
              <div className="mo-card">
                <h3 className="mo-h3">Séniorité</h3>
                <BarList items={base.seniority} />
              </div>
              <div className="mo-card">
                <h3 className="mo-h3">Localisation · 5 premières</h3>
                <BarList items={base.locations} />
                <span className="t-note muted">Autres régions et étranger : {formatNumber(base.otherLocations)}</span>
              </div>
              <div className="mo-card">
                <h3 className="mo-h3">Secteurs · 5 premiers</h3>
                <BarList items={base.sectors} />
              </div>
              <div className="mo-card">
                <h3 className="mo-h3">Fraîcheur des profils</h3>
                <SplitBar
                  ariaLabel={`${fresh[0]} pour cent des profils lus il y a moins de 3 mois, ${fresh[1]} pour cent entre 3 et 12 mois, ${fresh[2]} pour cent il y a plus d’un an`}
                  parts={[
                    { label: "Lu il y a moins de 3 mois", percent: fresh[0], tone: "chart" },
                    { label: "3 à 12 mois", percent: fresh[1], tone: "tint-1" },
                    { label: "Plus d’un an", percent: fresh[2], tone: "tint-2" },
                  ]}
                />
                <span className="t-note muted">Situation : {situation}</span>
              </div>
              <div className="mo-card mo-card--full">
                <h3 className="mo-h3">Compétences les plus présentes</h3>
                <ul className="mo-tags">
                  {base.skills.map((s) => (
                    <li key={s.label} className="mo-tag">
                      <b>{s.label}</b> {formatNumber(s.value)}
                    </li>
                  ))}
                </ul>
                <span className="t-note muted">
                  Pas de répartition par établissement scolaire : le parcours scolaire n’est jamais utilisé pour classer ni analyser les profils.
                </span>
              </div>
            </div>
          </section>

          <section className="mo-section" aria-labelledby="mo-ai-h">
            <h2 id="mo-ai-h" className="t-section">
              L’assistant
            </h2>
            <div className="mo-kpis mo-kpis--ai">
              {view.assistant.map((k) => (
                <Kpi key={k.label} assistant {...k} />
              ))}
            </div>
          </section>

          <section className="mo-section" aria-labelledby="mo-rec-h">
            <h2 id="mo-rec-h" className="t-section">
              Par recruteur
            </h2>
            <div className="mo-table-wrap">
              <table className="mo-table">
                <caption className="sr-only">Activité par recruteur, {p.label}</caption>
                <thead>
                  <tr>
                    <th scope="col">Recruteur</th>
                    <th scope="col">Projets</th>
                    <th scope="col">Messages</th>
                    <th scope="col">Réponse</th>
                    <th scope="col">Entretiens</th>
                    <th scope="col">Embauches</th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((r) => (
                    <tr key={r.id} className={team === r.id ? "is-current" : undefined}>
                      <th scope="row">{r.name}</th>
                      <td>{r.campaigns}</td>
                      <td>{formatNumber(r.messages)}</td>
                      <td>{r.rate} %</td>
                      <td>{r.interviews}</td>
                      <td>{r.hires}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <span className="t-note muted">{view.note}</span>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
