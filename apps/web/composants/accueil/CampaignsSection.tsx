import { Link } from "react-router-dom";
import { useStore } from "../../../../packages/socle/web/data/store";
import { useBaseCampaigns, useBaseStatus } from "../../../../modules/sourcing/web/lib/base/client";
import { STAGES, type CampaignDigest } from "../../domaine/accueil";
import { formatNumber } from "../../../../packages/socle/domaine/transverse/text";
import { campaignPath, useCreateCampaign } from "../../../../packages/socle/web/composants/Sidebar";

// Speedway 00 · « Où en sont vos campagnes »: three campaigns, their step in words and a bar of the
// six steps (Cadrage · Recherche · Approche · Entretiens · Offre · Signature).

/**
 * « Voir les N campagnes »: what 00b lists by default, the whole team (« Toutes »). The store alone
 * without the base; with it, the campaigns of the base plus the ones created here. null while the
 * base counts (the link then says « Voir toutes les campagnes »).
 */
function useCampaignTotal(): number | null {
  const { campaigns } = useStore();
  const { status } = useBaseStatus();
  const base = useBaseCampaigns(status ? { state: "all", owner: "all", limit: 1 } : null);
  if (status === null || base.error) return campaigns.length;
  if (status === undefined || !base.data) return null;
  return campaigns.filter((c) => !c.baseId).length + base.data.counts.all;
}

export function CampaignsSection({ digests }: { digests: CampaignDigest[] }) {
  const total = useCampaignTotal();
  const create = useCreateCampaign();
  const all = total === null ? "Voir tous les projets" : total === 1 ? "Voir le projet" : `Voir les ${formatNumber(total)} projets`;

  return (
    <section className="ac-zone ac-camps-sec" aria-labelledby="ac-camp-t">
      <div className="ac-zone__head">
        <h2 id="ac-camp-t" className="ac-h2">
          Où en sont vos projets
        </h2>
        <Link to="/campagnes" className="ac-link">
          {all}
        </Link>
      </div>
      {digests.length ? (
        <>
          <ul className="ac-camps">
            {digests.map((d) => (
              <li key={d.campaign.id}>
                <Link to={campaignPath(d.campaign)} className="ac-c">
                  <b className="ac-c__title">{d.title}</b>
                  <span className="ac-meta">{d.text}</span>
                  {/* The step is written in words above; the bar repeats it for the eye. */}
                  <span className="ac-bar" aria-hidden="true">
                    {STAGES.map((label, i) => (
                      <span key={label} className={d.complete || i < d.stage ? "is-done" : i === d.stage ? "is-current" : undefined} />
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="ac-legend ac-meta" aria-hidden="true">
            {STAGES.join(" · ")}
          </p>
        </>
      ) : (
        <div className="ac-empty ac-empty--action">
          <span>Aucun projet lancé pour l’instant.</span>
          <button type="button" className="btn btn--secondary btn--small" onClick={create}>
            Nouveau projet
          </button>
        </div>
      )}
    </section>
  );
}
