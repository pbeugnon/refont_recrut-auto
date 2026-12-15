import type { ReactNode } from "react";
import { formatNumber } from "../../../../packages/socle/domaine/transverse/text";
import type { Bar, BudgetRow } from "../../domaine/monitoring";

// The charts of 19 · Monitoring (maquette pages 40-42). Ink bars on a linen track; brick only
// where the screen says why (the mode the assistant recommends, a weak point). Every chart is a
// table, so screen readers and the export read the same numbers; the bars are decoration.

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** The six months ending with the current one (« juil. » … « déc. »). */
export function lastMonths(now = new Date()): string[] {
  return Array.from({ length: 6 }, (_, i) => MONTHS[(now.getMonth() - 5 + i + 12) % 12]);
}

/** Six months as a line; each point gives its value on hover, the list gives them to screen readers. */
export function Sparkline({ values, unit, label }: { values: number[]; unit?: string; label: string }) {
  const months = lastMonths();
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const y = (v: number) => (hi === lo ? 50 : 88 - ((v - lo) / (hi - lo)) * 76);
  const x = (i: number) => (i / (values.length - 1)) * 100;
  const text = (v: number) => `${formatNumber(v)}${unit ? ` ${unit}` : ""}`;
  return (
    <div className="mon-spark">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} vectorEffect="non-scaling-stroke" />
      </svg>
      {values.map((v, i) => (
        <span
          key={months[i]}
          className={`mon-spark__pt${i === values.length - 1 ? " is-last" : ""}`}
          style={{ left: `${x(i)}%`, top: `${y(v)}%` }}
          title={`${months[i]} : ${text(v)}`}
          aria-hidden="true"
        />
      ))}
      <ul className="sr-only" aria-label={`${label}, six derniers mois`}>
        {values.map((v, i) => (
          <li key={months[i]}>
            {months[i]} : {text(v)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars as a table: label, bar, value. */
export function BarTable({ items, caption, max, wideLabel }: { items: Bar[]; caption: string; max?: number; wideLabel?: boolean }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <table className={`mon-bars${wideLabel ? " mon-bars--wide" : ""}`}>
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {items.map((it) => (
          <tr key={it.label}>
            <th scope="row">{it.label}</th>
            <td className="mon-bars__track" aria-hidden="true">
              <span className={`mon-bars__fill${it.flag ? " is-flag" : ""}`} style={{ width: `${Math.max(1.5, (it.value / top) * 100)}%` }} />
            </td>
            <td className="mon-bars__value">{it.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** From the need to the signature: one step per tile, the passage between them. */
export function Funnel({ steps, passages }: { steps: { label: string; value: number }[]; passages: number[] }) {
  return (
    <ol className="mon-funnel">
      {steps.map((s, i) => (
        <li key={s.label} className={`mon-funnel__step${i === steps.length - 1 ? " is-last" : ""}`}>
          {i > 0 && (
            <span className="mon-funnel__pass">
              <span aria-hidden="true">›</span>
              <span className="sr-only">passage à cette étape : </span>
              {passages[i - 1]} %
            </span>
          )}
          <span className="mon-funnel__tile">
            <b>{formatNumber(s.value)}</b>
            <span>{s.label}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The client's budget against the market's range, on a scale shared by both. */
export function GapBar({ row, under }: { row: BudgetRow; under: boolean }) {
  const lo = Math.min(row.budget[0], row.market[0]) * 0.8;
  const hi = Math.max(row.budget[1], row.market[1]) * 1.15;
  const at = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <span className="mon-gap" aria-hidden="true">
      <span className="mon-gap__market" style={{ left: `${at(row.market[0])}%`, width: `${at(row.market[1]) - at(row.market[0])}%` }} />
      <span className={`mon-gap__budget${under ? " is-under" : ""}`} style={{ left: `${at(row.budget[0])}%`, width: `${at(row.budget[1]) - at(row.budget[0])}%` }} />
    </span>
  );
}

/** A note of the assistant: the « r » and its sentence. */
export function AssistantNote({ children }: { children: ReactNode }) {
  return (
    <p className="mon-note">
      <span className="avatar-r mon-note__r" aria-hidden="true">
        r
      </span>
      <span>
        <span className="sr-only">L’assistant : </span>
        {children}
      </span>
    </p>
  );
}

/** A status in words, with a warning sign when it asks for action. */
export function Status({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return (
    <span className={`mon-status${warn ? " is-warn" : ""}`}>
      {warn && (
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
          <path d="M8 1.8 15 14H1L8 1.8Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M8 6.2v3.6M8 11.6v.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
      {children}
    </span>
  );
}
