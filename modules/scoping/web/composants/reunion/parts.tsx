import type { ReactNode } from "react";
import { clock, type AgendaMeeting } from "../../../domaine/data/meeting";
import type { LiveTopic } from "../../../domaine/reunion/live";
import type { ScriptLine } from "../../../domaine/reunion/script";
import { renderMarks } from "../../lib/marks";
import { IconPlay, IconTick } from "./icons";

// Pieces shared by the scoping meeting screens: the « Réécouter » timestamps, the rows of the
// fiche, the guide of the 8 topics and the transcript.

// ---------- Réécouter ----------

/** « ▶ 09:45 »: 24 px high, with a 44 px hit area (CSS). There is no audio in the POC: the screens show the passage instead. */
export function ReplayButton({ at, onReplay }: { at: number; onReplay: (at: number) => void }) {
  const t = clock(at);
  return (
    <button type="button" className="rc-ts" aria-label={`Réécouter à ${t}`} onClick={() => onReplay(at)}>
      <IconPlay />
      {t}
    </button>
  );
}

// ---------- Rows of the fiche (01d live, 01e) ----------

export interface FactRow {
  key: string;
  label: string;
  /** **bold** marks the assistant's remark. */
  value: string;
  at?: number;
  /** When the row was last written (01d): the « se pose » animation plays again on each write. */
  writtenAt?: number;
}

export function Facts({
  rows,
  freshKey,
  onReplay,
  label,
}: {
  rows: FactRow[];
  freshKey?: string;
  onReplay: (at: number) => void;
  label?: string;
}) {
  return (
    <dl className="rc-facts" aria-label={label}>
      {rows.map((row) => {
        const fresh = row.key === freshKey;
        return (
          <div key={fresh ? `${row.key}@${row.writtenAt ?? 0}` : row.key} className={fresh ? "rc-fact is-fresh" : "rc-fact"} data-key={row.key}>
            <dt className="rc-fact__label">{row.label}</dt>
            <dd className="rc-fact__value">{renderMarks(row.value)}</dd>
            <dd className="rc-fact__ts">{row.at !== undefined && <ReplayButton at={row.at} onReplay={onReplay} />}</dd>
          </div>
        );
      })}
    </dl>
  );
}

// ---------- Guide de cadrage ----------

const STATE_WORDS: Record<LiveTopic["state"], string> = {
  done: "abordé",
  next: "à aborder maintenant",
  todo: "pas encore abordé",
};

/** The 8 topics: plain before the meeting (01c), checked as they are covered during it (01d). */
export function GuideList({ topics, live = false }: { topics: LiveTopic[]; live?: boolean }) {
  return (
    <ol role="list" className={live ? "rc-guide rc-guide--live" : "rc-guide"}>
      {topics.map((t) => (
        <li key={t.id} className={`rc-topic is-${t.state}`}>
          <span className="rc-topic__dot" aria-hidden="true">
            {t.state === "done" ? <IconTick /> : t.state === "next" ? <span className="rc-topic__core" /> : null}
          </span>
          <span className="rc-topic__text">
            {t.state === "next" ? <b>{t.label}</b> : <span>{t.state === "done" ? (t.doneLabel ?? t.label) : t.label}</span>}
            {live && <span className="sr-only"> : {STATE_WORDS[t.state]}</span>}
            {t.state === "next" && <span className="rc-topic__ask">À poser : « {t.question} »</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---------- Transcript ----------

/** « Hélène Vasseur », « Vous ». */
export function speakerName(meeting: AgendaMeeting | undefined, who: string): string {
  if (who === "me") return "Vous";
  if (who === "?") return "Participant";
  return meeting?.participants.find((p) => p.id === who)?.name ?? who;
}

export function lineId(prefix: string, at: number): string {
  return `${prefix}-${at}`;
}

interface TranscriptProps {
  lines: ScriptLine[];
  meeting: AgendaMeeting | undefined;
  /** Prefix of the ids of the lines (« Réécouter » scrolls to `${prefix}-${at}`). */
  prefix: string;
  label?: string;
  /** The latest marked sentence (01d): peach, as the row it wrote. */
  latestAt?: number;
  /** The passage asked with « Réécouter ». */
  replayAt?: number;
  /** Shown instead of the list while it is empty. */
  empty?: ReactNode;
}

export function Transcript({ lines, meeting, prefix, label, latestAt, replayAt, empty }: TranscriptProps) {
  if (lines.length === 0 && empty) return <>{empty}</>;
  return (
    <ol className="rc-transcript" aria-label={label}>
      {lines.map((l) => {
        const cls = ["rc-line", l.at === latestAt && "is-latest", l.at === replayAt && "is-replay"].filter(Boolean).join(" ");
        return (
          <li key={l.at} id={lineId(prefix, l.at)} tabIndex={-1} className={cls}>
            <span className="rc-line__t">{clock(l.at)}</span>
            <span className="rc-line__body">
              <span className="rc-line__who">{speakerName(meeting, l.who)}</span>
              <br />
              {l.text}
              {l.tag && (
                <span className="rc-cap">
                  <span aria-hidden="true">→ {l.tag}</span>
                  <span className="sr-only">{l.conflict ? " (à vérifier : contredit un autre passage)" : ` (retenu pour la fiche : ${l.tag})`}</span>
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The system setting, or the preference of « Mon compte » (`data-reduce-motion` on <html>). */
export function reducedMotion(): boolean {
  return document.documentElement.dataset.reduceMotion === "true" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Scrolls a line into view and gives it the focus (« Réécouter »). */
export function revealLine(prefix: string, at: number) {
  const el = document.getElementById(lineId(prefix, at));
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
}
