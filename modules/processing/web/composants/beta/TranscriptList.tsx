import type { TranscriptLine } from "../../../../../packages/socle/domaine/data/pipeline/types";

// Transcript of an interview (08b live, 09, 09b). Each passage can be reached from the report
// through its timestamp: the line is highlighted, scrolled into view and focused.

export function transcriptLineId(prefix: string, index: number): string {
  return `${prefix}-${index}`;
}

/** Scrolls to the first line spoken at `at` (« 12:40 ») and focuses it. */
export function jumpToLine(prefix: string, lines: TranscriptLine[], at: string) {
  const index = lines.findIndex((l) => l.t === at);
  if (index === -1) return;
  const el = document.getElementById(transcriptLineId(prefix, index));
  if (!el) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
}

interface Props {
  lines: TranscriptLine[];
  prefix: string;
  /** Timestamp of the passage to highlight. */
  highlight?: string;
  /** The last line is being written (live). */
  caret?: boolean;
  label: string;
}

export function TranscriptList({ lines, prefix, highlight, caret, label }: Props) {
  const hl = highlight ? lines.findIndex((l) => l.t === highlight) : -1;
  return (
    <ol className="bt-transcript" aria-label={label}>
      {lines.map((l, i) => (
        <li key={i} id={transcriptLineId(prefix, i)} tabIndex={-1} className={i === hl ? "bt-transcript__line is-hl" : "bt-transcript__line"}>
          <span className="bt-transcript__t">{l.t}</span>
          <span>
            <span className="bt-transcript__who">{l.who}</span>
            <br />
            {l.text}
            {caret && i === lines.length - 1 && <span className="bt-caret" aria-hidden="true" />}
          </span>
        </li>
      ))}
    </ol>
  );
}
