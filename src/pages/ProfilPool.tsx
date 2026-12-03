import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { IconBack } from "../components/Icons";
import { ProfilePane } from "../components/profile/ProfilePane";
import { displayTitle } from "../components/portrait/Portrait";
import { useToast } from "../components/Toast";
import { poolProfiles } from "../data/pool";
import { newId, useStore } from "../data/store";
import type { Candidate } from "../data/types";
import { useBaseProfile, useBaseStatus } from "../lib/base/client";
import { membershipText, relationText } from "../lib/base/labels";
import { SITUATION_LABEL } from "../lib/transverse/search";

// Full profile of someone known to Speedway but in no campaign of the demo (15 · « Ouvrir le
// profil complet »): a profile of the Speedway base (/api/base) or, without the base, of the pool
// (data/pool.ts). Profiles that belong to a campaign of the store open their dossier instead.

export function ProfilPool() {
  const { profileId } = useParams();
  const { campaigns, dispatch } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const { status } = useBaseStatus();
  const remote = useBaseProfile(profileId, !!status);

  for (const c of campaigns) {
    if (c.candidates.some((x) => x.id === profileId)) return <Navigate to={`/campagnes/${c.id}/candidats/${profileId}`} replace />;
  }
  const pool = poolProfiles().find((p) => p.candidate.id === profileId);
  const fromBase = remote.data?.candidate.id === profileId ? remote.data : undefined;
  // With the base, wait for its answer (a profile, or an error: then the pool, if it has it).
  const asking = status === undefined || (!!status && !fromBase && !remote.error);
  if (!fromBase && !pool && !asking) return <Navigate to="/profils" replace />;

  const x: Candidate | undefined = fromBase?.candidate ?? (asking ? undefined : pool?.candidate);
  const targets = campaigns.filter((c) => c.status === "active" || c.status === "searching");
  const situation = fromBase ? SITUATION_LABEL[fromBase.base.situation] : pool?.situation === "aside" ? "Mis·e de côté" : "Jamais contacté·e";
  const latest = fromBase?.base.memberships?.[0];
  const relation = fromBase?.base.relation;

  // TODO(Q21): does a profile added by hand go through the A Player scoring?
  const add = (campaignId: string) => {
    if (!x) return;
    const id = newId("cand");
    dispatch({ type: "addCandidate", campaignId, candidate: { id, name: x.name, role: x.role, company: x.company, location: x.location, years: x.years, why: x.why, match: x.match, status: "to_approach" } });
    setMenu(false);
    const c = campaigns.find((y) => y.id === campaignId);
    toast({ text: `${x.name} ajouté·e à la campagne ${displayTitle(c?.title) ?? ""}.`, action: { label: "Ouvrir", onClick: () => navigate(`/campagnes/${campaignId}/candidats/${id}`) } });
  };

  return (
    <AppShell mobileTitle={x?.name ?? "Profil"}>
      <header className="ap-bar">
        <Link to="/profils" className="back-link">
          <IconBack /> Base de profils
        </Link>
        <span style={{ flex: 1 }} />
        {x && (
          <span className="t-note muted">
            {[situation, latest ? `${latest.campaignName} · ${membershipText(latest)}` : undefined, relation ? relationText(relation) : undefined]
              .filter(Boolean)
              .join(" · ")}
          </span>
        )}
      </header>
      <main className="ap">
        {!x ? (
          <p className="t-note muted" role="status" style={{ padding: 24 }}>
            Ouverture du profil…
          </p>
        ) : (
          <ProfilePane
            x={x}
            profile={fromBase?.profile}
            actions={
              <div className="pp-add">
                <button className="row-btn row-btn--primary" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
                  Ajouter à une campagne ▾
                </button>
                {menu && (
                  <div className="pp-menu" role="menu">
                    {targets.length === 0 && <span className="t-note muted">Aucune campagne active</span>}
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
        )}
      </main>
    </AppShell>
  );
}
