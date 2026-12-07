import { useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { TranscriptList } from "../composants/beta/TranscriptList";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { firstName } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { Interview } from "../../../../packages/socle/domaine/data/pipeline/types";
import { member, memberInitials } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/domaine/data/user";
import { initials } from "../../../scoring/domaine/candidates";
import { formatTime } from "../../../../packages/socle/domaine/dates";
import { mmss } from "../../../../packages/socle/domaine/beta/format";
import { useInterviewContext } from "../lib/beta/interviews";
import { buildReport, interviewScript, reportFromNotes } from "../../domaine/beta/script";
import { useLiveEngine } from "../lib/beta/useLiveEngine";
import { MissingInterview } from "./EntretienPrep";

// 08b · Entretien en cours. Full screen: the Teams meeting shown in Speedway, the consent
// asked before any recording, the live transcription and the trame that checks itself.

type Consent = "none" | "asked" | "accepted" | "refused";

function IconCheckSmall() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="m3 7.3 2.6 2.5L11 4.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TopicIcon({ state }: { state: "done" | "current" | "todo" }) {
  if (state === "done")
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" role="img" aria-label="Abordé">
        <circle cx="10" cy="10" r="10" fill="var(--color-ink)" />
        <path d="m6 10.3 2.7 2.6L14 7.5" fill="none" stroke="var(--color-paper)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (state === "current")
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" role="img" aria-label="En cours">
        <circle cx="10" cy="10" r="9" fill="none" stroke="var(--color-brick)" strokeWidth="2" />
        <circle cx="10" cy="10" r="4" fill="var(--color-brick)" />
      </svg>
    );
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" role="img" aria-label="À aborder">
      <circle cx="10" cy="10" r="9" fill="none" stroke="var(--mk-dot-optional)" strokeWidth="2" />
    </svg>
  );
}

interface TileProps {
  name: string;
  label: string;
  speaking: boolean;
  big?: boolean;
  note?: string;
  tone: "candidate" | "other" | "me";
}

function Tile({ name, label, speaking, big, note, tone }: TileProps) {
  return (
    <div className={`bt-tile${big ? " bt-tile--big" : ""}${speaking ? " is-speaking" : ""}`}>
      <span aria-hidden="true" className={`bt-tile__av bt-tile__av--${tone}`}>
        {name}
      </span>
      <span className="bt-tile__label">
        {label}
        {speaking ? " · parle" : ""}
        {note ? ` · ${note}` : ""}
      </span>
    </div>
  );
}

