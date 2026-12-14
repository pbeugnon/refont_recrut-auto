import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ScorePill } from "../../../../packages/socle/web/composants/campaign/bits";
import { IconCheck } from "../../../../packages/socle/web/composants/Icons";
import { HiredCard } from "../composants/omega/HiredCard";
import { LetterView } from "../composants/omega/Letter";
import { OmModal } from "../composants/omega/OmModal";
import { ExpiredLink, SignerSummary } from "../composants/omega/Signers";
import { Stepper } from "../../../../packages/socle/web/composants/pipeline/Stepper";
import { relativeTime } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import { isoToTs } from "../../domaine/data/pipeline/offers";
import { memberInitials } from "../../../../packages/socle/domaine/data/team";
import { dayDiff } from "../../../../packages/socle/domaine/dates";
import { useOfferActions } from "../lib/omega/actions";
import { dayMonth, deadlinePhrase, historyMoment, isoLong } from "../../domaine/omega/format";
import { RECRUITER, currentSignerIndex, demoAnswer, letterOf, offerSteps, signedCount, suggestsAside, useOfferData, type OfferData } from "../lib/omega/offer";
import { deName } from "../../../../packages/socle/domaine/beta/format";

// 13 · Offre envoyée · décision et signature. Journey in steps; porte 3: accepted → electronic
// signature → hire; refused → set aside or end of the relation. The candidate's answer is read by
// the assistant and applies by itself, as at porte 1.

type Actions = ReturnType<typeof useOfferActions>;

function Validated({ d, actions }: { d: OfferData; actions: Actions }) {
  const { offer, validator, first } = d;
  const deadline = offer.conditions.deadline ? isoToTs(offer.conditions.deadline) : undefined;
  const fresh = deadline !== undefined && deadline >= Date.now();
  return (
    <section className="om-card" aria-labelledby="om-validated-title">
      <div className="om-card__who">
        <span className="person-avatar person-avatar--soft om-avatar-36" aria-hidden="true">
          {memberInitials(validator)}
        </span>
        <h2 id="om-validated-title" className="h-sub">
          L’offre est validée par {validator.firstName}.
        </h2>
      </div>
      {offer.validation?.comment && <blockquote className="om-quote">« {offer.validation.comment} »</blockquote>}
      <button className="btn btn--primary om-self-start" onClick={actions.sendToCandidate}>
        Envoyer l’offre à {first} par e-mail
      </button>
      <span className="t-note muted">
        {first} reçoit la lettre et les conditions. Réponse attendue avant le {fresh ? isoLong(offer.conditions.deadline) : "délai proposé de 7 jours"}.
      </span>
    </section>
  );
}

function Waiting({ d, actions }: { d: OfferData; actions: Actions }) {
  const { offer, first } = d;
  const deadline = offer.conditions.deadline ? isoToTs(offer.conditions.deadline) : undefined;
  const late = deadline !== undefined && dayDiff(deadline) <= 1;

  if (late && deadline !== undefined) {
    // EtatsOmega · « Pas encore de réponse »: same logic as the follow-ups of a set-aside candidate.
    const reminder = new Date().getHours() < 18 ? "ce soir à 18 h" : "demain à 9 h";
    return (
      <section className="om-card" aria-labelledby="om-late-title">
        <h2 id="om-late-title" className="h-sub">
          {first} n’a pas encore répondu.
        </h2>
        <span className="t-note muted">
          {offer.openedAt ? `Offre ouverte le ${dayMonth(offer.openedAt)}` : "Offre pas encore ouverte"} · date limite {deadlinePhrase(deadline)}.
        </span>
        <span className="om-note">
          <b>Relance automatique</b> {reminder}.
        </span>
        <button className="btn btn--secondary btn--small om-self-start" onClick={actions.extendDeadline}>
          Prolonger le délai
        </button>
      </section>
    );
  }

  return (
    <section className="om-card" aria-labelledby="om-wait-title">
      <h2 id="om-wait-title" className="h-sub">
        En attente de la réponse {deName(first)}
      </h2>
      <span className="muted">
        Envoyée par e-mail le {offer.sentAt ? dayMonth(offer.sentAt) : "—"}
        {deadline !== undefined ? ` · date limite ${deadlinePhrase(deadline)}` : ""}
      </span>
      <span className="t-note" role="status">
        {offer.openedAt ? (
          <span className="om-done">
            <IconCheck />
            Offre ouverte par {first} · {relativeTime(offer.openedAt)}
          </span>
        ) : (
          <span className="muted">Pas encore ouverte.</span>
        )}
      </span>
    </section>
  );
}

