import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { INTENT_LABEL, firstName } from "../../../domaine/data/campaign";
import { interviewsOf, offerOf, proposalOf, relationOf, stageOf, usePipeline } from "../../data/pipeline";
import type { Campaign, Candidate } from "../../../domaine/data/types";
import { fullName, member } from "../../../domaine/data/team";
import { formatDayMonthShort, formatTime, formatWhen } from "../../../domaine/dates";
import { ScorePill } from "../campaign/bits";
import { Stepper, type Step } from "./Stepper";
import { offerPath, stageAction, stageLabel } from "./stage";
import { deName } from "../../../domaine/beta/format";

const DECISION_LABEL = { next: "Entretien suivant", aside: "Mis·e de côté", end: "Fin de relation", offer: "Passer à l’offre" } as const;

/** Right side of the candidate dossier once the candidate has been approached. */
export function JourneyPane({ c, x, extra }: { c: Campaign; x: Candidate; extra?: ReactNode }) {
  const { pipeline } = usePipeline();
  const first = firstName(x.name);
  const stage = stageOf(pipeline, x.id);
  const interviews = interviewsOf(pipeline, x.id);
  const proposal = proposalOf(pipeline, x.id);
  const relation = relationOf(pipeline, x.id);
  const offer = offerOf(pipeline, x.id);
  const conv = x.conversation;
  const reading = conv?.reading?.status === "done" ? conv.reading : undefined;

  const steps: Step[] = [
    {
      label: "Approche",
      state: x.status === "replied" ? "done" : "current",
      sub: reading ? `${INTENT_LABEL[reading.intent]} · ${formatDayMonthShort(conv!.reply!.at)}` : conv ? `Envoyée · ${formatDayMonthShort(conv.sentAt)}` : undefined,
    },
    ...[1, 2, 3].map((n): Step => {
      const i = interviews.find((y) => y.n === n);
      if (!i) return { label: `Entretien ${n}`, state: "todo" };
      const decided = !!i.decision;
      return { label: `Entretien ${n}`, state: i.status === "done" && decided ? "done" : "current", sub: formatDayMonthShort(i.start) };
    }),
    {
      label: "Offre",
      state: offer ? (offer.status === "hired" ? "done" : "current") : "todo",
      sub: offer ? stageLabel({ kind: offer.status === "hired" ? "hired" : "offer", offer }) : undefined,
    },
  ];

  // Status sentence and next action.
  let status: string;
  let action = stageAction(c.id, x, stage);
  if (x.score === "C") {
    status = `${first} est écarté·e du parcours (C).`;
    action = undefined;
  } else if (stage.kind === "none" && x.status === "sent") {
    status = `En attente de la réponse ${deName(first)}.`;
    action = { label: "Voir le message", to: `/campagnes/${c.id}/messages/${x.id}` };
  } else if (stage.kind === "none" && reading?.intent === "interested") {
    const lastDecision = interviews[interviews.length - 1]?.decision;
    if (lastDecision?.kind === "next") {
      status = `Entretien ${interviews.length + 1} à organiser.`;
      action = { label: "Proposer des créneaux", to: `/campagnes/${c.id}/creneaux/${x.id}` };
    } else {
      status = `${first} est intéressé·e : proposez des créneaux.`;
      action = { label: "Proposer des créneaux", to: `/campagnes/${c.id}/creneaux/${x.id}` };
    }
  } else if (stage.kind === "none" && reading) {
    status = reading.summary;
    action = { label: "Lire la réponse", to: `/campagnes/${c.id}/messages/${x.id}` };
  } else if (stage.kind === "slots") {
    status = `${stage.proposal.slots.length} créneaux proposés : en attente du choix ${deName(first)}.`;
  } else if (stage.kind === "interview") {
    status = `Entretien ${stage.interview.n} · ${formatWhen(stage.interview.start)} · avec ${fullName(member(stage.interview.interviewerId))}.`;
  } else if (stage.kind === "decision") {
    status = `Compte rendu prêt · décision de ${fullName(member(stage.interview.interviewerId))} attendue.`;
  } else if (stage.kind === "aside") {
    status = `Mis·e de côté · reprise ${formatWhen(stage.relation.resumeAt).split(",")[0]}.`;
  } else if (stage.kind === "offer" || stage.kind === "hired") {
    status = `${stageLabel(stage)}.`;
  } else if (stage.kind === "ended") {
    status = "Fin de relation pour ce projet.";
  } else {
    status = "";
  }

  return (
    <section aria-label={`Parcours ${deName(x.name)}`} className="ap-message dj">
      <div className="ap-message__head">
        <h2 className="t-section">Parcours {deName(first)}</h2>
        {x.score && <ScorePill score={x.score} long />}
      </div>
      <Stepper steps={steps} label={`Parcours ${deName(x.name)}`} />

      <div className="dj-next">
        <p style={{ margin: 0 }}>{status}</p>
        <div className="dj-actions">
          {extra}
          {action && (
            <Link to={action.to} className={extra ? "btn btn--secondary btn--small" : "btn btn--primary btn--small"}>
              {action.label}
            </Link>
          )}
        </div>
      </div>

      <h3 className="h-sub">Historique</h3>
      <ol className="dj-timeline">
        {offer && (
          <li>
            <span className="dj-dot is-current" aria-hidden="true" />
            <div>
              <b>{stageLabel({ kind: offer.status === "hired" ? "hired" : "offer", offer })}</b>
              <span className="t-note muted"> · {offer.conditions.poste}</span>
              <div>
                <Link to={offerPath(offer.id, offer.status)} className="t-note dj-link">
                  Ouvrir l’offre
                </Link>
              </div>
            </div>
          </li>
        )}
        {relation && (
          <li>
            <span className="dj-dot" aria-hidden="true" />
            <div>
              <b>Mis·e de côté le {formatDayMonthShort(relation.since)}</b>
              <span className="t-note muted"> · reprise le {formatDayMonthShort(relation.resumeAt)}</span>
              <div>
                <Link to={`/a-reprendre/${relation.id}`} className="t-note dj-link">
                  Voir les relances
                </Link>
              </div>
            </div>
          </li>
        )}
        {[...interviews].reverse().map((i) => (
          <li key={i.id}>
            <span className={i.status === "done" ? "dj-dot is-done" : "dj-dot is-current"} aria-hidden="true" />
            <div>
              <b>Entretien {i.n}</b>
              <span className="t-note muted">
                {" "}
                · {formatWhen(i.start)} · avec {fullName(member(i.interviewerId))}
              </span>
              {i.report?.status === "ready" && <p className="dj-quote">{i.report.summary}</p>}
              {i.decision && <span className="t-note">Décision : {DECISION_LABEL[i.decision.kind]}</span>}
              <div>
                <Link to={i.status === "done" ? `/entretiens/${i.id}/compte-rendu` : `/entretiens/${i.id}`} className="t-note dj-link">
                  {i.status === "done" ? "Compte rendu" : "Préparer l’entretien"}
                </Link>
              </div>
            </div>
          </li>
        ))}
        {proposal && (
          <li>
            <span className="dj-dot is-done" aria-hidden="true" />
            <div>
              <b>
                {proposal.slots.length} créneau{proposal.slots.length > 1 ? "x" : ""} proposé{proposal.slots.length > 1 ? "s" : ""}
              </b>
              <span className="t-note muted">
                {proposal.sentAt ? ` · ${formatDayMonthShort(proposal.sentAt)}` : ""}
                {proposal.status === "accepted" && proposal.chosen ? ` · choisi : ${formatDayMonthShort(proposal.chosen)}, ${formatTime(proposal.chosen)}` : ""}
                {proposal.status === "sent" ? " · en attente de son choix" : ""}
              </span>
            </div>
          </li>
        )}
        {conv?.reply && (
          <li>
            <span className="dj-dot is-done" aria-hidden="true" />
            <div>
              <b>Réponse {deName(first)}</b>
              <span className="t-note muted"> · {formatWhen(conv.reply.at)}</span>
              <p className="dj-quote">« {conv.reply.text} »</p>
              {reading && <span className="t-note dj-reading">Lecture : {INTENT_LABEL[reading.intent]}</span>}
            </div>
          </li>
        )}
        {conv && (
          <li>
            <span className="dj-dot is-done" aria-hidden="true" />
            <div>
              <b>Message d’approche envoyé</b>
              <span className="t-note muted"> · {formatWhen(conv.sentAt)}</span>
              <details className="dj-details">
                <summary className="t-note">Voir le message</summary>
                <p className="dj-sent">{conv.sentText}</p>
              </details>
            </div>
          </li>
        )}
      </ol>
      <Link to={`/campagnes/${c.id}/messages/${x.id}`} className="t-note dj-link">
        Ouvrir la conversation dans Messages
      </Link>
    </section>
  );
}
