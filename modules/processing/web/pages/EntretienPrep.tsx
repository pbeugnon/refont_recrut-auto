import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ScorePill } from "../../../../packages/socle/web/composants/campaign/bits";
import { IconBack } from "../../../../packages/socle/web/composants/Icons";
import { Stepper } from "../../../../packages/socle/web/composants/pipeline/Stepper";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { firstName } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { Interview, Question } from "../../../../packages/socle/domaine/data/pipeline/types";
import { newId } from "../../../../packages/socle/web/data/store";
import { fullName, member } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { formatDayLong } from "../../../../packages/socle/domaine/dates";
import { replyBody, slotRange, deName } from "../../../../packages/socle/domaine/beta/format";
import { useInterviewContext } from "../lib/beta/interviews";
import { DECISION_LABEL, journeySteps } from "../lib/beta/journey";
import { toVerify, verifiedOnProfile } from "../../domaine/beta/portrait";
import { Summary } from "../composants/beta/ReportCard";

// 08 · Entretien · préparation. What is already checked vs what remains to check, the trame
// proposed by the assistant (editable) and the notes. Previous interviews for interviews 2 and 3.

export function MissingInterview() {
  return (
    <AppShell mobileTitle="Entretien">
      <main className="page">
        <div className="page__inner">
          <section className="empty-state" style={{ margin: 0 }}>
            <p className="t-phrase empty-state__title">Cet entretien n’existe plus.</p>
            <Link to="/rendez-vous" className="btn btn--primary btn--small">
              Voir les rendez-vous
            </Link>
          </section>
        </div>
      </main>
    </AppShell>
  );
}

function QuestionRow({ q, index, focus, onSave }: { q: Question; index: number; focus: boolean; onSave: (text: string) => void }) {
  const [text, setText] = useState(q.text);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);

  return (
    <div className="bt-q">
      <span className="bt-q__n" aria-hidden="true">
        {index + 1}
      </span>
      <textarea
        ref={ref}
        className="bt-q__text"
        rows={1}
        value={text}
        aria-label={`Question ${index + 1}${q.tag ? ` · ${q.tag}` : ""}`}
        placeholder="Votre question"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => (text !== q.text || !text.trim()) && onSave(text)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      <span className="bt-q__tag">{q.tag}</span>
    </div>
  );
}

function PreviousInterviews({ previous }: { previous: Interview[] }) {
  if (!previous.length) return null;
  return (
    <div className="bt-block">
      <h2 className="h-sub">Entretiens précédents</h2>
      {previous.map((p) => {
        const who = fullName(member(p.interviewerId));
        const summary = p.report?.status === "ready" ? p.report.summary : undefined;
        return (
          <article key={p.id} className="bt-prev">
            <span className="bt-prev__head">
              <b>Entretien {p.n}</b>
              <span className="t-note muted">
                {formatDayLong(p.start)} · avec {who}
                {p.decision ? ` · ${DECISION_LABEL[p.decision.kind]}` : ""}
              </span>
            </span>
            {summary && summary !== p.opinion?.text && (
              <div className="bt-prev__report">
                <span aria-hidden="true" className="avatar-r avatar-r--28">
                  r
                </span>
                <Summary text={summary} emphasis={p.report?.emphasis} />
              </div>
            )}
            {p.opinion && (
              <blockquote className="bt-quote">
                « {p.opinion.text} »<span className="t-note muted"> Avis de {who}</span>
              </blockquote>
            )}
            {p.notes.trim() && <p className="muted bt-pre">Vos notes : {p.notes}</p>}
            <Link to={`/entretiens/${p.id}/compte-rendu`} className="t-note bt-strong-link">
              Lire le compte rendu{p.transcript.length ? " et la transcription" : ""}
            </Link>
          </article>
        );
      })}
    </div>
  );
}

