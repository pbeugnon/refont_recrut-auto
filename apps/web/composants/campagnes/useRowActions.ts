import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { forgetDeleted, rememberDeleted } from "../../../../packages/socle/web/data/deletedCampaigns";
import { pipelineOf, usePipeline } from "../../../../packages/socle/web/data/pipeline";
import { newId, useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../packages/socle/domaine/data/types";
import { loadBaseCampaign } from "../../../../modules/sourcing/web/lib/base/client";
import { needFromFields, reuseNeed } from "../../../../modules/scoping/web/composants/arrivee/reuse";
import { campaignPath } from "../../../../packages/socle/web/composants/Sidebar";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { closedAtOf, forgetClose, rememberBaseRows, rememberClose } from "./memo";
import type { CampaignRow } from "./model";

// Speedway 00b · what a row does: open its campaign, its settings, close it (after a confirmation),
// reopen it, start a new scoping from its need (as 01·0 « Reprendre une campagne »), or delete it
// (after a confirmation; a toast offers « Annuler »).
// A campaign of the base is opened in the store first (GET /api/base/campagnes/:id, `importCampaign`);
// if the base does not answer, a toast says so and nothing else changes.

export interface RowActions {
  open: (row: CampaignRow) => void;
  settings: (row: CampaignRow) => void;
  /** « Clôturer… »: asks first (CloseDialog). */
  askClose: (row: CampaignRow) => void;
  close: (row: CampaignRow) => void;
  reopen: (row: CampaignRow) => void;
  duplicate: (row: CampaignRow) => void;
  /** « Supprimer… »: asks first (DeleteDialog). */
  askDelete: (row: CampaignRow) => void;
  remove: (row: CampaignRow) => void;
}

export interface RowActionsState {
  /** Stable: rows can be memoised. */
  actions: RowActions;
  /** Key of the row whose campaign is being opened from the base. */
  opening?: string;
  /** The row « Clôturer… » asks about. */
  closing?: CampaignRow;
  cancelClose: () => void;
  /** The row « Supprimer… » asks about. */
  deleting?: CampaignRow;
  cancelDelete: () => void;
}

export function useRowActions(): RowActionsState {
  const { campaigns, dispatch } = useStore();
  const { pipeline, dispatchPipeline } = usePipeline();
  const navigate = useNavigate();
  const toast = useToast();
  const [opening, setOpening] = useState<string>();
  const [closing, setClosing] = useState<CampaignRow>();
  const [deleting, setDeleting] = useState<CampaignRow>();
  // After a close or a reopen, the row moves to the other group: its « … » gets the focus back.
  const [focusId, setFocusId] = useState<string>();

  const latest = useRef({ campaigns, dispatch, pipeline, dispatchPipeline, navigate, toast });
  latest.current = { campaigns, dispatch, pipeline, dispatchPipeline, navigate, toast };
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!focusId) return;
    const target =
      document.querySelector<HTMLElement>(`[data-campaign="${CSS.escape(focusId)}"] .cp-more`) ?? document.getElementById("cp-table");
    target?.focus();
    setFocusId(undefined);
  }, [focusId]);

  const actions = useMemo<RowActions>(() => {
    const find = (row: CampaignRow): Campaign | undefined => {
      const { campaigns } = latest.current;
      return (
        (row.campaignId ? campaigns.find((c) => c.id === row.campaignId) : undefined) ??
        (row.baseId ? campaigns.find((c) => c.baseId === row.baseId) : undefined)
      );
    };

    /** The campaign behind the row; a campaign of the base is loaded, and kept in the store when `keep`. */
    const campaignOf = async (row: CampaignRow, keep: boolean): Promise<Campaign | undefined> => {
      const here = find(row);
      if (here) return here;
      if (!row.baseId || busy.current) return undefined;
      busy.current = true;
      setOpening(row.key);
      try {
        const c = await loadBaseCampaign(row.baseId);
        if (!alive.current) return undefined;
        if (keep) {
          // What the base said of it, to keep its stage and its figures once it changes here.
          if (row.base) rememberBaseRows([row.base], new Set([row.baseId]));
          latest.current.dispatch({ type: "importCampaign", campaign: c });
        }
        return c;
      } catch {
        if (alive.current) latest.current.toast({ text: `« ${row.title} » n’a pas pu être ouverte. Réessayez dans un instant.` });
        return undefined;
      } finally {
        busy.current = false;
        if (alive.current) setOpening(undefined);
      }
    };

    const then = (row: CampaignRow, keep: boolean, act: (c: Campaign) => void) => {
      void campaignOf(row, keep).then((c) => {
        if (c && alive.current) act(c);
      });
    };

    return {
      open: (row) => then(row, true, (c) => latest.current.navigate(campaignPath(c))),
      settings: (row) => then(row, true, (c) => latest.current.navigate(`/campagnes/${c.id}/parametres`)),
      askClose: (row) => setClosing(row),
      close: (row) => {
        setClosing(undefined);
        then(row, true, (c) => {
          const { dispatch, toast } = latest.current;
          const before = c.status;
          rememberClose(c.id, Date.now());
          dispatch({ type: "closeCampaign", campaignId: c.id });
          setFocusId(c.id);
          toast({
            text: `Projet ${row.title} clôturée.`,
            action: {
              label: "Annuler",
              onClick: () => {
                forgetClose(c.id);
                latest.current.dispatch({ type: "campaignPatch", campaignId: c.id, patch: { status: before } });
              },
            },
          });
        });
      },
      reopen: (row) =>
        then(row, true, (c) => {
          const { dispatch, toast } = latest.current;
          const closedAt = closedAtOf(c);
          forgetClose(c.id);
          dispatch({ type: "reopenCampaign", campaignId: c.id });
          setFocusId(c.id);
          toast({
            text: `Projet ${row.title} rouverte.`,
            action: {
              label: "Annuler",
              onClick: () => {
                if (closedAt !== undefined) rememberClose(c.id, closedAt);
                latest.current.dispatch({ type: "closeCampaign", campaignId: c.id });
              },
            },
          });
        }),
      // A new campaign in scoping, from the need (or the fiche) of this one: nothing is changed here.
      duplicate: (row) =>
        then(row, false, (c) => {
          const need = c.need ? reuseNeed(c.need, row.title) : needFromFields(c, row.title, row.base?.client);
          const id = newId("c");
          latest.current.dispatch({ type: "create", id, need, title: need.name });
          latest.current.navigate(`/campagnes/${id}/cadrage`);
        }),
      askDelete: (row) => setDeleting(row),
      // The campaign leaves the store with what the pipeline holds for it; a campaign of the base
      // (read-only) is hidden by the server from now on. « Annuler » puts everything back.
      remove: (row) => {
        setDeleting(undefined);
        const { dispatch, dispatchPipeline, pipeline, toast } = latest.current;
        const c = find(row);
        const ref = { campaignId: c?.id ?? row.campaignId, baseId: row.baseId ?? c?.baseId };
        const items = c ? pipelineOf(pipeline, c.id) : undefined;
        const closedAt = c ? closedAtOf(c) : undefined;
        rememberDeleted(ref);
        if (c) {
          forgetClose(c.id);
          dispatch({ type: "deleteCampaign", campaignId: c.id });
          dispatchPipeline({ type: "pipelineDropCampaign", campaignId: c.id });
        }
        // The row is gone: the focus goes to the table.
        setFocusId(" ");
        toast({
          text: `Projet ${row.title} supprimée.`,
          action: {
            label: "Annuler",
            onClick: () => {
              forgetDeleted(ref);
              if (!c) return;
              latest.current.dispatch({ type: "importCampaign", campaign: c });
              if (items) latest.current.dispatchPipeline({ type: "pipelineRestore", items });
              if (closedAt !== undefined) rememberClose(c.id, closedAt);
            },
          },
        });
      },
    };
  }, []);

  const cancelClose = useMemo(() => () => setClosing(undefined), []);
  const cancelDelete = useMemo(() => () => setDeleting(undefined), []);
  return { actions, opening, closing, cancelClose, deleting, cancelDelete };
}
