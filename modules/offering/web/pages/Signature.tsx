import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { IconBack, IconCheck } from "../../../../packages/socle/web/composants/Icons";
import { HiredCard } from "../composants/omega/HiredCard";
import { OmModal } from "../composants/omega/OmModal";
import { ExpiredLink, SignerAvatar } from "../composants/omega/Signers";
import { Stepper } from "../../../../packages/socle/web/composants/pipeline/Stepper";
import type { Signer } from "../../../../packages/socle/domaine/data/pipeline/types";
import { TEAM, fullName } from "../../../../packages/socle/domaine/data/team";
import { useOfferActions } from "../../domaine/omega/actions";
import { dayAndTime, dayMonth, deName } from "../../domaine/omega/format";
import { composeContract } from "../../domaine/omega/letter";
import { currentSignerIndex, offerSteps, signedCount, useOfferData, type OfferData } from "../../domaine/omega/offer";

// 14 · Signature (DocuSign). The contract is generated from the validated offer; signing order:
// the candidate, then the Diametral signer (Q19: still to name). Envelope follow-up, automatic
// reminders; resend the link, change the Diametral signer, cancel the envelope. Once both have
// signed: the contract is filed, the hire is confirmed, the campaign can be closed.

type Actions = ReturnType<typeof useOfferActions>;

const LINES: number[][] = [
  [90, 75, 85, 60, 80, 70],
  [85, 90, 65, 80],
  [80, 70, 90, 55],
  [75, 60],
];

function Tag({ label, done, doneWord, pendingWord }: { label: string; done: boolean; doneWord: string; pendingWord: string }) {
  return (
    <span className={done ? "om-tag" : "om-tag om-tag--pending"}>
      <span>{label}</span>
      {done ? (
        <span className="om-inline-icon">
          <IconCheck />
          {doneWord}
        </span>
      ) : (
        <span>{pendingWord}</span>
      )}
    </span>
  );
}

function Contract({ d, onOpen }: { d: OfferData; onOpen: () => void }) {
  const { offer, first } = d;
  const signers = offer.signature!.signers;
  const candidateSigned = signers[0]?.status === "signed";
  const diametralSigned = signers[1]?.status === "signed";
  const title = composeContract(d.name, offer.conditions).title;

  return (
    <section className="om-pane om-pane--linen" aria-labelledby="om-contract-title">
      <div className="om-pane__head">
        <h2 id="om-contract-title" className="h-sub">
          Le contrat
        </h2>
        <span className="t-note muted">Généré à partir de l’offre validée · 4 pages</span>
      </div>
      <ol className="om-pages" aria-label="Aperçu des 4 pages">
        {LINES.map((widths, i) => (
          <li key={i} className="om-page" aria-label={`Page ${i + 1}`}>
            {i === 0 && <b className="t-note">{title}</b>}
            {widths.map((w, k) => (
              <span key={k} className="om-line" style={{ width: `${w}%` }} aria-hidden="true" />
            ))}
            {(i === 1 || i === 2) && <Tag label={`Paraphe · ${first}`} done={candidateSigned} doneWord="fait" pendingWord="à faire" />}
            {i === 3 && (
              <>
                <Tag label={`Signature · ${first}`} done={candidateSigned} doneWord="signé" pendingWord="en attente" />
                <Tag label="Signature · Diametral" done={diametralSigned} doneWord="signé" pendingWord="en attente" />
              </>
            )}
            <span className="t-note muted">p. {i + 1}</span>
          </li>
        ))}
      </ol>
      <button className="link-btn om-link-btn om-self-start" onClick={onOpen}>
        Ouvrir le contrat en grand
      </button>
    </section>
  );
}

