import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../../../packages/socle/web/composants/AppShell";
import { useToast } from "../../../packages/socle/web/composants/Toast";
import { MenuButton } from "../../../packages/socle/web/composants/transverse/Menus";
import { useStore } from "../../../packages/socle/web/data/store";
import { useBaseStats, useBaseStatus } from "../../../modules/sourcing/web/lib/base/client";
import { formatDayMonth } from "../../../packages/socle/domaine/dates";
import { formatNumber } from "../../../packages/socle/domaine/transverse/text";
import { AssistantNote, BarTable, Funnel, GapBar, Sparkline, Status } from "../composants/monitoring/charts";
import {
  CLIENT_LIST,
  CONTRACTS,
  PERIODS,
  SLOW_VALIDATION,
  csvLines,
  monitoringView,
  passages,
  rangeText,
  type ContractId,
  type PeriodId,
} from "../domaine/monitoring";
import "../styles/speedway-monitoring.css";

// 19 · Monitoring, maquette « Monitoring » (pages 40-42): what Speedway changes for the team, from
// the need to the signature. With the Speedway base (npm run base, /api/base), the figures it
// knows come from it (positions filled, reply rate, funnel, base, two assistant rates, recruiters);
// the rest are the mockup's figures, scaled by the filters (apps/web/domaine/monitoring.ts).
// « Exporter » downloads every table as CSV. No analysis by school (Diplôme sensible).
// TODO(Q23): who can see this screen (sponsor, managers, recruiters)? Should recruiters see « Par recruteur »?

