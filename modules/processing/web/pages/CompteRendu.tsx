import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ReportCard } from "../composants/beta/ReportCard";
import { TranscriptList, jumpToLine } from "../composants/beta/TranscriptList";
import { ScorePill } from "../../../../packages/socle/web/composants/campaign/bits";
import { IconBack } from "../../../../packages/socle/web/composants/Icons";
import { Stepper } from "../../../../packages/socle/web/composants/pipeline/Stepper";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { SCORE_LABEL, firstName, relativeTime } from "../../../../packages/socle/domaine/data/campaign";
import { interviewsOf, offerOf, proposalOf, relationOf, usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { Interview } from "../../../../packages/socle/domaine/data/pipeline/types";
import { DAY } from "../../../../packages/socle/domaine/data/seed";
import { useSession } from "../../../../packages/socle/web/data/session";
import { fullName, member, memberInitials } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { useCandidateActions } from "../../../hunting/contrat/web";
import { formatDayLong, formatDayMonth, formatTime, relativeDay } from "../../../../packages/socle/domaine/dates";
import { endedAt, deName } from "../../../../packages/socle/domaine/beta/format";
import { useInterviewContext, useReportWriter } from "../lib/beta/interviews";
import { journeySteps } from "../lib/beta/journey";
import { reportFromNotes } from "../../domaine/beta/script";
import { MissingInterview } from "./EntretienPrep";

// 09 · Entretien · compte rendu et décision (recruiter view). The report is written by the
// assistant from the transcript; the decision belongs to the interviewer (Q14).

const LATE_AFTER = 2 * DAY;

function DecisionBar({ i, c, x, demoLate, setDemoLate }: { i: Interview; c: Campaign; x: Candidate; demoLate: boolean; setDemoLate: (v: boolean) => void }) {
  const { pipeline, dispatchPipeline } = usePipeline();
  const { viewAs } = useSession();
  const { setScore } = useCandidateActions(c);
  const toast = useToast();
  const navigate = useNavigate();
  const first = firstName(x.name);
  const who = member(i.interviewerId);
  const whoName = fullName(who);
  const score = x.score ? ` · score actuel : ${SCORE_LABEL[x.score]}` : "";

  const scoreActions = (
    <span className="bt-decision__score">
      {x.score === "C" ? (
        <>
          <span className="t-note muted">{first} est écarté·e du parcours (C).</span>
          <button className="link-btn link-btn--muted" onClick={() => setScore(x, "A")}>
            Réintégrer au parcours
          </button>
        </>
      ) : (
        <>
          {x.score !== "B" && (
            <button className="link-btn link-btn--muted" onClick={() => setScore(x, "B")}>
              Passer en B · avec réserves
            </button>
          )}
          <button className="link-btn link-btn--muted" onClick={() => setScore(x, "C")}>
            Écarter (C)
          </button>
        </>
      )}
    </span>
  );

  // ---------- Decided ----------
  if (i.decision) {
    const n = i.n;
    const by = fullName(member(i.decision.by));
    const at = `${relativeDay(i.decision.at)} ${formatTime(i.decision.at)}`;
    let title: string;
    let action: JSX.Element | null = null;
    switch (i.decision.kind) {
      case "next": {
        title = `Décision de ${by} : entretien ${n + 1}`;
        const nextInterview = interviewsOf(pipeline, x.id).find((y) => y.n === n + 1);
        const proposal = proposalOf(pipeline, x.id);
        if (nextInterview)
          action = (
            <Link className="btn btn--primary" to={`/entretiens/${nextInterview.id}`}>
              Préparer l’entretien {n + 1}
            </Link>
          );
        else if (proposal?.n === n + 1 && proposal.status === "sent")
          action = (
            <Link className="btn btn--secondary" to={`/campagnes/${c.id}/creneaux/${x.id}`}>
              Voir les créneaux proposés
            </Link>
          );
        else
          action = (
            <Link className="btn btn--primary" to={`/campagnes/${c.id}/creneaux/${x.id}`}>
              Proposer des créneaux pour l’entretien {n + 1}
            </Link>
          );
        break;
      }
      case "aside": {
        const relation = relationOf(pipeline, x.id);
        title = `Décision de ${by} : mettre de côté`;
        action = (
          <span className="bt-decision__next">
            {relation && <span className="t-note muted">Reprise le {formatDayMonth(relation.resumeAt)}, relances automatiques d’ici là.</span>}
            <Link className="t-note bt-strong-link" to={relation ? `/a-reprendre/${relation.id}` : "/a-reprendre"}>
              Voir dans À reprendre
            </Link>
          </span>
        );
        break;
      }
      case "end":
        title = `Décision de ${by} : fin de relation`;
        action = <span className="t-note muted">{first} sort du parcours de ce projet.</span>;
        break;
      case "offer": {
        const offer = offerOf(pipeline, x.id);
        title = `Décision de ${by} : passer à l’offre`;
        action = (
          <Link className="btn btn--primary" to={`/offres/${offer?.id ?? `off-${x.id}`}`}>
            Rédiger l’offre
          </Link>
        );
        break;
      }
    }
    return (
      <footer className="bt-decision" aria-label="Décision">
        <span aria-hidden="true" className="person-avatar person-avatar--soft bt-avatar-36">
          {memberInitials(member(i.decision.by))}
        </span>
        <span className="bt-decision__text">
          <b>{title}</b>
          <span className="t-note muted">
            Décidé {at}
            {score}
          </span>
        </span>
        {action}
        <span style={{ flex: 1 }} />
        {scoreActions}
      </footer>
    );
  }

  // ---------- The recruiter is the interviewer ----------
  if (i.interviewerId === "pierre") {
    return (
      <footer className="bt-decision" aria-label="Décision">
        <span className="bt-decision__text">
          <b>La suite est décidée par vous</b>
          <span className="t-note muted">Aucun autre intervieweur sur cet entretien{score}</span>
        </span>
        <Link className="btn btn--primary" to={`/mes-entretiens/${i.id}`}>
          Décider de la suite
        </Link>
        <span style={{ flex: 1 }} />
        {scoreActions}
      </footer>
    );
  }

  // ---------- Waiting for the interviewer ----------
  const end = endedAt(i);
  const late = demoLate || Date.now() - end > LATE_AFTER;
  const lateEnd = demoLate ? Math.min(end, Date.now() - 3 * DAY) : end;
  const lateDays = Math.max(3, Math.floor((Date.now() - lateEnd) / DAY));

  const remind = () => {
    dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { remindedAt: Date.now() } });
    toast({ text: `Rappel envoyé à ${whoName}.` });
  };
  const seeAs = () => {
    viewAs(i.interviewerId);
    navigate(`/mes-entretiens/${i.id}`);
  };
  const reminded = i.remindedAt ? ` · rappel envoyé ${relativeTime(i.remindedAt)}` : "";

  return (
    <footer className={late ? "bt-decision bt-decision--late" : "bt-decision"} aria-label="Décision">
      <span aria-hidden="true" className="person-avatar person-avatar--soft bt-avatar-36">
        {memberInitials(who)}
      </span>
      {late ? (
        <span className="bt-decision__text">
          <b>{who.firstName} n’a pas encore décidé.</b>
          <span className="t-note muted">
            Entretien terminé il y a {lateDays} jours. {first} attend une réponse depuis {relativeDay(lateEnd).replace(" dernier", "")}.
            {reminded}
          </span>
        </span>
      ) : (
        <span className="bt-decision__text">
          <b>La suite est décidée par {whoName}, intervieweur</b>
          <span className="t-note muted">
            En attente depuis {relativeDay(end)} {formatTime(end)}
            {score}
            {reminded}
          </span>
        </span>
      )}
      {late && <span className="bt-note-box">Rappel automatique envoyé à {who.firstName} hier.</span>}
      <button className="btn btn--secondary" onClick={remind}>
        {late ? "Lui rappeler maintenant" : "Lui rappeler"}
      </button>
      <button className="link-btn link-btn--muted bt-ink-link" onClick={seeAs}>
        Voir ce que voit {who.firstName}
      </button>
      {/* POC only: shows the « décision en retard » state without waiting two days. */}
      <button className="link-btn link-btn--muted" onClick={() => setDemoLate(!demoLate)}>
        {demoLate ? "Démo : revenir à aujourd’hui" : "Démo : 3 jours plus tard"}
      </button>
      <span style={{ flex: 1 }} />
      {scoreActions}
    </footer>
  );
}

