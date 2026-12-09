import { Navigate, useParams } from "react-router-dom";
import { LegacyLancement } from "../composants/lancement/LegacyLancement";
import { QualifiedNeed } from "../composants/lancement/QualifiedNeed";
import { useCampaign } from "../../../../packages/socle/web/data/store";

// /campagnes/:id/lancement
// - A Speedway campaign (with a need): 01b « Le besoin qualifié (avant lancement) ».
// - A campaign scoped with the 11-field portrait (no need): the former 02 « Avant le lancement ».

export function Lancement() {
  const { id } = useParams();
  const campaign = useCampaign(id);

  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status !== "scoping") return <Navigate to={`/campagnes/${campaign.id}/candidats`} replace />;
  return campaign.need ? <QualifiedNeed campaign={campaign} need={campaign.need} /> : <LegacyLancement campaign={campaign} />;
}
