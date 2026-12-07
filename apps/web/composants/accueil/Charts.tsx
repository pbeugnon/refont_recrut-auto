import type { SeriesPoint } from "../../domaine/accueil";

// Speedway 00 · the mini-charts of « Votre recrutement en chiffres »: 8 weeks, this one last.
// Drawn for the eye (hidden from screen readers), the 8 values are given in words in the caption;
// the mouse reads each week in a tooltip, as in the mockup.

const W = 220;
const H = 36;
const PAD = 4.2;

interface Props {
  points: SeriesPoint[];
  /** « Taux de réponse par semaine, 8 dernières semaines ». */
  label: string;
}

function Caption({ label, points }: Props) {
  return <figcaption className="sr-only">{`${label} : ${points.map((p) => p.text).join(" ; ")}.`}</figcaption>;
}

/**
 * Cards 1 and 2: a line through the weeks that have a value; a dotted line bridges the weeks
 * without one (no message sent, no interview), so the trend still reads; a week alone is a dot.
 */
export function LineChart({ points, label }: Props) {
  const known = points.flatMap((p, i) => (p.value === null ? [] : [{ i, v: p.value }]));
  const values = known.map((k) => k.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = W / Math.max(1, points.length - 1);
  const x = (i: number) => i * step;
  const y = (v: number) => (max === min ? H / 2 : H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD));
  const runs: { i: number; v: number }[][] = [];
  for (const k of known) {
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1].i === k.i - 1) run.push(k);
    else runs.push([k]);
  }
  const last = known[known.length - 1];
  // The drawing stretches with the card: the dots are laid over it in HTML, so they stay round.
  const at = (i: number, v: number) => ({ left: `${(x(i) / W) * 100}%`, top: `${(y(v) / H) * 100}%` });
  return (
    <figure className="ac-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {runs.slice(1).map((r, n) => {
          const from = runs[n][runs[n].length - 1];
          return (
            <path
              key={`gap-${r[0].i}`}
              className="ac-chart__gap"
              d={`M${x(from.i).toFixed(1)} ${y(from.v).toFixed(1)} L${x(r[0].i).toFixed(1)} ${y(r[0].v).toFixed(1)}`}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
        {runs
          .filter((r) => r.length > 1)
          .map((r) => (
            <path
              key={r[0].i}
              className="ac-chart__line"
              d={r.map((k, j) => `${j ? "L" : "M"}${x(k.i).toFixed(1)} ${y(k.v).toFixed(1)}`).join(" ")}
              vectorEffect="non-scaling-stroke"
            />
          ))}
      </svg>
      <span className="ac-chart__marks" aria-hidden="true">
        {runs
          .filter((r) => r.length === 1 && r[0] !== last)
          .map((r) => (
            <span key={r[0].i} className="ac-chart__dot" style={at(r[0].i, r[0].v)} />
          ))}
        {last && <span className="ac-chart__dot ac-chart__dot--last" style={at(last.i, last.v)} />}
        {points.map((p, i) => p.value !== null && <span key={p.start} className="ac-chart__hit" style={at(i, p.value)} title={p.text} />)}
      </span>
      <Caption label={label} points={points} />
    </figure>
  );
}

/** Cards 3 and 4: one bar per week, the highest at full height; this week is the last bar. */
export function BarChart({ points, label }: Props) {
  const max = Math.max(0, ...points.map((p) => p.value ?? 0));
  return (
    <figure className="ac-chart">
      <span className="ac-bars" aria-hidden="true">
        {points.map((p, i) => {
          const v = p.value ?? 0;
          const cls = ["ac-bars__bar", v ? "" : "is-empty", i === points.length - 1 ? "is-now" : ""].filter(Boolean).join(" ");
          return <span key={p.start} className={cls} title={p.text} style={v && max ? { height: `${(v / max) * 100}%` } : undefined} />;
        })}
      </span>
      <Caption label={label} points={points} />
    </figure>
  );
}
