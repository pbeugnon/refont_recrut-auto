import { Link } from "react-router-dom";
import { selectedCandidates } from "../../../../../packages/socle/domaine/data/campaign";
import type { useOfferActions } from "../../../domaine/omega/actions";
import type { OfferData } from "../../../domaine/omega/offer";

// EtatsOmega · « Embauche confirmée »: a sober moment of success. One sentence, two choices.

export function HiredCard({ d, actions }: { d: OfferData; actions: ReturnType<typeof useOfferActions> }) {
  const { offer, campaign } = d;
  const remaining = campaign ? selectedCandidates(campaign).filter((x) => x.id !== offer.candidateId).length : 0;
  const closed = campaign?.status === "closed";
  const start = offer.conditions.debut?.trim();

  return (
    <section className="om-hired" aria-labelledby="om-hired-title">
      <h2 id="om-hired-title" className="t-section">
        {d.name} rejoint Diametral.
      </h2>
      <p className="t-note muted om-hired__line">Les deux signatures sont posées.{start ? ` Prise de poste le ${start}.` : ""}</p>
      <p className="om-hired__line">
        Le projet {d.campaignTitle} a abouti.{" "}
        {remaining === 0 ? "Aucun A Player ne reste dans la liste." : remaining === 1 ? "1 A Player reste dans la liste." : `${remaining} A Players restent dans la liste.`}
      </p>
      {closed ? (
        <p className="om-hired__line" role="status">
          <b>Le projet est clôturé.</b>
        </p>
      ) : offer.campaignKept ? (
        <p className="om-hired__line" role="status">
          Le projet reste ouvert.{" "}
          <Link to={`/campagnes/${offer.campaignId}/candidats`} className="om-link">
            Voir les candidats
          </Link>
        </p>
      ) : (
        <div className="om-actions">
          <button className="btn btn--primary btn--small" onClick={actions.closeCampaign}>
            Clôturer le projet
          </button>
          <button className="btn btn--secondary btn--small" onClick={actions.keepCampaign}>
            La garder ouverte
          </button>
        </div>
      )}
    </section>
  );
}
