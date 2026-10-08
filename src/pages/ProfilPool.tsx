import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { IconBack } from "../components/Icons";
import { ProfilePane } from "../components/profile/ProfilePane";
import { displayTitle } from "../components/portrait/Portrait";
import { useToast } from "../components/Toast";
import { poolProfiles } from "../data/pool";
import { newId, useStore } from "../data/store";

// Full profile of someone known to Recrut'Auto but in no campaign (15 · « Ouvrir le profil complet »).
// Profiles that belong to a campaign open their dossier instead.

export function ProfilPool() {
  const { profileId } = useParams();
  const { campaigns, dispatch } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [menu, setMenu] = useState(false);

  for (const c of campaigns) {
    if (c.candidates.some((x) => x.id === profileId)) return <Navigate to={`/campagnes/${c.id}/candidats/${profileId}`} replace />;
  }
  const entry = poolProfiles().find((p) => p.candidate.id === profileId);
  if (!entry) return <Navigate to="/profils" replace />;
  const x = entry.candidate;
  const targets = campaigns.filter((c) => c.status === "active" || c.status === "searching");

  // TODO(Q21): does a profile added by hand go through the A Player scoring?
  const add = (campaignId: string) => {
    const id = newId("cand");
    dispatch({ type: "addCandidate", campaignId, candidate: { ...x, id, status: "to_approach" } });
    setMenu(false);
    const c = campaigns.find((y) => y.id === campaignId);
    toast({ text: `${x.name} ajouté·e à la campagne ${displayTitle(c?.title) ?? ""}.`, action: { label: "Ouvrir", onClick: () => navigate(`/campagnes/${campaignId}/candidats/${id}`) } });
  };

  return (
    <AppShell mobileTitle={x.name}>
      <header className="ap-bar">
        <Link to="/profils" className="back-link">
          <IconBack /> Base de profils
        </Link>
        <span style={{ flex: 1 }} />
        <span className="t-note muted">{entry.situation === "aside" ? "Mis·e de côté" : "Jamais contacté·e"}</span>
      </header>
      <main className="ap">
        <ProfilePane
          x={x}
          actions={
            <div className="pp-add">
              <button className="row-btn row-btn--primary" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
                Ajouter à une campagne ▾
              </button>
              {menu && (
                <div className="pp-menu" role="menu">
                  {targets.map((c) => (
                    <button key={c.id} role="menuitem" onClick={() => add(c.id)}>
                      {displayTitle(c.title) ?? "Sans titre"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          }
        />
      </main>
    </AppShell>
  );
}