function SignerRow({ d, s, k, actions }: { d: OfferData; s: Signer; k: number; actions: Actions }) {
  const { offer, first } = d;
  const sig = offer.signature!;
  const current = currentSignerIndex(offer);
  const isCurrent = k === current && !sig.cancelled;
  const [changing, setChanging] = useState(false);
  const [pick, setPick] = useState(() => TEAM.find((m) => fullName(m) === s.name)?.id ?? "");

  const signed = s.status === "signed";
  const line: string[] = [];
  if (s.status === "waiting") line.push(`Reçoit l’enveloppe après la signature ${deName(first)}`);
  else {
    if (s.receivedAt) line.push(`Reçu le ${dayAndTime(s.receivedAt)}`);
    if (s.openedAt) line.push(`ouvert le ${dayAndTime(s.openedAt)}`);
    else if (!signed) line.push("pas encore ouvert");
    if (s.signedAt) line.push(`signé le ${dayAndTime(s.signedAt)}`);
    if (!signed && s.resentAt) line.push(`lien renvoyé le ${dayAndTime(s.resentAt)}`);
    if (isCurrent && !s.openedAt) line.push("relance automatique demain à 9 h");
  }
  const who = k === 0 ? `${s.name} · candidat·e` : s.name;

  return (
    <li className="om-sg">
      <span className={signed ? "om-sg__n is-done" : isCurrent ? "om-sg__n is-current" : "om-sg__n"} aria-hidden="true">
        {k + 1}
      </span>
      <SignerAvatar s={s} />
      <span className="om-sg__body">
        <span className="om-sg__top">
          <b>
            <span className="sr-only">Signataire {k + 1} : </span>
            {who}
          </b>
          {signed ? (
            <span className="om-done">
              <IconCheck />
              Signé
            </span>
          ) : isCurrent ? (
            <span className="pill om-pill-todo">À signer</span>
          ) : (
            <span className="pill pill--outline-soft">En attente</span>
          )}
        </span>
        <span className="t-note muted">{line.join(" · ")}</span>
        {!signed && !sig.cancelled && (
          <span className="om-sg__actions">
            {isCurrent && !sig.linkExpired && (
              <button className="link-btn om-link-btn" onClick={actions.resendLink}>
                Renvoyer le lien maintenant
              </button>
            )}
            {k === 1 && (
              <button className="link-btn om-link-btn" aria-expanded={changing} onClick={() => setChanging((v) => !v)}>
                Changer de signataire
              </button>
            )}
          </span>
        )}
        {changing && (
          <fieldset className="om-pick">
            <legend className="t-note muted">Qui signe pour Diametral ?</legend>
            {TEAM.map((m) => (
              <label key={m.id} className="ms-opt">
                <input type="radio" name={`signer-${offer.id}`} checked={pick === m.id} onChange={() => setPick(m.id)} />
                {fullName(m)} <span className="t-note muted">· {m.title}</span>
              </label>
            ))}
            <span className="om-actions">
              <button
                className="btn btn--primary btn--small"
                disabled={!pick}
                onClick={() => {
                  actions.changeSigner(pick);
                  setChanging(false);
                }}
              >
                Changer de signataire
              </button>
              <button className="btn btn--quiet btn--small" onClick={() => setChanging(false)}>
                Annuler
              </button>
            </span>
          </fieldset>
        )}
      </span>
    </li>
  );
}

