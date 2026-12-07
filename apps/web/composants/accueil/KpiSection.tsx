import { useMemo, useState } from "react";
import { PERIODS, kpisOf, type HomeScope, type Kpi, type Period } from "../../domaine/accueil";
import { BarChart, LineChart } from "./Charts";
import { IconTrendDown, IconTrendUp } from "./icons";

// Speedway 00 · « Votre recrutement en chiffres »: period (Cette semaine / 30 derniers jours /
// Trimestre) and four cards. The period changes figures, trends and notes; the mini-charts always
// show 8 weeks, as their labels say.

function KpiCard({ kpi }: { kpi: Kpi }) {
  const { figure, trend, chart } = kpi;
  return (
    <div className={kpi.assistant ? "ac-kpi ac-kpi--ai" : "ac-kpi"}>
      <span className="ac-kpi__label">{kpi.label}</span>
      <span className="ac-kpi__value">
        {figure ? (
          <>
            {figure.main}
            {figure.unit && <small>{figure.unit}</small>}
            {figure.tail}
          </>
        ) : (
          "—"
        )}
      </span>
      <span className="ac-kpi__trend">
        {trend.dir === "up" && <IconTrendUp />}
        {trend.dir === "down" && <IconTrendDown />}
        {trend.text}
      </span>
      {chart.kind === "line" ? <LineChart points={chart.points} label={chart.label} /> : <BarChart points={chart.points} label={chart.label} />}
      <span className="ac-kpi__note">{kpi.note}</span>
    </div>
  );
}

export function KpiSection({ scope }: { scope: HomeScope }) {
  const [period, setPeriod] = useState<Period>("30");
  // Said once the recruiter changes the period, not on arrival.
  const [announce, setAnnounce] = useState("");
  const kpis = useMemo(() => kpisOf(scope, period), [scope, period]);

  const choose = (p: (typeof PERIODS)[number]) => {
    setPeriod(p.id);
    setAnnounce(p.status);
  };

  return (
    <section className="ac-zone ac-kpi-sec" aria-labelledby="ac-kpi-t">
      <div className="ac-zone__head ac-zone__head--kpi">
        <h2 id="ac-kpi-t" className="ac-h2">
          Votre recrutement en chiffres
        </h2>
        <div role="group" aria-label="Période" className="ac-period">
          {PERIODS.map((p) => (
            <button key={p.id} type="button" className="ac-seg" aria-pressed={p.id === period} onClick={() => choose(p)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      <div className="ac-kpis">
        {kpis.map((k) => (
          <KpiCard key={k.id} kpi={k} />
        ))}
      </div>
    </section>
  );
}
