import { useEffect, useRef } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useCreateCampaign } from "./components/Sidebar";
import { useStore } from "./data/store";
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
import { usePipeline } from "./data/pipeline";

/** /campagnes/nouvelle creates a draft, so a started conversation can be resumed later. */
function NewCampaign() {
  const create = useCreateCampaign();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    create();
  }, [create]);
  return null;
}

/** Demo helper: restores the seed data. */
function Reset() {
  const { dispatch } = useStore();
  const { dispatchPipeline } = usePipeline();
  const { viewAs } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    // Settings first: the seeded drafts are written with the default account.
    resetSettings();
    viewAs("pierre");
    dispatch({ type: "reset" });
    dispatchPipeline({ type: "pipelineReset" });
    navigate("/campagnes", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export function App() {
  return (
    <>
      <SearchSimulator />
      <ReplySimulator />
      <Routes>
        <Route path="/" element={<Navigate to="/campagnes" replace />} />
        <Route path="/campagnes" element={<Campagnes />} />
        <Route path="/campagnes/nouvelle" element={<NewCampaign />} />
        <Route path="/campagnes/:id/cadrage" element={<Cadrage />} />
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
        <Route path="*" element={<Navigate to="/campagnes" replace />} />
      </Routes>
    </>
  );
}