function Live({ i, c, x }: { i: Interview; c: Campaign; x: Candidate }) {
  const { dispatchPipeline } = usePipeline();
  const toast = useToast();
  const navigate = useNavigate();
  const first = firstName(x.name);
  const me = CURRENT_USER.firstName;
  const interviewer = i.interviewerId !== "pierre" ? member(i.interviewerId) : undefined;
  const script = useMemo(() => interviewScript(i, c, x), [i.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [consent, setConsent] = useState<Consent>("none");
  const [consentAt, setConsentAt] = useState<number>();
  const [paused, setPaused] = useState(false);
  const [cut, setCut] = useState(false);
  const [cutAt, setCutAt] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [share, setShare] = useState(false);
  const [notes, setNotes] = useState(i.notes);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const retryTimer = useRef<ReturnType<typeof setTimeout>>();

  const started = consent === "accepted" || consent === "refused";
  const recording = consent === "accepted";
  const engine = useLiveEngine(script.lines, started && !paused && !cut, recording);

  const questions = i.questions.filter((q) => q.text.trim());
  const stateOf = (qid: string): "done" | "current" | "todo" => {
    if (!recording) return ticked.has(qid) ? "done" : "todo";
    const seen = engine.transcript.some((l) => l.questionId === qid);
    if (!seen) return "todo";
    return qid === engine.currentQuestionId && !engine.finished ? "current" : "done";
  };
  const coveredCount = questions.filter((q) => stateOf(q.id) === "done").length;

  // The interview begins with the candidate's answer, whatever its scheduled time. Joined again
  // while it is live (« Rejoindre »), it keeps its first start.
  const startedAt = (at: number) => (i.status === "live" && i.startedAt !== undefined ? i.startedAt : at);
  const accept = () => {
    const at = Date.now();
    setConsent("accepted");
    setConsentAt(at);
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { status: "live", startedAt: startedAt(at), consentAt: at, consentRefused: false } });
  };
  const refuse = () => {
    setConsent("refused");
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { status: "live", startedAt: startedAt(Date.now()), consentRefused: true, consentAt: undefined } });
  };

  const onNotes = (value: string) => {
    setNotes(value);
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { notes: value } });
  };

  const interrupt = () => {
    setCutAt(mmss(engine.elapsed));
    setCut(true);
  };
  const resumeHere = () => {
    setRetrying(true);
    clearTimeout(retryTimer.current);
    retryTimer.current = setTimeout(() => {
      setRetrying(false);
      setCut(false);
    }, 1200);
  };
  const openTeams = () => {
    toast({ text: "Réunion ouverte dans Microsoft Teams. L’enregistrement reprend." });
    setCut(false);
  };

  const finish = () => {
    clearTimeout(retryTimer.current);
    const transcript = recording ? engine.snapshot() : [];
    const covered = (qid: string) => (recording ? transcript.some((l) => l.questionId === qid) : ticked.has(qid));
    const updated: Interview = { ...i, notes, transcript, questions: i.questions.map((q) => ({ ...q, covered: covered(q.id) })) };
    const report = recording ? buildReport(updated, x, script, transcript) : reportFromNotes(updated);
    dispatchPipeline({
      type: "interviewUpdate",
      id: i.id,
      patch: {
        status: "done",
        notes,
        transcript,
        questions: updated.questions,
        durationMin: Math.max(1, Math.round(engine.elapsed / 60_000)),
        endedAt: Date.now(),
        report,
      },
    });
    navigate(`/entretiens/${i.id}/compte-rendu`);
  };

  const timer = mmss(engine.elapsed);
  const speaking = (who: string) => recording && engine.speaker === who;
  const context = `${x.name} · Entretien ${i.n} · ${displayTitle(c.title) ?? ""}`;
  const lastDone = engine.typing ? engine.transcript[engine.transcript.length - 2] : engine.transcript[engine.transcript.length - 1];

  const video = (
    <div className="bt-video">
      {cut ? (
        <div className="bt-cut" role="alert">
          <span className="bt-state__title">La visio ne répond plus dans Speedway.</span>
          <span className="t-note">
            {recording
              ? `L’enregistrement est en pause depuis ${cutAt}. Il reprend dès que vous revenez, ici ou dans Teams.`
              : "L’entretien reprend dès que vous revenez, ici ou dans Teams."}
          </span>
          <div className="bt-actions">
            <button className="btn btn--small bt-btn-light" onClick={openTeams}>
              Ouvrir dans Teams
            </button>
            <button className="btn btn--small bt-btn-ghost" onClick={resumeHere} disabled={retrying}>
              {retrying ? "Reconnexion…" : "Réessayer ici"}
            </button>
          </div>
        </div>
      ) : (
        <div className={interviewer ? "bt-tiles" : "bt-tiles bt-tiles--two"}>
          <Tile name={initials(x.name)} label={x.name} speaking={speaking(first)} big tone="candidate" />
          <div className="bt-tiles__side">
            {interviewer && <Tile name={memberInitials(interviewer)} label={interviewer.firstName} speaking={speaking(interviewer.firstName)} tone="other" />}
            <Tile
              name={memberInitials(member("pierre"))}
              label="Vous"
              speaking={speaking(me)}
              tone="me"
              note={[!mic && "micro coupé", !cam && "caméra coupée", share && "partage d’écran"].filter(Boolean).join(" · ") || undefined}
            />
          </div>
        </div>
      )}
      <div className="bt-controls">
        <button className="bt-round" aria-pressed={!mic} aria-label={mic ? "Couper le micro" : "Rétablir le micro"} onClick={() => setMic((v) => !v)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            {!mic && <path d="m2 2 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
          </svg>
        </button>
        <button className="bt-round" aria-pressed={!cam} aria-label={cam ? "Couper la caméra" : "Rétablir la caméra"} onClick={() => setCam((v) => !v)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="1.5" y="4" width="9" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="m10.5 7 4-2.2v6.4l-4-2.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            {!cam && <path d="m2 2 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
          </svg>
        </button>
        <button className="bt-round" aria-pressed={share} aria-label={share ? "Arrêter le partage d’écran" : "Partager l’écran"} onClick={() => setShare((v) => !v)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="1.5" y="2.5" width="13" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5 14h6M8 5v4M6.2 6.6 8 5l1.8 1.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="t-note muted">
          Réunion Microsoft Teams, affichée dans Speedway ·{" "}
          <button className="link-btn bt-inline-link" onClick={openTeams}>
            ouvrir dans Teams
          </button>
        </span>
      </div>
    </div>
  );

  // ---------- Before the recording: consent ----------
  if (!started) {
    return (
      <div className="bt-live">
        <header className="bt-live__bar">
          <span className="bt-live__state">Pas encore d’enregistrement</span>
          <span className="bt-live__ctx">{context}</span>
          <span style={{ flex: 1 }} />
          <Link to={`/entretiens/${i.id}`} className="bt-live__exit">
            Retour à la préparation
          </Link>
        </header>
        <main className="bt-live__main">
          <section className="bt-live__left" aria-label="Visio">
            {video}
          </section>
          <aside className="bt-live__side" aria-labelledby="bt-consent">
            <div className="bt-consent">
              <h1 className="h-sub" id="bt-consent">
                Demander l’accord de {first} pour l’enregistrement
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Speedway enregistre et transcrit l’entretien. L’enregistrement sert uniquement au compte rendu de cet entretien. Rien n’est enregistré
                avant l’accord de {first}.
              </p>
              {consent === "none" ? (
                <button className="btn btn--primary" onClick={() => setConsent("asked")}>
                  Demander l’accord de {first}
                </button>
              ) : (
                <div className="bt-consent__wait" role="status">
                  <span>
                    Demande affichée à {first} dans la réunion. En attente de sa réponse{" "}
                    <span className="dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </span>
                  {/* POC only: the candidate's answer. */}
                  <span className="t-note muted">Démo : réponse de {first}</span>
                  <div className="bt-actions">
                    <button className="btn btn--secondary btn--small" onClick={accept}>
                      {first} accepte
                    </button>
                    <button className="btn btn--secondary btn--small" onClick={refuse}>
                      {first} refuse
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </main>
      </div>
    );
  }

  // ---------- During the interview ----------
  const trame = (
    <div className="bt-trame">
      <div className="bt-trame__head">
        <h2 className="h-sub">Trame</h2>
        <span className="t-note muted">
          {coveredCount} sujet{coveredCount > 1 ? "s" : ""} sur {questions.length} abordé{coveredCount > 1 ? "s" : ""}
        </span>
      </div>
      {questions.map((q) => {
        const state = stateOf(q.id);
        const label = q.short ?? q.text;
        if (!recording)
          return (
            <label key={q.id} className="bt-topic bt-topic--manual">
              <input
                type="checkbox"
                checked={ticked.has(q.id)}
                onChange={() =>
                  setTicked((prev) => {
                    const next = new Set(prev);
                    if (next.has(q.id)) next.delete(q.id);
                    else next.add(q.id);
                    return next;
                  })
                }
              />
              <span>{label}</span>
            </label>
          );
        return (
          <div key={q.id} className={`bt-topic is-${state}`}>
            <TopicIcon state={state} />
            {state === "current" ? (
              <span>
                <b>{label}</b>
                <br />
                <span className="t-note bt-topic__now">En cours de discussion</span>
              </span>
            ) : (
              <span className={state === "done" ? "muted" : undefined}>{label}</span>
            )}
          </div>
        );
      })}
    </div>
  );

  const notesField = (
    <div className="bt-notes">
      <label htmlFor="bt-live-notes" className="h-sub">
        Vos notes
      </label>
      <textarea id="bt-live-notes" className="field-input bt-textarea" rows={recording ? 4 : 8} value={notes} onChange={(e) => onNotes(e.target.value)} />
    </div>
  );

  return (
    <div className="bt-live">
      <header className="bt-live__bar">
        <span className="bt-live__state">
          {recording ? (
            <>
              <span className={paused || cut ? "bt-rec-dot bt-rec-dot--paused" : "bt-rec-dot bt-rec-dot--live"} aria-hidden="true" />
              {paused || cut ? "Enregistrement en pause" : "Enregistrement en cours"} · <span className="bt-num">{timer}</span>
            </>
          ) : (
            <>
              Entretien en cours · <span className="bt-num">{timer}</span> · sans enregistrement
            </>
          )}
        </span>
        <span className="bt-live__ctx">{context}</span>
      </header>

      <div className={recording ? "bt-live__consent" : "bt-live__consent bt-live__consent--refused"} role="status">
        {recording ? (
          <>
            <span className="bt-live__consent-ok">
              <IconCheckSmall />
              {first} a accepté l’enregistrement à {formatTime(consentAt ?? Date.now())}
            </span>
            <span className="t-note muted">L’enregistrement sert uniquement au compte rendu de cet entretien.</span>
          </>
        ) : (
          <>
            <b>{first} n’a pas accepté l’enregistrement.</b>
            <span className="t-note muted">
              L’entretien a lieu normalement, sans enregistrement ni transcription. Le compte rendu sera rédigé à partir de vos notes.
            </span>
          </>
        )}
      </div>

      <main className="bt-live__main">
        <section className="bt-live__left" aria-label={recording ? "Visio et transcription" : "Visio et notes"}>
          {video}
          {recording ? (
            <>
              <div className="bt-live__th">
                <h1 className="h-sub">Transcription en direct</h1>
                <span className="t-note muted">par Speedway</span>
              </div>
              <div aria-busy={engine.typing}>
                <TranscriptList lines={engine.transcript} prefix="bt-live-t" caret={engine.typing} label="Transcription en direct" />
                {engine.transcript.length === 0 && <p className="t-note muted">La transcription apparaît ici dès que quelqu’un parle.</p>}
                {(paused || cut) && <p className="t-note muted">Transcription en pause.</p>}
              </div>
              <span className="sr-only" aria-live="polite">
                {lastDone ? `${lastDone.who} : ${lastDone.text}` : ""}
              </span>
            </>
          ) : (
            <>
              <h1 className="sr-only">Entretien sans enregistrement</h1>
              {notesField}
            </>
          )}
        </section>
        <aside className="bt-live__side" aria-label={recording ? "Trame et notes" : "Trame"}>
          {trame}
          {recording && notesField}
        </aside>
      </main>

      <footer className="bt-live__foot">
        {recording && (
          <button className="btn btn--secondary" aria-pressed={paused} onClick={() => setPaused((v) => !v)} disabled={cut}>
            {paused ? (
              <>
                <span className="bt-rec-dot" aria-hidden="true" />
                Reprendre l’enregistrement
              </>
            ) : (
              <>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
                  <rect x="7.4" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
                </svg>
                Mettre l’enregistrement en pause
              </>
            )}
          </button>
        )}
        {/* POC only: shows the « visio interrompue » state. */}
        {!cut && (
          <button className="link-btn link-btn--muted" onClick={interrupt}>
            Démo : couper la visio
          </button>
        )}
        <span style={{ flex: 1 }} />
        <span className="t-note muted">Le compte rendu est prêt quelques minutes après la fin.</span>
        <button className="btn btn--primary" onClick={finish}>
          Terminer l’entretien
        </button>
      </footer>
    </div>
  );
}

export function EntretienLive() {
  const { interviewId } = useParams();
  const { interview, campaign, candidate } = useInterviewContext(interviewId);
  if (!interview || !campaign || !candidate) return <MissingInterview />;
  if (interview.status === "done") return <Navigate to={`/entretiens/${interview.id}/compte-rendu`} replace />;
  return <Live key={interview.id} i={interview} c={campaign} x={candidate} />;
}