function Report({ i, c, x }: { i: Interview; c: Campaign; x: Candidate }) {
  const { pipeline, dispatchPipeline } = usePipeline();
  const revealed = useReportWriter(i);
  const [hl, setHl] = useState<string>();
  const [demoLate, setDemoLate] = useState(false);
  const first = firstName(x.name);
  const interviewer = member(i.interviewerId);
  const minutes = i.durationMin ?? i.minutes;
  const report = i.report;

  const jump = (at: string) => {
    setHl(at);
    requestAnimationFrame(() => jumpToLine("bt-cr-t", i.transcript, at));
  };
  const retry = () => report && dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { report: { ...report, status: "writing", startedAt: Date.now() } } });
  const fromNotes = () => dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { report: reportFromNotes(i, "ready") } });
  const demoFail = () => report && dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { report: { ...report, status: "failed" } } });

  return (
    <AppShell mobileTitle={x.name}>
      <div className="bt-page">
        <header className="bt-cand-head">
          <Link to={`/campagnes/${c.id}/candidats`} className="back-link bt-back bt-back--small">
            <IconBack /> {displayTitle(c.title) ?? "Sans titre"}
          </Link>
          <div className="bt-cand-head__name">
            <h1 className="t-title">{x.name}</h1>
            {x.score && <ScorePill score={x.score} />}
            <span className="muted">
              Entretien {i.n} · {formatDayLong(i.start)} · {minutes} min · avec {fullName(interviewer)}
            </span>
          </div>
          <Stepper steps={journeySteps(pipeline, x)} label={`Parcours ${deName(first)}`} />
        </header>

        <main className="bt-split">
          <section className="bt-split__main" aria-label="Compte rendu">
            <ReportCard
              interview={i}
              variant="recruiter"
              revealed={revealed}
              onJump={i.transcript.length ? jump : undefined}
              onRetry={i.transcript.length ? retry : undefined}
              onFromNotes={fromNotes}
              onDemoFail={report?.source !== "notes" ? demoFail : undefined}
            />

            <div className="bt-block">
              <h2 className="h-sub">Avis de {fullName(interviewer)}</h2>
              {i.opinion ? (
                <blockquote className="bt-opinion">
                  <span className="bt-pre">{i.opinion.text}</span>
                  <br />
                  <span className="t-note muted">
                    {interviewer.title} · ajouté {relativeDay(i.opinion.at)}, {formatTime(i.opinion.at)}
                  </span>
                </blockquote>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Pas encore d’avis.
                </p>
              )}
            </div>

            <div className="bt-block">
              <h2 className="h-sub">Vos notes</h2>
              <p className="muted bt-pre" style={{ margin: 0 }}>
                {i.notes.trim() || "Aucune note prise pendant l’entretien."}
              </p>
            </div>
          </section>

          <aside className="bt-split__side" aria-labelledby="bt-cr-transcript">
            <div className="bt-side-head">
              <h2 className="h-sub" id="bt-cr-transcript">
                Transcription
              </h2>
              {i.transcript.length > 0 && <span className="t-note muted">Enregistrée par Speedway · {minutes} min</span>}
            </div>
            {i.transcript.length > 0 ? (
              <>
                <TranscriptList lines={i.transcript} prefix="bt-cr-t" highlight={hl} label={`Transcription de l’entretien ${i.n}`} />
                <span className="t-note muted bt-transcript__foot">Transcription complète · {i.transcript.length} interventions</span>
              </>
            ) : (
              <p className="t-note muted">
                {i.consentRefused ? `Pas de transcription : ${first} n’a pas accepté l’enregistrement.` : "La transcription de cet entretien n’est pas disponible."}
              </p>
            )}
          </aside>
        </main>

        <DecisionBar i={i} c={c} x={x} demoLate={demoLate} setDemoLate={setDemoLate} />
      </div>
    </AppShell>
  );
}

export function CompteRendu() {
  const { interviewId } = useParams();
  const { interview, campaign, candidate } = useInterviewContext(interviewId);
  if (!interview || !campaign || !candidate) return <MissingInterview />;
  if (interview.status !== "done") return <Navigate to={`/entretiens/${interview.id}`} replace />;
  return <Report key={interview.id} i={interview} c={campaign} x={candidate} />;
}
