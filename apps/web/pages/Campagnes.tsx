import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { AppShell } from "../../../packages/socle/web/composants/AppShell";
import { CampaignRowView } from "../composants/campagnes/CampaignRowView";
import { CloseDialog } from "../composants/campagnes/CloseDialog";
import { DeleteDialog } from "../composants/campagnes/DeleteDialog";
import { ME, PAGE, type CampaignRow, type Counts, type ListFilters } from "../composants/campagnes/model";
import { Toolbar } from "../composants/campagnes/Toolbar";
import { useCampaignList } from "../composants/campagnes/useCampaignList";
import { useRowActions, type RowActions } from "../composants/campagnes/useRowActions";
import { IconPlus } from "../../../packages/socle/web/composants/Icons";
import { useCreateCampaign } from "../../../packages/socle/web/composants/Sidebar";
import { useSession } from "../../../packages/socle/web/data/session";
import type { CampaignsSort, CampaignsState } from "../../../modules/sourcing/domaine/base/types";
import { formatNumber } from "../../../packages/socle/domaine/transverse/text";

// Speedway 00b · Campagnes (toutes les campagnes).
// Reference: .reference/speedway/dc/18-00b-Campagnes-toutes-les-campagnes.dc.html
// Every campaign of the team, in progress then finished: its stage, its figures, its last activity.
// With the Speedway base the team's campaigns join those of this browser (50 at a time); without it,
// the campaigns of the store alone, the same way. The filters live in the URL
// (?etat=en-cours|terminees&responsable=moi&tri=creation|titre&q=…), so that « retour » keeps them.

const STATE_PARAM: Record<CampaignsState, string | undefined> = { all: undefined, live: "en-cours", closed: "terminees" };
const SORT_PARAM: Record<CampaignsSort, string | undefined> = { activity: undefined, created: "creation", title: "titre" };

function stateOf(value: string | null): CampaignsState {
  return value === "en-cours" ? "live" : value === "terminees" ? "closed" : "all";
}

function sortOf(value: string | null): CampaignsSort {
  return value === "creation" ? "created" : value === "titre" ? "title" : "activity";
}

/** « 5 en cours, dont 3 avec des candidats en discussion · 2 terminées ». */
function summaryText(s: Counts): string {
  const live = s.live === 0 ? "Aucun projet en cours" : `${formatNumber(s.live)} en cours`;
  const discussing = s.live > 0 && s.discussing > 0 ? `, dont ${formatNumber(s.discussing)} avec des candidats en discussion` : "";
  const closed = s.closed > 0 ? ` · ${formatNumber(s.closed)} ${s.closed > 1 ? "terminés" : "terminé"}` : "";
  return `${live}${discussing}${closed}`;
}

function campaignsText(n: number): string {
  return n === 0 ? "Aucun projet" : `${formatNumber(n)} ${n > 1 ? "projets" : "projet"}`;
}

const SKELETON_ROWS = [0, 1, 2, 3];

function SkeletonRows() {
  return (
    <>
      {SKELETON_ROWS.map((i) => (
        <div key={i} className="cp-row cp-row--skeleton" aria-hidden="true">
          <span className="cp-c cp-c--main">
            <span className="skeleton cp-skel cp-skel--title" />
            <span className="skeleton cp-skel cp-skel--line" />
            <span className="skeleton cp-skel cp-skel--short" />
          </span>
          <span className="cp-c cp-c--stage">
            <span className="skeleton cp-skel cp-skel--bar" />
            <span className="skeleton cp-skel cp-skel--short" />
          </span>
          <span className="cp-c cp-c--counts">
            <span className="skeleton cp-skel cp-skel--line" />
          </span>
          <span className="cp-c cp-c--act">
            <span className="skeleton cp-skel cp-skel--short" />
          </span>
          <span className="cp-c cp-c--more" />
        </div>
      ))}
    </>
  );
}

interface GroupProps {
  label: string;
  count: number;
  rows: CampaignRow[];
  actions: RowActions;
  opening?: string;
  limited: boolean;
}

function Group({ label, count, rows, actions, opening, limited }: GroupProps) {
  if (rows.length === 0) return null;
  return (
    <div role="rowgroup" className="cp-group">
      <div role="row" className="cp-grp-row">
        <span role="rowheader" aria-colspan={5} className="cp-grp">
          {label} · {formatNumber(count)}
        </span>
      </div>
      {rows.map((row) => (
        <CampaignRowView key={row.key} row={row} actions={actions} opening={opening === row.key} limited={limited} />
      ))}
    </div>
  );
}

