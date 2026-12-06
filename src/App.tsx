import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { clearDeleted, isHiddenBase } from "./data/deletedCampaigns";
import { useStore } from "./data/store";
import { loadBaseCampaign } from "./lib/base/client";
import { resetSettings } from "./data/settings";
import { useSession } from "./data/session";
import { ReplySimulator } from "./lib/ReplySimulator";
import { SearchSimulator } from "./lib/SearchSimulator";
import { Approche } from "./pages/campaign/Approche";
import { Candidats } from "./pages/campaign/Candidats";
import { ProfilPool } from "./pages/ProfilPool";
import { Messages } from "./pages/campaign/Messages";
import { Parametres } from "./pages/campaign/Parametres";
import { Cadrage } from "./pages/Cadrage";
import { Campagnes } from "./pages/Campagnes";
import { Lancement } from "./pages/Lancement";
import { AReprendre } from "./pages/beta/AReprendre";
import { CompteRendu } from "./pages/beta/CompteRendu";
import { Creneaux } from "./pages/beta/Creneaux";
import { EntretienLive } from "./pages/beta/EntretienLive";
import { EntretienPrep } from "./pages/beta/EntretienPrep";
import { MesEntretiens } from "./pages/beta/MesEntretiens";
import { Offre } from "./pages/omega/Offre";
import { OffresAValider } from "./pages/omega/OffresAValider";
import { Signature } from "./pages/omega/Signature";
import { SuiviOffre } from "./pages/omega/SuiviOffre";
import { BaseProfils } from "./pages/transverse/BaseProfils";
import { Compte } from "./pages/transverse/Compte";
import { Entreprise } from "./pages/transverse/Entreprise";
import { Monitoring } from "./pages/transverse/Monitoring";
import { RendezVous } from "./pages/transverse/RendezVous";
import { Accueil } from "./pages/speedway/Accueil";
import { Arrivee } from "./pages/speedway/Arrivee";
import { CadrageVocal } from "./pages/speedway/CadrageVocal";
import { ReunionFiche } from "./pages/speedway/ReunionFiche";
import { ReunionLive } from "./pages/speedway/ReunionLive";
import { ReunionPreparer } from "./pages/speedway/ReunionPreparer";
import { usePipeline } from "./data/pipeline";

/** Demo helper: restores the seed data. */
function Reset() {
  const { dispatch } = useStore();
  const { dispatchPipeline } = usePipeline();
  const { viewAs } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    // Settings first: the seeded drafts are written with the default account.
    resetSettings();
    clearDeleted();
    viewAs("pierre");
    dispatch({ type: "reset" });
    dispatchPipeline({ type: "pipelineReset" });
    navigate("/accueil", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/**
 * A campaign of the base opened by its address (a new tab, a link kept after /reinitialiser:
 * /campagnes/base-cp-0091/candidats) is not in the store yet. 00b imports it before opening it; here
 * the same import runs first, else every campaign page would send the recruiter back to the list.
 */
function useBaseCampaignImport(): boolean {
  const { pathname } = useLocation();
  const { campaigns, dispatch } = useStore();
  const navigate = useNavigate();
  const id = /^\/campagnes\/base-([^/]+)/.exec(pathname)?.[1];
  const missing = id !== undefined && !campaigns.some((c) => c.id === `base-${id}`);
  useEffect(() => {
    if (!missing || id === undefined) return;
    // Deleted on this computer (00b « Supprimer… »): it does not come back through its address.
    if (isHiddenBase(decodeURIComponent(id))) {
      navigate("/campagnes", { replace: true });
      return;
    }
    let live = true;
    loadBaseCampaign(decodeURIComponent(id)).then(
      (campaign) => live && dispatch({ type: "importCampaign", campaign }),
      () => live && navigate("/campagnes", { replace: true }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, missing]);
  return missing;
}

export function App() {
  const importing = useBaseCampaignImport();
  return (
    <>
      <SearchSimulator />
      <ReplySimulator />
      {importing ? (
        <p className="app-opening" role="status">
          Ouverture de la campagne…
        </p>
      ) : (
        <Routes>
          <Route path="/" element={<Navigate to="/accueil" replace />} />
          {/* Speedway: home, campaigns, and « Le besoin » (01·0 → 01 écrit ou vocal → 01b; 01c → 01d → 01e) */}
          <Route path="/accueil" element={<Accueil />} />
          <Route path="/campagnes" element={<Campagnes />} />
          <Route path="/campagnes/nouvelle" element={<Arrivee />} />
          <Route path="/campagnes/nouvelle/reunion" element={<ReunionPreparer />} />
          <Route path="/campagnes/:id/cadrage" element={<Cadrage />} />
          <Route path="/campagnes/:id/cadrage/vocal" element={<CadrageVocal />} />
          <Route path="/campagnes/:id/reunion" element={<ReunionLive />} />
          <Route path="/campagnes/:id/reunion/fiche" element={<ReunionFiche />} />
          <Route path="/campagnes/:id/lancement" element={<Lancement />} />
          <Route path="/campagnes/:id" element={<Navigate to="candidats" replace />} />
          <Route path="/campagnes/:id/candidats" element={<Candidats />} />
          <Route path="/campagnes/:id/candidats/retires" element={<Candidats view="removed" />} />
          <Route path="/campagnes/:id/messages" element={<Messages />} />
          <Route path="/campagnes/:id/messages/:candidateId" element={<Messages />} />
          <Route path="/campagnes/:id/parametres" element={<Parametres />} />
          <Route path="/campagnes/:id/approche/:candidateId" element={<Approche />} />
          <Route path="/campagnes/:id/candidats/:candidateId" element={<Approche />} />
          <Route path="/profils/:profileId" element={<ProfilPool />} />
          {/* Beta */}
          <Route path="/campagnes/:id/creneaux/:candidateId" element={<Creneaux />} />
          <Route path="/entretiens/:interviewId" element={<EntretienPrep />} />
          <Route path="/entretiens/:interviewId/en-cours" element={<EntretienLive />} />
          <Route path="/entretiens/:interviewId/compte-rendu" element={<CompteRendu />} />
          <Route path="/mes-entretiens" element={<MesEntretiens />} />
          <Route path="/mes-entretiens/:interviewId" element={<MesEntretiens />} />
          <Route path="/a-reprendre" element={<AReprendre />} />
          <Route path="/a-reprendre/:relationId" element={<AReprendre />} />
          {/* Omega */}
          <Route path="/offres/:offerId" element={<Offre />} />
          <Route path="/offres/:offerId/suivi" element={<SuiviOffre />} />
          <Route path="/offres/:offerId/signature" element={<Signature />} />
          <Route path="/offres-a-valider" element={<OffresAValider />} />
          <Route path="/offres-a-valider/:offerId" element={<OffresAValider />} />
          {/* Transverse */}
          <Route path="/profils" element={<BaseProfils />} />
          <Route path="/rendez-vous" element={<RendezVous />} />
          <Route path="/compte" element={<Compte />} />
          <Route path="/entreprise" element={<Entreprise />} />
          <Route path="/monitoring" element={<Monitoring />} />
          <Route path="/reinitialiser" element={<Reset />} />
          {/* REC-209: no route leads to the old campaign form. */}
          <Route path="*" element={<Navigate to="/accueil" replace />} />
        </Routes>
      )}
    </>
  );
}