type Part = { text: string; strong?: boolean };
const Sentence = ({ parts }: { parts: Part[] }) => (
  <>
    {parts.map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
  </>
);

function csvCell(v: string | number): string {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function Arrow({ trend }: { trend: "up" | "down" | "flat" }) {
  if (trend === "flat") return null;
  return (
    <svg className="mon-kpi__arrow" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={trend === "up" ? "M6 10V2M2.5 5.5 6 2l3.5 3.5" : "M6 2v8M2.5 6.5 6 10l3.5-3.5"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Monitoring() {
  const { campaigns } = useStore();
  const toast = useToast();
  const [period, setPeriod] = useState<PeriodId>("90");
  const [team, setTeam] = useState("all");
  const [client, setClient] = useState("all");
  const [contract, setContract] = useState<ContractId>("all");
  const { status } = useBaseStatus();
  const p = PERIODS.find((x) => x.id === period) ?? PERIODS[1];
  const stats = useBaseStats(status ? { period: p.stats, team, campaign: "all" } : null);
  // With the base, nothing is shown before its first figures (no flash of the demo ones).
  const waiting = status === undefined || (status !== null && !stats.data && !stats.error);

  const store = useMemo(
    () => ({
      scoping: campaigns.filter((c) => c.status === "scoping").length,
      searching: campaigns.filter((c) => c.status === "searching").length,
      active: campaigns.filter((c) => c.status === "active").length,
    }),
    [campaigns],
  );
  const baseNote = `Base fictive Speedway : ${formatNumber(status?.counts.campaigns ?? 0)} projets et ${formatNumber(status?.counts.profiles ?? 0)} profils (npm run base)${period === "365" ? ", comptés depuis le début pour « 12 mois »" : ""}. Les autres chiffres sont ceux de la maquette.`;
  const v = useMemo(() => monitoringView({ period, team, client, contract }, stats.data, store, baseNote), [period, team, client, contract, stats.data, store, baseNote]);

  const now = new Date();
  const when = `${formatDayMonth(now.getTime())}, ${now.getHours()} h`;
  const teamName = team === "all" ? "Toute l’équipe" : (v.recruiterChoices.find((r) => r.id === team)?.name ?? "Toute l’équipe");
  const clientName = client === "all" ? "Tous les clients" : (CLIENT_LIST.find((c) => c.id === client)?.name ?? "Tous les clients");
  const contractName = CONTRACTS.find((c) => c.id === contract)?.label ?? "CDI et missions";
  const steps = passages(v.funnel);

  const exportCsv = () => {
    const csv = "﻿" + csvLines(v, when).map((l) => l.map(csvCell).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    const name = `speedway-monitoring-${p.id === "365" ? "12-mois" : `${p.id}-jours`}.csv`;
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
          <div className="mon">
            <h1 className="t-title">Monitoring</h1>
            <span className="t-note muted" role="status">
              Calcul des chiffres de la base…
            </span>
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell mobileTitle="Monitoring">
      <main className="page" aria-busy={stats.loading}>
        <div className="mon">
          <header className="mon-head">
            <div className="mon-head__text">
              <h1 className="t-title">Monitoring</h1>
              <span className="mon-sub">
                Diametral · {team === "all" ? "toute l’équipe" : teamName} · données au {when}
              </span>
            </div>
            <div role="group" aria-label="Filtres" className="mon-filters">
              <div role="group" aria-label="Période" className="mon-seg">
                {PERIODS.map((x) => (
                  <button key={x.id} type="button" aria-pressed={x.id === period} onClick={() => setPeriod(x.id)}>
                    {x.label}
                  </button>
                ))}
              </div>
              <MenuButton
                className="tv-filter mon-filter"
                menuLabel="Équipe"
                radio
                label={
                  <>
                    {teamName} <span aria-hidden="true">▾</span>
                  </>
                }
                items={[
                  { key: "all", label: "Toute l’équipe", checked: team === "all", onSelect: () => setTeam("all") },
                  ...v.recruiterChoices.map((r) => ({ key: r.id, label: r.name, checked: team === r.id, onSelect: () => setTeam(r.id) })),
                ]}
              />
              <MenuButton
                className="tv-filter mon-filter"
                menuLabel="Clients"
                radio
                label={
                  <>
                    {clientName} <span aria-hidden="true">▾</span>
                  </>
                }
                items={[
                  { key: "all", label: "Tous les clients", checked: client === "all", onSelect: () => setClient("all") },
                  ...CLIENT_LIST.map((c) => ({ key: c.id, label: c.name, checked: client === c.id, onSelect: () => setClient(c.id) })),
                ]}
              />
              <MenuButton
                className="tv-filter mon-filter"
                menuLabel="Contrats"
                radio
                align="end"
                label={
                  <>
                    {contractName} <span aria-hidden="true">▾</span>
                  </>
                }
                items={CONTRACTS.map((c) => ({ key: c.id, label: c.label, checked: contract === c.id, onSelect: () => setContract(c.id) }))}
              />
              <button type="button" className="btn btn--secondary mon-export" onClick={exportCsv}>
                Exporter
              </button>
            </div>
          </header>

          <p className="mon-summary">
            <Sentence parts={v.summary} />
          </p>

          <section aria-label="Chiffres clés">
            <div className="mon-kpis">
              {v.kpis.map((k) => (
                <article key={k.id} className={`mon-kpi${k.assistant ? " mon-kpi--ai" : ""}`} aria-label={k.label}>
                  <h2 className="mon-kpi__label">{k.label}</h2>
                  <b className="mon-kpi__value">
                    {k.value}
                    {k.unit && <small>{k.unit === "%" ? " %" : ` ${k.unit}`}</small>}
                  </b>
                  <span className="mon-kpi__delta">
                    <Arrow trend={k.trend} />
                    {k.delta}
                  </span>
                  <Sparkline values={k.series} unit={k.unit === "j" ? "j" : k.unit} label={k.label} />
                  <span className="mon-kpi__foot">{k.foot}</span>
                </article>
              ))}
            </div>
            <p className="mon-fine">Courbes : 6 derniers mois, valeur au survol. Chaque évolution est aussi écrite en toutes lettres.</p>
          </section>

          <section className="mon-section" aria-labelledby="mon-q-h">
            <div className="mon-section__head">
              <h2 id="mon-q-h" className="t-section">
                La qualification des besoins
              </h2>
              <span className="mon-aside">{v.qualification.scoped} besoins cadrés sur la période</span>
            </div>
            <div className="mon-tiles">
              {v.qualification.tiles.map((t, i) => (
                <div key={t.text} className={`mon-tile${i === 0 ? " mon-tile--ink" : ""}`}>
                  <b>{t.value}</b>
                  <span>{t.text}</span>
                </div>
              ))}
            </div>
            <div className="mon-grid">
              <div className="mon-card">
                <h3 className="mon-h3">Comment les besoins sont cadrés</h3>
                <BarTable items={v.qualification.modes} caption="Nombre de besoins, par mode de saisie" />
                <span className="mon-fine">Nombre de besoins, par mode de saisie</span>
              </div>
              <div className="mon-card">
                <h3 className="mon-h3">Jusqu’au 1er entretien, selon le mode</h3>
                <BarTable items={v.qualification.delays} caption="Délai médian entre le lancement et le premier entretien, par mode" />
                <span className="mon-fine">Délai médian entre le lancement et le premier entretien</span>
              </div>
            </div>
            <div className="mon-card">
              <div className="mon-card__head">
                <h3 className="mon-h3">Ce que couvrent les cadrages</h3>
                <span className="mon-fine">Part des cadrages où le sujet a été abordé · guide en 8 sujets</span>
              </div>
              <div className="mon-cover">
                <BarTable items={v.qualification.coverage} caption="Part des cadrages où chaque sujet a été abordé" max={100} wideLabel />
                <div className="mon-cover__notes">
                  <AssistantNote>
                    <b>Ce qui donnera envie au candidat</b> est le sujet le plus oublié. Quand il est renseigné, les approches obtiennent <b>31 %</b> de réponse, contre <b>19 %</b> sinon.
                  </AssistantNote>
                  <AssistantNote>Je l’ajoute en tête des rappels pendant les prochaines réunions de cadrage, sauf avis contraire.</AssistantNote>
                  <span className="mon-fine">En brique : les sujets abordés dans moins de 55 % des cadrages.</span>
                </div>
              </div>
            </div>
          </section>

          <section className="mon-section" aria-labelledby="mon-f-h">
            <div className="mon-section__head">
              <h2 id="mon-f-h" className="t-section">
                Du besoin à la signature
              </h2>
              <span className="mon-aside">
                {client === "all" ? "Toutes campagnes" : clientName}, {p.long} · le pourcentage indique le passage à l’étape suivante
              </span>
            </div>
            <Funnel steps={v.funnel} passages={steps} />
            <div className="mon-grid">
              <div className="mon-card">
                <h3 className="mon-h3">
                  Où en sont les {v.stagesTotal} campagne{v.stagesTotal > 1 ? "s" : ""}
                </h3>
                <BarTable items={v.stages} caption="Nombre de campagnes par étape aujourd’hui" />
                <span className="mon-fine">Nombre de campagnes par étape aujourd’hui · 3 cadrages prévus cette semaine</span>
              </div>
              <div className="mon-card">
                <h3 className="mon-h3">D’abord en interne</h3>
                <div className="mon-tiles mon-tiles--two">
                  <div className="mon-tile">
                    <b>
                      {v.internal.filled} sur {v.internal.hires}
                    </b>
                    <span>postes pourvus par un consultant Diametral</span>
                  </div>
                  <div className="mon-tile">
                    <b>{v.internal.available}</b>
                    <span>consultants disponibles dans les 30 jours</span>
                  </div>
                </div>
                <AssistantNote>
                  Sur la mission data de la Caisse Rhodanienne, <b>2 consultants disponibles en janvier</b> correspondent. À proposer au client avant de lancer la recherche externe.
                </AssistantNote>
              </div>
            </div>
          </section>

          <section className="mon-section" aria-labelledby="mon-b-h">
            <div className="mon-section__head">
              <h2 id="mon-b-h" className="t-section">
                Budget et marché
              </h2>
              <ul className="mon-legend" aria-hidden="true">
                <li>
                  <i className="mon-sw mon-sw--ink" />
                  Budget client
                </li>
                <li>
                  <i className="mon-sw mon-sw--brick" />
                  Budget sous le marché
                </li>
                <li>
                  <i className="mon-sw mon-sw--market" />
                  Fourchette du marché
                </li>
              </ul>
            </div>
            <div className="mon-card">
              {v.budgets.length ? (
                <div className="mon-table-wrap">
                  <table className="mon-table mon-table--budget">
                    <caption className="sr-only">Budget du client et fourchette du marché, par campagne</caption>
                    <thead>
                      <tr>
                        <th scope="col">Campagne</th>
                        <th scope="col">Budget client</th>
                        <th scope="col">Marché</th>
                        <th scope="col" aria-hidden="true">
                          Écart
                        </th>
                        <th scope="col">Verdict</th>
                        <th scope="col" className="is-num">
                          Réponse
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.budgets.map((b) => (
                        <tr key={b.campaign}>
                          <th scope="row">
                            {b.campaign}
                            <span className="mon-table__sub">{b.detail}</span>
                          </th>
                          <td>{rangeText(b.budget, b.unit)}</td>
                          <td className="muted">{rangeText(b.market, b.unit)}</td>
                          <td aria-hidden="true">
                            <GapBar row={b} under={b.verdict === "Sous le marché"} />
                          </td>
                          <td>
                            <Status warn={b.verdict === "Sous le marché"}>{b.verdict}</Status>
                          </td>
                          <td className="is-num">
                            {b.rate === null ? (
                              <>
                                <span aria-hidden="true">—</span>
                                <span className="sr-only">pas encore d’approche</span>
                              </>
                            ) : (
                              `${b.rate} %`
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mon-fine">Aucune campagne avec un budget pour ces filtres.</p>
              )}
              {v.budgetNote && (
                <AssistantNote>
                  <Sentence parts={v.budgetNote} />
                </AssistantNote>
              )}
            </div>
          </section>

          <section className="mon-section" aria-labelledby="mon-c-h">
            <div className="mon-section__head">
              <h2 id="mon-c-h" className="t-section">
                Par client
              </h2>
              <span className="mon-aside">{p.long} · un client qui valide vite, c’est en moyenne 6 jours gagnés sur la campagne</span>
            </div>
            <div className="mon-card">
              <div className="mon-table-wrap">
                <table className="mon-table">
                  <caption className="sr-only">Besoins et validations par client, {p.long}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Client</th>
                      <th scope="col" className="is-num">
                        Besoins
                      </th>
                      <th scope="col" className="is-num">
                        Validés
                      </th>
                      <th scope="col" className="is-num">
                        Délai de validation
                      </th>
                      <th scope="col" className="is-num">
                        Pourvus
                      </th>
                      <th scope="col" className="is-num">
                        Dont en interne
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.clients.map((c) => (
                      <tr key={c.id} className={client === c.id ? "is-current" : undefined}>
                        <th scope="row">{c.name}</th>
                        <td className="is-num">{c.needs}</td>
                        <td className="is-num">{c.validated}</td>
                        <td className={`is-num${c.validationDays > SLOW_VALIDATION ? " mon-slow" : ""}`}>
                          {c.validationDays} {c.validationDays > 1 ? "jours" : "jour"}
                          {c.validationDays > SLOW_VALIDATION && <span className="sr-only"> (lent)</span>}
                        </td>
                        <td className="is-num">{c.filled}</td>
                        <td className="is-num">{c.internal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <div className="mon-pair">
            <section className="mon-section" aria-labelledby="mon-base-h">
              <div className="mon-section__head">
                <h2 id="mon-base-h" className="t-section">
                  La base face aux besoins
                </h2>
                <Link to="/profils" className="mon-link">
                  Ouvrir la base
                </Link>
              </div>
              <div className="mon-tiles">
                <div className="mon-tile">
                  <b>{formatNumber(v.base.total)}</b>
                  <span>profils · +{formatNumber(v.base.growth)} en 30 jours</span>
                </div>
                <div className="mon-tile">
                  <b>{v.base.consultants}</b>
                  <span>consultants Diametral, dont {v.base.available} disponibles</span>
                </div>
                <div className="mon-tile">
                  <b>{v.base.fresh} %</b>
                  <span>profils lus il y a moins de 3 mois</span>
                </div>
              </div>
              <div className="mon-card">
                <div className="mon-table-wrap">
                  <table className="mon-table mon-table--skills">
                    <caption className="sr-only">Compétences demandées par les campagnes et profils de la base</caption>
                    <thead>
                      <tr>
                        <th scope="col">Compétence</th>
                        <th scope="col" className="is-num">
                          Demandée dans
                        </th>
                        <th scope="col" className="is-num">
                          Profils en base
                        </th>
                        <th scope="col">Couverture</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.skills.map((s) => (
                        <tr key={s.label}>
                          <th scope="row">{s.label}</th>
                          <td className="is-num">
                            {s.campaigns} campagne{s.campaigns > 1 ? "s" : ""}
                          </td>
                          <td className="is-num">{formatNumber(s.profiles)}</td>
                          <td>
                            <Status warn={!s.covered}>{s.covered ? "Bien couverte" : "À enrichir"}</Status>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="mon-fine">Le parcours scolaire n’est jamais utilisé pour classer ni analyser les profils.</p>
            </section>

            <section className="mon-section" aria-labelledby="mon-ai-h">
              <div className="mon-section__head">
                <h2 id="mon-ai-h" className="t-section">
                  L’assistant
                </h2>
                <span className="mon-aside">Est-ce qu’on lui fait confiance ?</span>
              </div>
              <div className="mon-card">
                <BarTable items={v.assistant} caption="Indicateurs de confiance dans l’assistant" max={100} />
                <span className="mon-fine">
                  « Profils proposés retenus » : part des profils cibles suggérés pendant le cadrage que le recruteur a gardés. Une baisse signale un assistant qui challenge trop.
                </span>
              </div>
            </section>
          </div>

          <section className="mon-section" aria-labelledby="mon-r-h">
            <div className="mon-section__head">
              <h2 id="mon-r-h" className="t-section">
                Par recruteur
              </h2>
              <span className="mon-aside">{p.long}</span>
            </div>
            <div className="mon-card">
              <div className="mon-table-wrap">
                <table className="mon-table">
                  <caption className="sr-only">Activité par recruteur, {p.long}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Recruteur</th>
                      <th scope="col" className="is-num">
                        Cadrés
                      </th>
                      <th scope="col" className="is-num">
                        Validés client
                      </th>
                      <th scope="col" className="is-num">
                        1er entretien
                      </th>
                      <th scope="col" className="is-num">
                        Taux de réponse
                      </th>
                      <th scope="col" className="is-num">
                        Pourvus
                      </th>
                      <th scope="col" className="is-num">
                        Temps gagné
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.recruiters.map((r) => (
                      <tr key={r.id} className={team === r.id ? "is-current" : undefined}>
                        <th scope="row">{r.name}</th>
                        <td className="is-num">{r.scoped}</td>
                        <td className="is-num">{r.validated}</td>
                        <td className="is-num">{r.firstInterviewDays} j</td>
                        <td className="is-num">{r.rate} %</td>
                        <td className="is-num">{r.filled}</td>
                        <td className="is-num">{r.hours} h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mon-fine">{v.note} Chaque graphique est aussi un tableau, lu par les lecteurs d’écran et repris dans l’export.</p>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