function ReadingPending({ first, text }: { first: string; text: string }) {
  return (
    <section className="reading-card om-reading" role="status" aria-label={`Réponse ${deName(first)}, lecture en cours`}>
      <div className="reading-card__kicker">
        <span aria-hidden="true" className="avatar-r avatar-r--28">
          r
        </span>
        <span>JE LIS SA RÉPONSE</span>
      </div>
      <blockquote className="om-quote om-quote--peach">« {text} »</blockquote>
      <span className="skeleton" style={{ width: "60%", height: 16 }} />
    </section>
  );
}

function Reading({ d, actions }: { d: OfferData; actions: Actions }) {
  const { offer, first } = d;
  const [changing, setChanging] = useState(false);
  const reply = offer.reply!;
  const accepted = reply.reading === "accepted";
  const canChange = (offer.status === "refused" && !offer.afterRefusal) || (offer.status === "signing" && signedCount(offer) === 0) || offer.status === "accepted";
  const applied = accepted
    ? offer.status === "signing" || offer.status === "hired"
      ? "le contrat est parti en signature"
      : "offre acceptée"
    : "l’offre passe en « Refusée »";

  return (
    <section className="reading-card om-reading" aria-labelledby="om-reading-title">
      <div className="reading-card__kicker">
        <span aria-hidden="true" className="avatar-r avatar-r--28">
          r
        </span>
        <span>MA LECTURE DE SA RÉPONSE</span>
      </div>
      <h2 id="om-reading-title" className="t-section">
        {first} {accepted ? "accepte l’offre." : "décline l’offre."}
      </h2>
      <blockquote className="om-quote om-quote--peach">« {reply.text} »</blockquote>
      <div className="reading-card__applied">
        <span className="reading-card__applied-text">
          <IconCheck />
          {reply.corrected ? "Corrigé par vous" : "Appliqué automatiquement"} · {applied}
        </span>
        {canChange && (
          <button className="link-btn link-btn--muted" aria-expanded={changing} onClick={() => setChanging((v) => !v)}>
            {changing ? "Fermer" : "Changer"}
          </button>
        )}
      </div>
      {changing && (
        <fieldset className="reading-card__change">
          <legend className="t-note muted">Corriger la lecture</legend>
          {(["accepted", "refused"] as const).map((kind) => (
            <label key={kind} className="ms-opt">
              <input
                type="radio"
                name={`reading-${offer.id}`}
                checked={reply.reading === kind}
                onChange={() => {
                  actions.correctReading(kind);
                  setChanging(false);
                }}
              />
              {kind === "accepted" ? "Accepte l’offre" : "Décline l’offre"}
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}

function AfterRefusal({ d, actions }: { d: OfferData; actions: Actions }) {
  const { offer, first } = d;
  const { pipeline } = usePipeline();
  const choice = offer.afterRefusal;

  if (choice?.kind === "aside") {
    const relation = pipeline.relations.find((r) => r.id === choice.relationId);
    return (
      <section className="om-card" aria-labelledby="om-after-title">
        <h2 id="om-after-title" className="h-sub">
          {first} est dans « À reprendre ».
        </h2>
        <span className="muted">
          {relation ? `Reprise du contact le ${dayMonth(relation.resumeAt)}. ` : ""}Les relances partent automatiquement.
        </span>
        {relation && (
          <Link to={`/a-reprendre/${relation.id}`} className="om-link om-self-start">
            Voir dans « À reprendre »
          </Link>
        )}
      </section>
    );
  }
  if (choice?.kind === "end") {
    return (
      <section className="om-card" aria-labelledby="om-after-title">
        <h2 id="om-after-title" className="h-sub">
          Relation terminée pour ce projet.
        </h2>
        <span className="muted">{first} ne recevra plus de message de ce projet.</span>
      </section>
    );
  }

  const hint = offer.reply ? suggestsAside(offer.reply.text) : undefined;
  return (
    <section className="om-card" aria-labelledby="om-after-title">
      <h2 id="om-after-title" className="h-sub">
        Que fait-on ensuite ?
      </h2>
      {hint && (
        <p className="om-suggest">
          <span aria-hidden="true" className="avatar-r avatar-r--28">
            r
          </span>
          <span>
            Je suggère la mise de côté : {first} a écrit « {hint} ».
          </span>
        </p>
      )}
      <div className="om-actions">
        <button className="btn btn--primary btn--small" onClick={actions.putAside}>
          Mettre de côté · reprise dans 6 mois
        </button>
        <button className="btn btn--secondary btn--small" onClick={actions.endRelation}>
          Mettre fin à la relation
        </button>
      </div>
    </section>
  );
}

function SignatureBlock({ d, actions }: { d: OfferData; actions: Actions }) {
  const { offer, first } = d;
  const sig = offer.signature!;
  const current = currentSignerIndex(offer);
  const all = signedCount(offer) === sig.signers.length;
  return (
    <>
      <section className="om-sig" aria-labelledby="om-sig-title">
        <div className="om-section-head">
          <h2 id="om-sig-title" className="h-sub">
            Signature électronique
          </h2>
          <span className="t-note muted">
            DocuSign · envoyée le {dayMonth(sig.sentAt)} ·{" "}
            <Link to={`/offres/${offer.id}/signature`} className="om-link">
              Voir le détail
            </Link>
          </span>
        </div>
        {sig.linkExpired && !sig.cancelled && current >= 0 && <ExpiredLink who={current === 0 ? first : sig.signers[current].name} onRenew={actions.renewLink} />}
        {sig.cancelled ? (
          <div className="om-card">
            <span className="h-sub">L’enveloppe DocuSign est annulée.</span>
            <span className="t-note muted">L’offre acceptée reste valable ; il suffit d’envoyer une nouvelle enveloppe.</span>
            <button className="btn btn--primary btn--small om-self-start" onClick={actions.newEnvelope}>
              Envoyer une nouvelle enveloppe
            </button>
          </div>
        ) : (
          <SignerSummary offer={offer} first={first} />
        )}
      </section>
      {offer.status === "signing" && (
        <div className="om-actions">
          <button className="btn btn--primary" disabled={!all} aria-describedby="om-hire-help" onClick={actions.confirmHire}>
            Confirmer l’embauche
          </button>
          <span id="om-hire-help" className="t-note muted">
            {all ? "Les deux signatures sont posées. Le projet pourra ensuite être clôturé." : "Disponible dès que les deux signatures sont posées. Le projet pourra alors être clôturé."}
          </span>
        </div>
      )}
    </>
  );
}

function Track({ d }: { d: OfferData }) {
  const { offer, first } = d;
  const actions = useOfferActions(d);
  const [letterOpen, setLetterOpen] = useState(false);
  const [incoming, setIncoming] = useState<{ kind: "accepted" | "refused"; text: string } | null>(null);
  const s = offer.status;

  // Simulated: the candidate opens the e-mail a few seconds after it leaves.
  useEffect(() => {
    if (s !== "sent" || offer.openedAt) return;
    const t = setTimeout(() => actions.opened(), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, offer.openedAt]);

  // Simulated: the assistant reads the answer, then its reading applies by itself.
  useEffect(() => {
    if (!incoming) return;
    const t = setTimeout(() => {
      actions.answer(incoming.kind, incoming.text);
      setIncoming(null);
    }, 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  const history = [...offer.history].sort((a, b) => b.at - a.at);
  const deadline = offer.conditions.deadline ? isoToTs(offer.conditions.deadline) : undefined;
  const late = deadline !== undefined && dayDiff(deadline) <= 1;

  return (
    <div className="om-screen">
      <header className="om-head">
        <div className="om-head__title">
          <h1 className="t-title">Offre pour {d.name}</h1>
          {d.candidate?.score && <ScorePill score={d.candidate.score} />}
        </div>
        <Stepper label="Étapes de l’offre" steps={offerSteps(d, { hire: true })} />
      </header>

      <main className="om-scroll">
        <div className="om-track">
          <div className="om-track__main">
            {s === "hired" && <HiredCard d={d} actions={actions} />}
            {s === "validated" && <Validated d={d} actions={actions} />}
            {s === "sent" && (incoming ? <ReadingPending first={first} text={incoming.text} /> : <Waiting d={d} actions={actions} />)}
            {offer.reply && s !== "sent" && <Reading d={d} actions={actions} />}
            {s === "refused" && <AfterRefusal d={d} actions={actions} />}
            {offer.signature && s !== "refused" && <SignatureBlock d={d} actions={actions} />}
            {s === "sent" && !incoming && (
              // POC only: the candidate's answer comes from these buttons.
              <div className="om-demo" aria-label="Démonstration">
                <button className="link-btn link-btn--muted" onClick={() => setIncoming({ kind: "accepted", text: demoAnswer("accepted", RECRUITER.firstName) })}>
                  Démo : {first} accepte
                </button>
                <button className="link-btn link-btn--muted" onClick={() => setIncoming({ kind: "refused", text: demoAnswer("refused", RECRUITER.firstName) })}>
                  Démo : {first} refuse
                </button>
                {!late && (
                  <button className="link-btn link-btn--muted" onClick={actions.demoDeadlineTomorrow}>
                    Démo : date limite demain
                  </button>
                )}
              </div>
            )}
          </div>

          <aside className="om-history" aria-labelledby="om-history-title">
            <h2 id="om-history-title" className="h-sub">
              Historique
            </h2>
            <ol className="om-timeline">
              {history.map((h, i) => (
                <li key={`${h.at}-${i}`} className={i === 0 ? "om-event is-latest" : "om-event"}>
                  <span className="om-event__dot" aria-hidden="true" />
                  <span>
                    <b>{h.label}</b>
                    <br />
                    <span className="t-note muted">
                      {historyMoment(h.at)}
                      {h.note ? ` · ${h.note}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <button className="link-btn om-link-btn om-self-start" onClick={() => setLetterOpen(true)}>
              {offer.sentAt ? "Revoir l’offre envoyée" : "Revoir l’offre"}
            </button>
          </aside>
        </div>
      </main>

      {letterOpen && (
        <OmModal
          title={`Offre pour ${d.name}`}
          sub={offer.sentAt ? `Envoyée par e-mail le ${dayMonth(offer.sentAt)}` : `Validée, pas encore envoyée à ${first}`}
          onClose={() => setLetterOpen(false)}
        >
          <LetterView paragraphs={letterOf(d)} label={`Lettre d’offre à ${d.name}`} flat />
        </OmModal>
      )}
    </div>
  );
}

export function SuiviOffre() {
  const { offerId } = useParams();
  const d = useOfferData(offerId);
  if (!d) return <Navigate to="/campagnes" replace />;
  if (["draft", "changes_requested", "validation"].includes(d.offer.status)) return <Navigate to={`/offres/${d.offer.id}`} replace />;
  return (
    <AppShell mobileTitle={`Offre · ${d.name}`}>
      <Track key={d.offer.id} d={d} />
    </AppShell>
  );
}
