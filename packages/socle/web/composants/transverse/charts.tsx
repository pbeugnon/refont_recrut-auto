import { useState } from "react";
import { formatDayMonthShort } from "../../../domaine/dates";
import { formatNumber } from "../../../domaine/transverse/text";

// Plain CSS charts for 19 · Monitoring. One blue hue only (--color-chart and its two tints,
// palette checked for colour blindness); the brick stays for the assistant. Every chart has
// its values in text for screen readers.

export interface Bar {
  label: string;
  value: number;
}

/** Horizontal bars: label, bar, value. The list itself carries the numbers. */
export function BarList({ items, max }: { items: Bar[]; max?: number }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="mo-bars">
      {items.map((it) => (
        <li key={it.label} className="mo-bar">
          <span className="mo-bar__label">{it.label}</span>
          <span className="mo-bar__track" aria-hidden="true">
            <span className="mo-bar__fill" style={{ width: `${(it.value / top) * 100}%` }} />
          </span>
          <span className="mo-bar__value">{formatNumber(it.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export interface Week {
  start: number;
  sent: number;
  replies: number;
}

/** Messages sent per week, stacked: with a reply (dark) and without (light). Tooltip on hover or focus. */
export function WeeklyBars({ weeks, max }: { weeks: Week[]; max: number }) {
  const [active, setActive] = useState<number>();
  const rates = weeks.map((w) => (w.sent ? Math.round((w.replies / w.sent) * 100) : 0));
  const summary = `Messages envoyés par semaine, de ${Math.min(...weeks.map((w) => w.sent))} à ${Math.max(...weeks.map((w) => w.sent))}, avec une part de réponses entre ${Math.min(...rates)} et ${Math.max(...rates)} pour cent`;
  let prevMonth = -1;
  const labels = weeks.map((w) => {
    const m = new Date(w.start).getMonth();
    const label = m !== prevMonth ? formatDayMonthShort(w.start) : String(new Date(w.start).getDate());
    prevMonth = m;
    return label;
  });

  return (
    <div className="mo-weeks">
      <p className="sr-only">{summary}.</p>
      <div className="mo-weeks__axis" aria-hidden="true">
        <span>{max}</span>
        <span>{max / 2}</span>
        <span>0</span>
      </div>
      <div className="mo-weeks__plot" role="group" aria-label="Détail par semaine">
        {weeks.map((w, i) => (
          <div
            key={w.start}
            className="mo-col"
            role="img"
            tabIndex={0}
            aria-label={`Semaine du ${formatDayMonthShort(w.start)} : ${w.sent} envoyés, ${w.replies} réponses`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(undefined)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(undefined)}
          >
            <span className="mo-col__none" style={{ height: `${((w.sent - w.replies) / max) * 100}%` }} />
            <span className="mo-col__replied" style={{ height: `${(w.replies / max) * 100}%` }} />
            {active === i && (
              <span className="mo-tip" aria-hidden="true">
                Sem. du {formatDayMonthShort(w.start)}
                <br />
                <b>{w.sent} envoyés</b> · {w.replies} réponses
              </span>
            )}
          </div>
        ))}
      </div>
      <span aria-hidden="true" />
      <div className="mo-weeks__labels" aria-hidden="true">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </div>
  );
}

export interface Part {
  label: string;
  percent: number;
  tone: "chart" | "tint-1" | "tint-2";
}

/** A single bar split in parts (freshness of the base), with its legend. */
export function SplitBar({ parts, ariaLabel }: { parts: Part[]; ariaLabel: string }) {
  return (
    <>
      <div className="mo-split" role="img" aria-label={ariaLabel}>
        {parts.map((p) => (
          <span key={p.label} className={`mo-split__part mo-tone--${p.tone}`} style={{ width: `${p.percent}%` }} />
        ))}
      </div>
      <ul className="mo-legend" aria-hidden="true">
        {parts.map((p) => (
          <li key={p.label}>
            <span className={`mo-swatch mo-tone--${p.tone}`} />
            {p.label} · <b className="ink">{p.percent} %</b>
          </li>
        ))}
      </ul>
    </>
  );
}
