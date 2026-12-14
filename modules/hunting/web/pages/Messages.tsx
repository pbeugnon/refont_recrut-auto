import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { stageAction, stageLabel } from "../../../../packages/socle/web/composants/pipeline/stage";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { stageOf, usePipeline } from "../../../../packages/socle/web/data/pipeline";
import { formatDayMonth } from "../../../../packages/socle/domaine/dates";
import { relationFor, resumeFromReply } from "../../../farming/contrat";
import { ScorePill } from "../../../../packages/socle/web/composants/campaign/bits";
import { CampaignLayout } from "../../../../packages/socle/web/composants/campaign/CampaignLayout";
import { IconBack, IconCheck } from "../../../../packages/socle/web/composants/Icons";
import { INTENT_LABEL, firstName, formatMoment, relativeTime, selectedCandidates, toApproach } from "../../../../packages/socle/domaine/data/campaign";
import { useCampaign, useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign, Candidate, Intent } from "../../../../packages/socle/domaine/data/types";
import { useCandidateActions } from "../lib/actions";
import { readingFor } from "../../domaine/replies";
import { useSimulateReply } from "../lib/ReplySimulator";
import { deName } from "../../../../packages/socle/domaine/beta/format";

function snippet(text: string) {
  const body = text.replace(/^Bonjour[^,.]*[,.]\s*/i, "").replace(/^merci pour votre message\.\s*/i, "");
  return body.length > 42 ? `${body.slice(0, 40).trimEnd()}…` : body;
}

function ConversationItem({ c, x, current }: { c: Campaign; x: Candidate; current: boolean }) {
  const conv = x.conversation!;
  const replied = x.status === "replied";
  return (
    <Link to={`/campagnes/${c.id}/messages/${x.id}`} className={current ? "ms-item is-current" : "ms-item"} aria-current={current ? "true" : undefined}>
      <span className="ms-item__row">
        {replied && !conv.replyRead ? <b>{x.name}</b> : <span>{x.name}</span>}
        <span className="t-note muted">{replied ? relativeTime(conv.reply?.at) : relativeTime(conv.sentAt, "envoyé ")}</span>
      </span>
      {replied && conv.reply && (
        <>
          <span className="t-note muted ms-item__snippet">« {snippet(conv.reply.text)} »</span>
          <span className="ms-item__tags">
            {conv.reading?.status === "reading" ? (
              <span className="t-note muted">Lecture en cours…</span>
            ) : (
              <>
                {x.score && <ScorePill score={x.score} />}
                {conv.reading && x.score !== "C" && <span className="t-note ms-item__intent">{INTENT_LABEL[conv.reading.intent]}</span>}
              </>
            )}
          </span>
        </>
      )}
    </Link>
  );
}

function bold(summary: string) {
  const i = summary.indexOf(". ");
  if (i === -1) return <b>{summary}</b>;
  return (
    <>
      <b>{summary.slice(0, i + 1)}</b>
      {summary.slice(i + 1)}
    </>
  );
}

const INTENTS: Intent[] = ["interested", "not_interested", "later"];