export function Campagnes() {
  const [params, setParams] = useSearchParams();
  const etat = params.get("etat");
  const responsable = params.get("responsable");
  const tri = params.get("tri");
  const q = params.get("q") ?? "";
  const filters = useMemo<ListFilters>(
    () => ({ state: stateOf(etat), owner: responsable === "moi" ? ME : "all", q, sort: sortOf(tri) }),
    [etat, responsable, q, tri],
  );

  const setParam = useCallback(
    (name: string, value: string | undefined) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const onSearch = useCallback((text: string) => setParam("q", text.trim() ? text : undefined), [setParam]);
  const onState = useCallback((state: CampaignsState) => setParam("etat", STATE_PARAM[state]), [setParam]);
  const onOwner = useCallback((owner: string) => setParam("responsable", owner === ME ? "moi" : undefined), [setParam]);
  const onSort = useCallback((sort: CampaignsSort) => setParam("tri", SORT_PARAM[sort]), [setParam]);

  // Pages of 50, counted again from the first one when a filter changes.
  const filterKey = `${filters.state}|${filters.owner}|${filters.q.trim()}|${filters.sort}`;
  const [paging, setPaging] = useState({ key: filterKey, pages: 1 });
  const wanted = paging.key === filterKey ? paging.pages : 1;
  const list = useCampaignList(filters, wanted);

  const { actions, opening, closing, cancelClose, deleting, cancelDelete } = useRowActions();
  const { isRecruiter } = useSession();
  const createCampaign = useCreateCampaign();

  // « Afficher 50 campagnes de plus »: the focus goes to the first row that came.
  const table = useRef<HTMLDivElement>(null);
  const [focusFrom, setFocusFrom] = useState<{ key: string; index: number }>();
  const showMore = () => {
    if (list.fetching) return;
    setFocusFrom({ key: filterKey, index: list.shown });
    setPaging({ key: filterKey, pages: wanted + 1 });
  };
  useEffect(() => {
    if (!focusFrom) return;
    if (focusFrom.key !== filterKey) return setFocusFrom(undefined);
    if (list.shown <= focusFrom.index) return;
    table.current?.querySelectorAll<HTMLElement>(".cp-link")[focusFrom.index]?.focus();
    setFocusFrom(undefined);
  }, [focusFrom, filterKey, list.shown]);

  const settled = !list.loading && !list.stale;
  const announce = settled ? campaignsText(list.total) : "";
  const search = filters.q.trim();

  // Nothing for these filters (the table stays, with its headers, so that the filters stay in reach).
  let none: ReactNode = null;
  if (settled && !list.empty && list.shown === 0 && !list.hasMore) {
    if (search)
      none = (
        <>
          <p className="cp-none__text">Aucun projet ne correspond à « {search} ».</p>
          <button type="button" className="link-btn" onClick={() => onSearch("")}>
            Effacer la recherche
          </button>
        </>
      );
    else if (filters.owner === ME && (list.counts?.all ?? 0) === 0)
      none = (
        <>
          <p className="cp-none__text">Vous ne pilotez aucun projet.</p>
          <button type="button" className="link-btn" onClick={() => onOwner("all")}>
            Voir toute l’équipe
          </button>
        </>
      );
    else
      none = <p className="cp-none__text">{filters.state === "closed" ? "Aucun projet terminé pour l’instant." : "Aucun projet en cours."}</p>;
  }

  const remaining = Math.max(1, list.total - list.shown);
  const next = Math.min(PAGE, remaining);

  return (
    <AppShell mobileTitle="Projets">
      <main className="page">
        <div className="cp">
          <header className="cp-head">
            <div className="cp-head__text">
              <h1 className="t-title">Projets</h1>
              {!list.empty &&
                (list.summary ? (
                  <p className="cp-sub">{summaryText(list.summary)}</p>
                ) : (
                  <span className="skeleton cp-sub-skel" aria-hidden="true" />
                ))}
            </div>
            {isRecruiter && !list.empty && (
              <button type="button" className="cp-new" onClick={createCampaign}>
                <IconPlus />
                Nouveau projet
              </button>
            )}
          </header>

          {list.empty ? (
            <div className="cp-empty">
              <p className="t-phrase cp-empty__text">Aucun projet. Décrivez votre premier besoin.</p>
              {isRecruiter && (
                <button type="button" className="btn btn--primary" onClick={createCampaign}>
                  Nouveau projet
                </button>
              )}
            </div>
          ) : (
            <>
              <Toolbar filters={filters} counts={list.counts} onSearch={onSearch} onState={onState} onOwner={onOwner} onSort={onSort} />

              <div
                ref={table}
                id="cp-table"
                tabIndex={-1}
                role="table"
                aria-label="Projets"
                aria-busy={!settled || undefined}
                className="cp-table"
              >
                <div role="rowgroup">
                  <div role="row" className="cp-th">
                    <span role="columnheader">Projet</span>
                    <span role="columnheader">Étape</span>
                    <span role="columnheader">Candidats</span>
                    <span role="columnheader">Dernière activité</span>
                    <span role="columnheader">
                      <span className="sr-only">Actions</span>
                    </span>
                  </div>
                </div>
                {list.loading ? (
                  <SkeletonRows />
                ) : (
                  <>
                    <Group
                      label="En cours"
                      count={list.counts?.live ?? list.live.length}
                      rows={list.live}
                      actions={actions}
                      opening={opening}
                      limited={!isRecruiter}
                    />
                    <Group
                      label="Terminés"
                      count={list.counts?.closed ?? list.closed.length}
                      rows={list.closed}
                      actions={actions}
                      opening={opening}
                      limited={!isRecruiter}
                    />
                  </>
                )}
              </div>

              {none && <div className="cp-none">{none}</div>}

              {list.hasMore && (
                <div className="cp-more-row">
                  <button type="button" className="btn btn--secondary cp-more-btn" onClick={showMore} aria-disabled={list.fetching || undefined}>
                    {list.fetching ? "Chargement des projets…" : `Afficher ${formatNumber(next)} ${next > 1 ? "projets" : "projet"} de plus`}
                  </button>
                  <span className="cp-more-row__count">
                    {formatNumber(list.shown)} sur {formatNumber(list.total)}
                  </span>
                </div>
              )}

              {list.closed.length > 0 && (
                <p className="cp-note">
                  Un projet terminé garde ses candidats : ils restent dans la base de profils et peuvent être repris dans un nouveau projet.
                </p>
              )}
            </>
          )}
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>
        </div>
      </main>
      {closing && <CloseDialog row={closing} onConfirm={() => actions.close(closing)} onCancel={cancelClose} />}
      {deleting && <DeleteDialog row={deleting} onConfirm={() => actions.remove(deleting)} onCancel={cancelDelete} />}
    </AppShell>
  );
}