function Prep({ i, c, x, previous }: { i: Interview; c: Campaign; x: Candidate; previous: Interview[] }) {
  const { pipeline, dispatchPipeline } = usePipeline();
  const [notes, setNotes] = useState(i.notes);
  const [focusId, setFocusId] = useState<string>();
  const first = firstName(x.name);
  const interviewer = member(i.interviewerId);
  const check = toVerify(c, x, previous);
  const known = verifiedOnProfile(c, x);
  const reply = x.conversation?.reply?.text;
  const done = i.status === "done";

  const saveQuestion = (qid: string, text: string) => {
    const questions = text.trim() ? i.questions.map((q) => (q.id === qid ? { ...q, text } : q)) : i.questions.filter((q) => q.id !== qid);
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { questions } });
  };

  const addQuestion = () => {
    const q: Question = { id: newId("q"), text: "", tag: "Libre" };
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { questions: [...i.questions, q] } });
    setFocusId(q.id);
  };

  const onNotes = (value: string) => {
    setNotes(value);
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { notes: value } });
  };

  return (
    <AppShell mobileTitle={x.name}>
      <div className="bt-page">
        <header className="bt-cand-head">
          <Link to={`/campagnes/${c.id}/candidats`} className="back-link bt-back bt-back--small">
            <IconBack /> {displayTitle(c.title) ?? "Sans titre"}
          </Link>
          <div className="bt-cand-head__row">
            <div className="bt-cand-head__id">
              <div className="bt-cand-head__name">
                <h1 className="t-title">{x.name}</h1>
                {x.score && <ScorePill score={x.score} />}
              </div>
              <span className="muted">
                Entretien {i.n} · <b className="ink">{slotRange(i.start, i.minutes)}</b> ·{" "}
                {i.interviewerId === "pierre" ? "vous décidez de la suite" : `avec ${fullName(interviewer)}, qui décide de la suite`}
              </span>
            </div>
            {done ? (
              <Link to={`/entretiens/${i.id}/compte-rendu`} className="btn btn--primary">
                Voir le compte rendu
              </Link>
            ) : (
              <Link to={`/entretiens/${i.id}/en-cours`} className="btn btn--primary">
                <span className="bt-rec-dot" aria-hidden="true" />
                Démarrer l’entretien
              </Link>
            )}
          </div>
          <Stepper steps={journeySteps(pipeline, x)} label={`Parcours ${deName(first)}`} />
        </header>

        <main className="bt-scroll">
          <div className="bt-prep">
            <section aria-label="Ce qu’on sait déjà" className="bt-prep__left">
              <div className="bt-verify">
                <h2 className="h-sub">À vérifier pendant l’entretien</h2>
                {check.length ? (
                  <ul className="bt-verify__list">
                    {check.map((it) => (
                      <li key={`${it.label}-${it.sub}`}>
                        <b>{it.label}</b>
                        <span className="t-note muted">{it.sub}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="t-note muted">Tout ce que le portrait demande est déjà renseigné.</span>
                )}
              </div>

              <PreviousInterviews previous={previous} />

              <div className="bt-block">
                <h2 className="h-sub">Déjà vérifié sur le profil</h2>
                <ul className="bt-bullets">
                  {known.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
                <Link to={`/campagnes/${c.id}/candidats/${x.id}`} className="t-note bt-strong-link">
                  Voir le profil complet
                </Link>
              </div>

              {reply && (
                <div className="bt-block">
                  <h2 className="h-sub">Sa réponse</h2>
                  <blockquote className="bt-quote">« {replyBody(reply)} »</blockquote>
                </div>
              )}
            </section>

            <section aria-labelledby="bt-trame" className="bt-prep__right">
              <div className="bt-trame-head">
                <h2 className="t-section" id="bt-trame">
                  Trame d’entretien
                </h2>
                <span className="t-note muted">Proposée par l’assistant à partir du portrait · modifiable</span>
              </div>
              {i.questions.map((q, k) => (
                <QuestionRow key={q.id} q={q} index={k} focus={q.id === focusId} onSave={(text) => saveQuestion(q.id, text)} />
              ))}
              <button className="bt-dashed bt-dashed--40" onClick={addQuestion}>
                + Ajouter une question
              </button>

              <div className="bt-notes">
                <label htmlFor="bt-prep-notes" className="h-sub">
                  Vos notes
                </label>
                <textarea
                  id="bt-prep-notes"
                  className="field-input bt-textarea"
                  rows={4}
                  value={notes}
                  onChange={(e) => onNotes(e.target.value)}
                  placeholder="Prenez des notes pendant l’entretien. L’entretien est enregistré et transcrit par Speedway."
                />
              </div>
            </section>
          </div>
        </main>
      </div>
    </AppShell>
  );
}

export function EntretienPrep() {
  const { interviewId } = useParams();
  const { interview, campaign, candidate, previous } = useInterviewContext(interviewId);
  if (!interview || !campaign || !candidate) return <MissingInterview />;
  return <Prep key={interview.id} i={interview} c={campaign} x={candidate} previous={previous} />;
}