function Reading({ c, x }: { c: Campaign; x: Candidate }) {
  const { dispatch } = useStore();
  const [changing, setChanging] = useState(false);
  const reading = x.conversation!.reading!;
  const first = firstName(x.name);

  if (reading.status === "reading") {
    return (
      <div className="reading-card" role="status">
        <div className="reading-card__kicker">
          <span aria-hidden="true" className="avatar-r avatar-r--28">
            r
          </span>
          <span>JE LIS LA RÉPONSE</span>
        </div>
        <span className="skeleton" style={{ width: "80%", height: 16 }} />
        <span className="skeleton" style={{ width: "50%", height: 16 }} />
      </div>
    );
  }

  return (
    <div className="reading-card">
      <div className="reading-card__kicker">
        <span aria-hidden="true" className="avatar-r avatar-r--28">
          r
        </span>
        <span>MA LECTURE DE LA RÉPONSE</span>
      </div>
      <p className="t-phrase reading-card__summary">{bold(reading.summary)}</p>
      {x.score && (
        <div className="reading-card__score">
          <ScorePill score={x.score} long />
          <span className="t-note muted">
            {x.score === "C" ? `Sorti·e du parcours. Possible à tout moment, annulable.` : `Score posé à cette première réponse. Il suivra ${first} jusqu’au bout.`}
          </span>
        </div>
      )}
      <div className="reading-card__applied">
        {/* Q5: the reading applies by itself; « Changer » stays discreet. */}
        <span className="reading-card__applied-text">
          <IconCheck />
          {reading.corrected ? "Corrigé par vous" : "Appliqué automatiquement"} · {first} passe en « {INTENT_LABEL[reading.intent]} »
        </span>
        <button className="link-btn link-btn--muted" aria-expanded={changing} onClick={() => setChanging((v) => !v)}>
          {changing ? "Fermer" : "Changer"}
        </button>
      </div>
      {changing && (
        <fieldset className="reading-card__change">
          <legend className="t-note muted">Corriger la lecture</legend>
          {INTENTS.map((intent) => (
            <label key={intent} className="ms-opt">
              <input
                type="radio"
                name={`intent-${x.id}`}
                checked={reading.intent === intent}
                onChange={() => {
                  dispatch({ type: "changeIntent", campaignId: c.id, candidateId: x.id, intent, summary: readingFor(x, intent) });
                  setChanging(false);
                }}
              />
              {INTENT_LABEL[intent]}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

function NextAction({ c, x }: { c: Campaign; x: Candidate }) {
  const { setScore } = useCandidateActions(c);
  const { pipeline, dispatchPipeline } = usePipeline();
  const navigate = useNavigate();
  const toast = useToast();
  const first = firstName(x.name);
  const reading = x.conversation?.reading;
  if (!reading || reading.status !== "done") return null;

  if (x.score === "C") {
    return (
      <div className="next-action">
        <span className="t-note muted" style={{ flex: 1 }}>
          {first} est écarté·e du parcours (C) et ne recevra plus de message de ce projet.
        </span>
        <button className="link-btn link-btn--muted" onClick={() => setScore(x, reading.intent === "interested" ? "A" : "B")}>
          Réintégrer au parcours
        </button>
      </div>
    );
  }

  // After porte 1: the pipeline stage drives the next action (Beta).
  const stage = stageOf(pipeline, x.id);
  const label = stageLabel(stage);
  const next = stageAction(c.id, x, stage);
  if (label && next) {
    return (
      <div className="next-action">
        <Link to={next.to} className="btn btn--primary">
          {next.label}
        </Link>
        <span className="t-note muted next-action__note">{label}.</span>
        <button className="link-btn link-btn--muted" onClick={() => setScore(x, "C")}>
          Écarter {first} (C)
        </button>
      </div>
    );
  }

  const setAside = () => {
    const relation = relationFor(c, x);
    dispatchPipeline({ type: "relationCreate", relation });
    toast({ text: `${first} est mis·e de côté jusqu’au ${formatDayMonth(relation.resumeAt)}. Les relances partiront seules.` });
    navigate(`/a-reprendre/${relation.id}`);
  };

  return (
    <div className="next-action">
      {reading.intent === "interested" && (
        <>
          {/* Q6: « Intéressé » opens the Outlook slots directly. */}
          <Link to={`/campagnes/${c.id}/creneaux/${x.id}`} className="btn btn--primary">
            Proposer des créneaux Outlook
          </Link>
          <span className="t-note muted next-action__note">J’ai présélectionné les créneaux qui collent à sa réponse.</span>
        </>
      )}
      {reading.intent === "later" && (
        <>
          <button className="btn btn--primary" onClick={setAside}>
            Mettre de côté avec une date de reprise
          </button>
          <span className="t-note muted next-action__note">Reprise proposée le {formatDayMonth(resumeFromReply(x.conversation?.reply?.text ?? ""))}, avec des relances automatiques modifiables.</span>
        </>
      )}
      {reading.intent === "not_interested" && (
        <span className="t-note muted next-action__note">Fin de relation pour ce projet : aucune action n’est nécessaire.</span>
      )}
      <button className="link-btn link-btn--muted" onClick={() => setScore(x, "C")}>
        Écarter {first} (C)
      </button>
    </div>
  );
}

function Conversation({ c, x }: { c: Campaign; x: Candidate }) {
  const { dispatch } = useStore();
  const simulate = useSimulateReply();
  const conv = x.conversation!;
  const first = firstName(x.name);

  useEffect(() => {
    if (x.status === "replied" && !conv.replyRead) dispatch({ type: "replyRead", campaignId: c.id, candidateId: x.id });
  }, [x.status, conv.replyRead, c.id, x.id, dispatch]);

  return (
    <section aria-label={`Conversation avec ${x.name}`} className="ms-conv">
      <Link to={`/campagnes/${c.id}/messages`} className="back-link ms-conv__back">
        <IconBack /> Toutes les conversations
      </Link>
      <div className="ms-conv__head">
        <h2 className="t-section">{x.name}</h2>
        <span className="muted">
          {x.role} · {x.company}
          {x.location ? ` · ${x.location}` : ""}
        </span>
        <Link to={`/campagnes/${c.id}/candidats/${x.id}`} className="t-note" style={{ fontWeight: 600 }}>
          Voir le profil
        </Link>
      </div>

      <div className="bubble-group bubble-group--me">
        <span className="t-note muted">Vous · {formatMoment(conv.sentAt)}</span>
        <div className="bubble bubble--me">{conv.sentText}</div>
      </div>

      {conv.reply ? (
        <>
          <div className="bubble-group">
            <span className="t-note muted">
              {x.name} · {formatMoment(conv.reply.at)}
            </span>
            <div className="bubble bubble--them">{conv.reply.text}</div>
          </div>
          {conv.reading && <Reading c={c} x={x} />}
          <NextAction c={c} x={x} />
        </>
      ) : (
        <div className="ms-waiting">
          <span className="muted">
            En attente de la réponse {deName(first)} · {relativeTime(conv.sentAt, "envoyé ")}.
          </span>
          {/* POC only: lets a demo show the reading without waiting. */}
          <button className="link-btn link-btn--muted" onClick={() => simulate(c.id, x, Date.now())}>
            Démo : simuler une réponse
          </button>
        </div>
      )}
    </section>
  );
}

export function Messages() {
  const { id, candidateId } = useParams();
  const campaign = useCampaign(id);
  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status === "scoping") return <Navigate to={`/campagnes/${campaign.id}/cadrage`} replace />;

  const approached = selectedCandidates(campaign).filter((x) => x.conversation && (x.status === "sent" || x.status === "replied"));
  const replied = approached.filter((x) => x.status === "replied").sort((a, b) => (b.conversation?.reply?.at ?? 0) - (a.conversation?.reply?.at ?? 0));
  const waiting = approached.filter((x) => x.status === "sent").sort((a, b) => (b.conversation?.sentAt ?? 0) - (a.conversation?.sentAt ?? 0));
  const current = approached.find((x) => x.id === candidateId) ?? (candidateId ? undefined : replied[0] ?? waiting[0]);
  const queue = toApproach(campaign);

  return (
    <CampaignLayout campaign={campaign} tab="messages">
      {approached.length === 0 ? (
        <section className="empty-state">
          <p className="t-phrase empty-state__title">Aucun message envoyé pour l’instant.</p>
          <p className="muted" style={{ margin: 0 }}>
            {queue.length} A Player{queue.length > 1 ? "s attendent" : " attend"} une première approche. Les réponses apparaîtront ici, en tête de liste.
          </p>
          {queue[0] && (
            <Link to={`/campagnes/${campaign.id}/approche/${queue[0].id}`} className="btn btn--primary btn--small">
              Rédiger la première approche
            </Link>
          )}
        </section>
      ) : (
        <main className={candidateId ? "ms has-selection" : "ms"}>
          <section aria-label="Conversations" className="ms-list">
            <div className="ms-list__label">ONT RÉPONDU · {replied.length}</div>
            {replied.map((x) => (
              <ConversationItem key={x.id} c={campaign} x={x} current={x.id === current?.id} />
            ))}
            {replied.length === 0 && <p className="t-note muted ms-list__empty">Les réponses apparaîtront ici, en tête de liste.</p>}
            <div className="ms-list__label" style={{ paddingTop: 16 }}>
              EN ATTENTE · {waiting.length}
            </div>
            {waiting.map((x) => (
              <ConversationItem key={x.id} c={campaign} x={x} current={x.id === current?.id} />
            ))}
          </section>
          {current ? (
            <Conversation key={current.id} c={campaign} x={current} />
          ) : (
            <section className="ms-conv">
              <p className="muted">Cette conversation n’existe plus dans le projet.</p>
            </section>
          )}
        </main>
      )}
    </CampaignLayout>
  );
}
