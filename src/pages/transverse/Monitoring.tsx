import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../../components/AppShell";
import { displayTitle } from "../../components/portrait/Portrait";
import { useToast } from "../../components/Toast";
import { BarList, SplitBar, WeeklyBars, type Week } from "../../components/transverse/charts";
import { MenuButton } from "../../components/transverse/Menus";
import { useStore } from "../../data/store";
import { formatDayMonth } from "../../lib/dates";
import { formatNumber } from "../../lib/transverse/text";

// 19 · Monitoring. Demo figures from the mockup (30 days, whole team), scaled by the filters so
// that the screen reacts like the real one: period, recruiter and campaign each weigh on the
// activity figures. The base of profiles is global and does not follow them. The number of
// campaigns of the demo recruiter comes from the store. « Exporter » downloads a CSV.
// No analysis by school (Diplôme sensible).
// TODO(Q23): who can see this screen (sponsor, managers, recruiters)? Should recruiters see « Par recruteur »?

const DAY = 86_400_000;

const PERIODS = [
  { id: "7", label: "7 derniers jours", short: "7 jours", days: 7, factor: 0.24 },
  { id: "30", label: "30 derniers jours", short: "30 jours", days: 30, factor: 1 },
  { id: "90", label: "90 derniers jours", short: "90 jours", days: 90, factor: 2.7 },
  { id: "all", label: "Depuis le début", short: "depuis le début", days: Infinity, factor: 5.1 },
];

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

const BASE = {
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
};

/** Mondays of the last eight complete weeks. */
function lastWeeks(): number[] {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const monday = d.getTime() - ((d.getDay() + 6) % 7) * DAY;
  return Array.from({ length: 8 }, (_, i) => monday - (8 - i) * 7 * DAY);
}