function SignatureScreen({ d }: { d: OfferData }) {
  const { offer, first } = d;
  const sig = offer.signature!;
  const actions = useOfferActions(d);
  const [contractOpen, setContractOpen] = useState(false);
  const total = sig.signers.length;
  const signed = signedCount(offer);
  const all = signed === total;
  const current = currentSignerIndex(offer);
  const hired = offer.status === "hired";
  const contract = composeContract(d.name, offer.conditions);
  const waitingFor = current === 0 ? `En attente de la signature ${deName(first)}.` : "En attente de la signature Diametral.";

  return (
    <div className="om-screen">
      <header className="om-head">
        <Link to={`/offres/${offer.id}/suivi`} className="back-link om-back">
          <IconBack /> Offre pour {d.name}
        </Link>
        <div className="om-head__row">
          <div className="om-head__title om-head__title--stack">
            <h1 className="t-title">Signature du contrat</h1>
            <span className="muted">
              {[d.name, d.campaignTitle, offer.conditions.contrat].filter(Boolean).join(" · ")} · envoyé via DocuSign le {dayMonth(sig.sentAt)}
            </span>
          </div>
          <span className="om-badge">
            <span className="om-badge__n">
              {signed} / {total}
            </span>{" "}
            signatures
          </span>
        </div>
        <Stepper label="Étapes de l’offre" steps={offerSteps(d, { hire: true, sendLabel: "Envoi par e-mail" })} />
      </header>

      <div className="om-split">
        <Contract d={d} onOpen={() => setContractOpen(true)} />

        <section className="om-pane om-signers-pane" aria-labelledby="om-signers-title">
          {hired && <HiredCard d={d} actions={actions} />}

          <div>
            <div className="om-section-head">
              <h2 id="om-signers-title" className="h-sub">
                Signataires, dans l’ordre
              </h2>
              <span className="t-note muted">Enveloppe DocuSign</span>
            </div>
            {sig.linkExpired && !sig.cancelled && current >= 0 && <ExpiredLink who={current === 0 ? first : sig.signers[current].name} onRenew={actions.renewLink} />}
            {sig.cancelled && (
              <div className="om-card">
                <span className="h-sub">L’enveloppe DocuSign est annulée.</span>
                <span className="t-note muted">L’offre acceptée reste valable ; il suffit d’envoyer une nouvelle enveloppe.</span>
                <button className="btn btn--primary btn--small om-self-start" onClick={actions.newEnvelope}>
                  Envoyer une nouvelle enveloppe
                </button>
              </div>
            )}
            <ol className="om-sg-list">
              {sig.signers.map((s, k) => (
                <SignerRow key={`${k}-${s.name}`} d={d} s={s} k={k} actions={actions} />
              ))}
            </ol>
          </div>

          {!hired && (
            <div className="om-box">
              <h2 className="h-sub">Une fois les deux signatures posées</h2>
              <ul className="om-bullets">
                <li>le contrat signé est rangé dans le dossier {deName(first)}, téléchargeable ;</li>
                <li>{first} reçoit sa copie par e-mail, via DocuSign ;</li>
                <li>vous confirmez l’embauche, et le projet peut être clôturé.</li>
              </ul>
            </div>
          )}

          {!hired && !sig.cancelled && current >= 0 && (
            // POC only: the signatures and the expiry come from these buttons.
            <div className="om-demo" aria-label="Démonstration">
              <button className="link-btn link-btn--muted" onClick={actions.sign}>
                {current === 0 ? `Démo : ${first} signe` : "Démo : signer côté Diametral"}
              </button>
              {!sig.linkExpired && (
                <button className="link-btn link-btn--muted" onClick={actions.demoExpire}>
                  Démo : le lien expire
                </button>
              )}
            </div>
          )}

          {!hired && (
            <div className="om-actions om-sg-foot">
              <button className="btn btn--primary" disabled={!all || !!sig.cancelled} aria-describedby="om-sg-help" onClick={actions.confirmHire}>
                Confirmer l’embauche
              </button>
              <span id="om-sg-help" className="t-note muted">
                {sig.cancelled ? "Enveloppe annulée." : all ? "Les deux signatures sont posées." : waitingFor}
              </span>
              <span className="om-foot__spacer" />
              {!sig.cancelled && !all && (
                <button className="link-btn link-btn--muted" onClick={actions.cancelEnvelope}>
                  Annuler l’enveloppe
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {contractOpen && (
        <OmModal title={contract.title} sub={`${d.name} · ${d.campaignTitle} · généré à partir de l’offre validée · modèle générique en attendant le modèle Diametral`} onClose={() => setContractOpen(false)}>
          <article className="om-contract">
            {contract.articles.map((a) => (
              <section key={a.title}>
                <h2 className="om-contract__h">{a.title}</h2>
                <p>{a.text}</p>
              </section>
            ))}
          </article>
        </OmModal>
      )}
    </div>
  );
}

export function Signature() {
  const { offerId } = useParams();
  const d = useOfferData(offerId);
  if (!d) return <Navigate to="/campagnes" replace />;
  if (!d.offer.signature || d.offer.status === "refused") return <Navigate to={`/offres/${d.offer.id}/suivi`} replace />;
  return (
    <AppShell mobileTitle="Signature du contrat">
      <SignatureScreen key={d.offer.id} d={d} />
    </AppShell>
  );
}
