import type { ReactNode } from "react";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { funnelOf, shortPortrait } from "../../../domaine/data/campaign";
import type { Campaign } from "../../../domaine/data/types";
import { pendingRefine } from "../../../../../modules/sourcing/web/lib/useRefine";
import { AppShell } from "../AppShell";
import { displayTitle } from "../portrait/Portrait";
import { RefinePanel } from "../../../../../modules/sourcing/web/composants/campaign/RefinePanel";

export type CampaignTab = "candidats" | "messages" | "parametres";

/** The « Affiner » panel stays open across tabs: its state lives in the URL. */
export function useRefinePanel() {
  const [params, setParams] = useSearchParams();
  const open = params.get("affiner") === "1";
  const set = (value: boolean) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set("affiner", "1");
        else next.delete("affiner");
        return next;
      },
      { replace: true },
    );
  return { open, setOpen: set, search: open ? "?affiner=1" : "" };
}

function HeaderPortrait({ campaign }: { campaign: Campaign }) {
  const pending = pendingRefine(campaign);
  const text = shortPortrait(campaign);
  if (!pending?.change || pending.change.kind === "remove") return <>{text}</>;
  // Preview: the change appears in the phrase, highlighted, before it is applied.
  const { change } = pending;
  const preview = shortPortrait({
    ...campaign,
    fields: change.kind === "replace" ? { ...campaign.fields, [change.key]: change.value } : campaign.fields,
    additions: change.kind === "add" ? [...campaign.additions, { key: change.key, value: change.value, at: 0 }] : campaign.additions,
  });
  const i = preview.indexOf(change.value);
  if (i === -1) return <>{preview}</>;
  return (
    <>
      {preview.slice(0, i)}
      <mark className="hl-assistant">{change.value}</mark>
      {preview.slice(i + change.value.length)}
    </>
  );
}

export function CampaignLayout({ campaign, tab, children }: { campaign: Campaign; tab: CampaignTab; children: ReactNode }) {
  const { open, setOpen, search } = useRefinePanel();
  const f = funnelOf(campaign);
  const title = displayTitle(campaign.title) ?? "Sans titre";
  const base = `/campagnes/${campaign.id}`;

  return (
    <AppShell mobileTitle="Projets">
      <div className="cl">
        <div className="cl__main">
          <header className="cl__head">
            <div className="cl__head-row">
              <div className="cl__title">
                <h1 className="t-title">{title}</h1>
                <p className="muted cl__portrait">
                  <HeaderPortrait campaign={campaign} />.{" "}
                  <Link to={`${base}/parametres${search}`} className="cl__portrait-link">
                    Voir le portrait
                  </Link>
                </p>
                <span className="t-note muted cl__funnel-mobile">
                  {f.aPlayers} A Players · {f.approached} approchés · {f.replies} réponse{f.replies > 1 ? "s" : ""}
                </span>
              </div>
              <div className="cl__aside">
                <span className="cl__funnel t-note muted">
                  <span>{f.eligible} profils éligibles</span>
                  <span aria-hidden="true">→</span>
                  <b className="ink">{f.aPlayers} A Players</b>
                  <span aria-hidden="true">→</span>
                  <span>{f.approached} approchés</span>
                  <span aria-hidden="true">→</span>
                  <span>
                    {f.replies} réponse{f.replies > 1 ? "s" : ""}
                  </span>
                </span>
                {campaign.status === "active" && (
                  <button className={open ? "refine-toggle is-open" : "refine-toggle"} aria-pressed={open} onClick={() => setOpen(!open)}>
                    <span aria-hidden="true" className="refine-toggle__r">
                      r
                    </span>
                    Affiner avec l’assistant
                  </button>
                )}
                {/* Shown on every tab (03b); the search must finish before its effect can be previewed. */}
                {campaign.status === "searching" && (
                  <button className="refine-toggle" disabled title="Disponible dès la fin de la recherche">
                    <span aria-hidden="true" className="refine-toggle__r">
                      r
                    </span>
                    Affiner avec l’assistant · à la fin de la recherche
                  </button>
                )}
              </div>
            </div>
            {/* REC-219: three tabs only. */}
            <nav aria-label="Sections du projet" className="tabs">
              <NavLink to={`${base}/candidats${search}`} className={tab === "candidats" ? "tab is-selected" : "tab"} aria-current={tab === "candidats" ? "page" : undefined}>
                Candidats <span className="tab__count">{f.aPlayers}</span>
              </NavLink>
              <NavLink to={`${base}/messages${search}`} className={tab === "messages" ? "tab is-selected" : "tab"} aria-current={tab === "messages" ? "page" : undefined}>
                Messages <span className="tab__count">{f.approached}</span>
              </NavLink>
              <NavLink to={`${base}/parametres${search}`} className={tab === "parametres" ? "tab is-selected" : "tab"} aria-current={tab === "parametres" ? "page" : undefined}>
                Paramètres
              </NavLink>
            </nav>
          </header>
          {children}
        </div>
        {open && <RefinePanel campaign={campaign} onClose={() => setOpen(false)} />}
      </div>
    </AppShell>
  );
}