function Kpi({ label, value, delta, assistant }: { label: string; value: string; delta: string; assistant?: boolean }) {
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
  const [period, setPeriod] = useState("30");
  const [team, setTeam] = useState("all");
  const [campaignId, setCampaignId] = useState("all");

  const p = PERIODS.find((x) => x.id === period) ?? PERIODS[1];
  const launched = campaigns.filter((c) => c.status !== "scoping");
  const mine = campaigns.filter((c) => c.status === "active" || c.status === "searching").length;
  const mineInPeriod = launched.filter((c) => c.launchedAt && Date.now() - c.launchedAt <= p.days * DAY).length;

  const rows = [{ ...PIERRE, campaigns: mine }, ...OTHERS];
  const activeCampaigns = team === "all" ? rows.reduce((n, r) => n + r.campaigns, 0) : rows.find((r) => r.id === team)?.campaigns ?? 0;
  const newCampaigns = team === "all" || team === "pierre" ? mineInPeriod : 0;

  // Share of the activity selected by the filters: a recruiter's part of the messages, then one
  // campaign among that recruiter's (or the team's) campaigns.
  const row = rows.find((r) => r.id === team);
  const teamShare = row ? row.messages / TEAM_30.messages : 1;
  const campaignShare = campaignId === "all" ? 1 : 1 / Math.max(2, activeCampaigns);
  const share = teamShare * campaignShare;
  const scale = (n: number, f = p.factor * share) => Math.round(n * f);
  const k = {
    messages: scale(TEAM_30.messages),
    rate: row ? row.rate : TEAM_30.rate,
    interviews: scale(TEAM_30.interviews),
    thirdInterviews: scale(TEAM_30.thirdInterviews),
    hires: scale(TEAM_30.hires),
  };
  const funnel = FUNNEL.map((f) => ({ ...f, value: scale(f.value) }));
  const tableRows = rows.map((r) => ({
    ...r,
    messages: scale(r.messages, p.factor * campaignShare),
    interviews: scale(r.interviews, p.factor * campaignShare),
    hires: scale(r.hires, p.factor * campaignShare),
  }));

  const weeks: Week[] = useMemo(
    () => lastWeeks().map((start, i) => ({ start, sent: Math.round(WEEKLY[i][0] * share), replies: Math.round(WEEKLY[i][1] * share) })),
    [share],
  );
  const weekMax = Math.max(10, Math.ceil(Math.max(...weeks.map((w) => w.sent)) / 10) * 10 + 10);
  const now = new Date();

  const exportCsv = () => {
    const lines = [
      ["Speedway · Monitoring", p.label, `Données au ${formatDayMonth(now.getTime())}`],
      [],
      ["Chiffre", "Valeur"],
      ["Campagnes actives", activeCampaigns],
      ["Messages envoyés", k.messages],
      ["Taux de réponse", `${k.rate} %`],
      ["Entretiens menés", k.interviews],
      ["Embauches", k.hires],
      ["Approche → offre (médiane)", "24 j"],
      [],
      ["Entonnoir", "Profils"],
      ...funnel.map((f) => [f.label, f.value]),
      [],
      ["Recruteur", "Campagnes", "Messages", "Réponse", "Entretiens", "Embauches"],
      ...tableRows.map((r) => [r.name, r.campaigns, r.messages, `${r.rate} %`, r.interviews, r.hires]),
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

  return (
    <AppShell mobileTitle="Monitoring">
      <main className="page">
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
                    {team === "all" ? "Toute l’équipe" : rows.find((r) => r.id === team)?.name} <span aria-hidden="true">▾</span>
                  </>
                }
                items={[
                  { key: "all", label: "Toute l’équipe", checked: team === "all", onSelect: () => setTeam("all") },
                  ...rows.map((r) => ({ key: r.id, label: r.name, checked: team === r.id, onSelect: () => setTeam(r.id) })),
                ]}
              />
              <MenuButton
                className="tv-filter"
                menuLabel="Campagnes"
                radio
                align="end"
                label={
                  <>
                    {campaignId === "all" ? "Toutes les campagnes" : displayTitle(launched.find((c) => c.id === campaignId)?.title) ?? "Sans titre"}{" "}
                    <span aria-hidden="true">▾</span>
                  </>
                }
                items={[
                  { key: "all", label: "Toutes les campagnes", checked: campaignId === "all", onSelect: () => setCampaignId("all") },
                  ...launched.map((c) => ({
                    key: c.id,
                    label: displayTitle(c.title) ?? "Sans titre",
                    checked: campaignId === c.id,
                    onSelect: () => setCampaignId(c.id),
                  })),
                ]}
              />
              <button type="button" className="btn btn--quiet btn--small mo-export" onClick={exportCsv}>
                Exporter
              </button>
            </div>
          </div>

          <section aria-label="Chiffres clés" className="mo-kpis">
            <Kpi label="Campagnes actives" value={String(activeCampaigns)} delta={`+${newCampaigns} sur la période`} />
            <Kpi label="Messages envoyés" value={formatNumber(k.messages)} delta="+18 % vs période précédente" />
            <Kpi label="Taux de réponse" value={`${k.rate} %`} delta="+4 points" />
            <Kpi label="Entretiens menés" value={String(k.interviews)} delta={`dont ${k.thirdInterviews} entretien${k.thirdInterviews > 1 ? "s" : ""} 3`} />
            <Kpi label="Embauches" value={String(k.hires)} delta="2 offres en signature" />
            <Kpi label="Approche → offre" value="24 j" delta="délai médian, −3 j" />
          </section>

          <div className="mo-grid mo-grid--wide">
            <section className="mo-card" aria-labelledby="mo-funnel-h">
              <div className="mo-card__head">
                <h2 id="mo-funnel-h" className="mo-h3">
                  {campaignId === "all" ? "Entonnoir, toutes campagnes" : "Entonnoir de la campagne"}
                </h2>
                <span className="t-note muted">{p.short}</span>
              </div>
              <BarList items={funnel} />
              <span className="t-note muted">
                De l’approche à la réponse : 34 % · de la réponse à l’entretien : 50 % · de l’offre à l’embauche : 60 %
              </span>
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
              <WeeklyBars weeks={weeks} max={weekMax} />
            </section>
          </div>

          <section className="mo-section" aria-labelledby="mo-base-h">
            <div className="mo-section__head">
              <h2 id="mo-base-h" className="t-section">
                La base de profils
              </h2>
              <span className="t-note muted">
                <b className="ink mo-total">{formatNumber(BASE.total)} profils</b> · +{formatNumber(BASE.growth)} sur 30 jours ·{" "}
                <Link to="/profils" className="mo-link">
                  Ouvrir la base
                </Link>
              </span>
            </div>
            <div className="mo-grid">
              <div className="mo-card">
                <h3 className="mo-h3">Séniorité</h3>
                <BarList items={BASE.seniority} />
              </div>
              <div className="mo-card">
                <h3 className="mo-h3">Localisation · 5 premières</h3>
                <BarList items={BASE.locations} />
                <span className="t-note muted">Autres régions et étranger : {formatNumber(BASE.otherLocations)}</span>
              </div>
              <div className="mo-card">
                <h3 className="mo-h3">Secteurs · 5 premiers</h3>
                <BarList items={BASE.sectors} />
              </div>
              <div className="mo-card">
                <h3 className="mo-h3">Fraîcheur des profils</h3>
                <SplitBar
                  ariaLabel="58 pour cent des profils lus il y a moins de 3 mois, 29 pour cent entre 3 et 12 mois, 13 pour cent il y a plus d’un an"
                  parts={[
                    { label: "Lu il y a moins de 3 mois", percent: 58, tone: "chart" },
                    { label: "3 à 12 mois", percent: 29, tone: "tint-1" },
                    { label: "Plus d’un an", percent: 13, tone: "tint-2" },
                  ]}
                />
                <span className="t-note muted">Situation : 9 % dans une campagne · 2 % mis de côté · 89 % jamais contactés</span>
              </div>
              <div className="mo-card mo-card--full">
                <h3 className="mo-h3">Compétences les plus présentes</h3>
                <ul className="mo-tags">
                  {BASE.skills.map((s) => (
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
              <Kpi assistant label="Brouillons envoyés sans retouche" value="41 %" delta="59 % personnalisés par le recruteur" />
              <Kpi assistant label="Lectures de réponse corrigées" value="4 %" delta="« Changer » utilisé 2 fois sur 46" />
              <Kpi assistant label="Champs compris par cadrage" value="9,2 / 11" delta="en 4 messages en moyenne" />
              <Kpi assistant label="Comptes rendus sans transcription" value="2" delta="enregistrement refusé" />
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
                    <th scope="col">Campagnes</th>
                    <th scope="col">Messages</th>
                    <th scope="col">Réponse</th>
                    <th scope="col">Entretiens</th>
                    <th scope="col">Embauches</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((r) => (
                    <tr key={r.id} className={team === r.id ? "is-current" : undefined}>
                      <th scope="row">{r.name}</th>
                      <td>{r.campaigns}</td>
                      <td>{r.messages}</td>
                      <td>{r.rate} %</td>
                      <td>{r.interviews}</td>
                      <td>{r.hires}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <span className="t-note muted">Chiffres d’exemple pour la maquette.</span>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
