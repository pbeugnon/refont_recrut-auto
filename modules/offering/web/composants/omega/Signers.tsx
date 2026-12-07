import type { Offer, Signer } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { deName, shortDay } from "../../../domaine/omega/format";
import { currentSignerIndex, signerInitials } from "../../../domaine/omega/offer";
import { IconCheck, IconError } from "../../../../../packages/socle/web/composants/Icons";

// Signers of the DocuSign envelope, as summarised in the offer follow-up (13), and the
// « lien expiré » state shared with 14. Statuses always in words.

export function SignerAvatar({ s }: { s: Signer }) {
  const placeholder = s.name.startsWith("[");
  return (
    <span className={placeholder ? "om-av om-av--soft" : "om-av"} aria-hidden="true">
      {signerInitials(s)}
    </span>
  );
}

function roleLabel(k: number): string {
  return k === 0 ? "Candidat·e" : "Signataire Diametral";
}

export function SignerSummary({ offer, first }: { offer: Offer; first: string }) {
  const signers = offer.signature?.signers ?? [];
  const current = currentSignerIndex(offer);
  return (
    <ul className="om-signers" aria-label="Signataires">
      {signers.map((s, k) => {
        const signed = s.status === "signed";
        const sub = signed
          ? roleLabel(k)
          : k === current
            ? "Relance automatique demain si toujours en attente"
            : `Après la signature ${k === 1 ? deName(first) : "précédente"}`;
        return (
          <li key={k} className="om-signer">
            <SignerAvatar s={s} />
            <span className="om-signer__who">
              <b>{s.name}</b>
              <span className="t-note muted">{sub}</span>
            </span>
            {signed ? (
              <span className="om-done">
                <IconCheck />
                Signé{s.signedAt ? ` le ${shortDay(s.signedAt)}` : ""}
              </span>
            ) : (
              <span className="pill pill--outline-soft">En attente</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ExpiredLink({ who, onRenew }: { who: string; onRenew: () => void }) {
  return (
    <div className="om-expired" role="alert">
      <div className="om-expired__head">
        <IconError />
        <span className="h-sub">Le lien de signature {deName(who)} a expiré.</span>
      </div>
      <span className="t-note muted">L’offre acceptée reste valable ; seul le lien est à renouveler.</span>
      <button className="btn btn--primary btn--small om-self-start" onClick={onRenew}>
        Renvoyer le lien
      </button>
    </div>
  );
}
