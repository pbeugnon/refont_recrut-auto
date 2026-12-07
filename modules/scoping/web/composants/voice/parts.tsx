import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatElapsed } from "./text";

// Pieces of the voice conversation (08) and of its states (09): the orb, the state line, the
// transcript, the header timer, the inline notices and the toolbar icons. Classes .vo-*
// (src/styles/speedway-vocal.css).

export type VoicePhase =
  | "idle"
  | "speaking"
  | "thinking"
  | "listening"
  | "muted"
  | "paused"
  | "network"
  | "denied"
  | "unavailable";

/** The state line above the orb, always in words (shown in capitals). */
export function stateLine(phase: VoicePhase, canInterrupt: boolean): string {
  switch (phase) {
    case "idle":
      return "Touchez pour parler";
    case "speaking":
      return canInterrupt ? "L’assistant parle · vous pouvez l’interrompre" : "L’assistant parle";
    case "thinking":
      return "Je réfléchis";
    case "listening":
      return "Je vous écoute";
    case "muted":
      return "Micro coupé";
    case "paused":
      return "Conversation en pause";
    case "network":
      return "Connexion faible · conversation en pause";
    case "denied":
      return "Micro non autorisé";
    case "unavailable":
      return "Micro indisponible";
  }
}

// ---------- Icons (08 toolbar, 09 « Micro coupé ») ----------

export function IconMic({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconMicOff({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5M2 2l12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconKeyboard() {
  return (
    <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="3.5" width="13" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4 6.5h.01M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01M5 9.5h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function IconPause({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true">
      <rect x="2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
      <rect x="7.4" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
    </svg>
  );
}

export function IconPlay() {
  return (
    <svg width="18" height="18" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3.4 1.9v8.2a.7.7 0 0 0 1.07.6l6.3-4.1a.7.7 0 0 0 0-1.2L4.47 1.3a.7.7 0 0 0-1.07.6z" fill="currentColor" />
    </svg>
  );
}

export function IconStop() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.5" y="3.5" width="9" height="9" rx="2" fill="currentColor" />
    </svg>
  );
}

// ---------- Orb ----------

/** Heights of the seven bars of the waveform (08). */
const BARS = [28, 46, 56, 40, 52, 30, 44];

function Wave() {
  return (
    <span className="vo-wave">
      {BARS.map((height, i) => (
        <i key={i} style={{ height, animationDelay: `${(i * 0.15).toFixed(2)}s` }} />
      ))}
    </span>
  );
}

/**
 * 08 / 09: brick and moving while the assistant speaks, outlined while it listens (the bars rise
 * when words come in), ink with three dots while it thinks, grey and crossed when the micro is off.
 * Before the first gesture it is the « Commencer » button: nothing is heard before it is touched.
 */
export function Orb({ phase, hearing, onStart }: { phase: VoicePhase; hearing: boolean; onStart: () => void }) {
  if (phase === "idle") {
    return (
      <div className="vo-orb-wrap">
        <span className="vo-ring" aria-hidden="true" />
        <button type="button" className="vo-orb vo-orb--start" onClick={onStart}>
          <IconMic size={30} />
          <span>Commencer</span>
        </button>
      </div>
    );
  }
  const look = phase === "speaking" || phase === "listening" || phase === "thinking" ? phase : "off";
  return (
    <div className="vo-orb-wrap" aria-hidden="true">
      {(look === "speaking" || look === "listening") && <span className="vo-ring vo-ring--live" />}
      <span className={`vo-orb vo-orb--${look}`} data-hearing={hearing && look === "listening" ? "true" : undefined}>
        {look === "speaking" || look === "listening" ? (
          <Wave />
        ) : look === "thinking" ? (
          <span className="vo-dots">
            <i />
            <i style={{ opacity: 0.6 }} />
            <i style={{ opacity: 0.3 }} />
          </span>
        ) : phase === "paused" || phase === "network" ? (
          <IconPause size={30} />
        ) : (
          <IconMicOff size={34} />
        )}
      </span>
    </div>
  );
}

// ---------- Header timer ----------

/** « 3 min 12 » since the conversation started; the dot is ink while it runs (a clock: never brick). */
export function Elapsed({ since, live }: { since?: number; live: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === undefined) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);
  return (
    <span className="vo-timer" role="timer" data-live={live ? "true" : "false"}>
      <span className="vo-timer__dot" aria-hidden="true" />
      <span className="sr-only">Durée de la conversation : </span>
      {formatElapsed(since === undefined ? 0 : now - since)}
    </span>
  );
}

// ---------- Transcript ----------

export interface TranscriptTurn {
  id: string;
  who: "you" | "assistant";
  /** Shown in the last turns (an assistant reply is condensed). */
  short: string;
  /** Shown once « Tout afficher » is open. */
  full: string;
}

/**
 * « Transcription » (08): the last turns, « Vous » in bold, then « Tout afficher » for the whole
 * conversation. What the recruiter is saying shows live as a last « Vous » line.
 */
export function Transcript({
  turns,
  latest,
  live,
  open,
  onToggle,
}: {
  /** Every turn of the conversation. */
  turns: TranscriptTurn[];
  /** The turns shown while closed. */
  latest: TranscriptTurn[];
  live: string;
  open: boolean;
  onToggle: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const shown = open ? turns : latest;

  useEffect(() => {
    const el = list.current;
    if (el && open) el.scrollTop = el.scrollHeight;
  }, [open, turns.length]);

  return (
    <div className="vo-transcript">
      <div className="vo-transcript__head">
        <span className="vo-transcript__title" id="vo-transcript-title">
          Transcription
        </span>
        {turns.length > 0 && (
          <button type="button" className="vo-link" aria-expanded={open} aria-controls="vo-transcript-list" onClick={onToggle}>
            {open ? "Réduire" : "Tout afficher"}
          </button>
        )}
      </div>
      <div
        id="vo-transcript-list"
        ref={list}
        className="vo-transcript__list"
        data-open={open ? "true" : "false"}
        {...(open ? { tabIndex: 0, role: "region", "aria-labelledby": "vo-transcript-title" } : {})}
      >
        {shown.map((t) => (
          <div key={t.id} className="vo-tl">
            <span>{t.who === "you" ? "Vous" : "Assistant"}</span>
            {t.who === "you" ? (
              <span className="vo-tl__text">
                <b>{open ? t.full : t.short}</b>
              </span>
            ) : (
              <span className="vo-tl__text">{open ? t.full : t.short}</span>
            )}
          </div>
        ))}
        {live && (
          <div className="vo-tl vo-tl--live">
            <span>Vous</span>
            <span className="vo-tl__text">
              <b>{live}</b>
              <span className="vo-caret" aria-hidden="true" />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Inline notices (09 secondary states) ----------

/** A state that needs the recruiter: in the conversation, never a banner (14). */
export function Notice({ icon, title, children, actions }: { icon: ReactNode; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="vo-notice">
      <span className="vo-notice__icon">{icon}</span>
      <div className="vo-notice__body">
        <p className="vo-notice__text">
          <b>{title}</b> {children}
        </p>
        {actions && <div className="vo-notice__actions">{actions}</div>}
      </div>
    </div>
  );
}
