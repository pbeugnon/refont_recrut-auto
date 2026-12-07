import { useEffect, useRef, useState } from "react";
import type { Need } from "../../../domaine/data/need";
import { understoodCount } from "../../../domaine/data/need";
import { useSession } from "../../../../../packages/socle/web/data/session";
import { useStore } from "../../../../../packages/socle/web/data/store";
import { fullName, member } from "../../../../../packages/socle/domaine/data/team";
import { STATUS_LABEL, type Campaign } from "../../../../../packages/socle/domaine/data/types";
import { loadBaseCampaign, useBaseCampaigns, useBaseStatus } from "../../../../sourcing/web/lib/base/client";
import type { BaseCampaignRow } from "../../../../sourcing/domaine/base/types";
import { relativeDay } from "../../../../../packages/socle/domaine/dates";
import { stripMarks } from "../../lib/marks";
import { plural } from "../../../../../packages/socle/domaine/transverse/text";
import { campaignName, capitalize, hasReusableNeed, needFromFields, reuseNeed } from "./reuse";

// Speedway 01 · 0 « Reprendre une campagne »: the campaigns whose need can start a new one. Those of
// the store that have a need, then, when the Speedway base runs, Pierre's latest closed campaigns.
// Without the base (or when it does not answer), the store's campaigns alone, without any error.

const BASE_REQUEST = { state: "closed", owner: "pierre", limit: 8 } as const;

interface Props {
  onPick: (need: Need) => void;
  /** A short sentence for the page's status line. */
  onNotice: (text: string) => void;
}

function localMeta(c: Campaign & { need: Need }, me: string): string {
  const checked = c.need.targets.filter((t) => t.checked).length || c.need.targets.length;
  const understood = understoodCount(c.need);
  const parts = [
    STATUS_LABEL[c.status],
    checked > 0 ? `${checked} ${plural(checked, "profil cible", "profils cibles")}` : `${understood} ${plural(understood, "élément compris", "éléments compris")}`,
  ];
  const owner = c.ownerId ?? "pierre";
  if (owner !== me) parts.push(fullName(member(owner)));
  return parts.join(" · ");
}

function baseMeta(row: BaseCampaignRow): string {
  const outcome = row.outcome === "pourvue" ? "Poste pourvu" : row.outcome === "arretee" ? "Arrêté" : STATUS_LABEL[row.status];
  return [outcome, relativeDay(row.closedAt ?? row.lastActivityAt)].join(" · ");
}

export function ReusePicker({ onPick, onNotice }: Props) {
  const { campaigns } = useStore();
  const { me } = useSession();
  const { status } = useBaseStatus();
  const base = useBaseCampaigns(status ? BASE_REQUEST : null);
  const [opening, setOpening] = useState<string>();
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A draft without a name yet (« Sans titre ») is resumed from « Brouillons », not reused.
  const local = campaigns
    .filter(hasReusableNeed)
    .filter((c) => !!(c.title?.trim() || c.need.name?.trim()))
    .sort((a, b) => (b.launchedAt ?? b.createdAt) - (a.launchedAt ?? a.createdAt));
  // A campaign of the base already opened in the store (00b) is listed once, from the store.
  const inStore = new Set(campaigns.map((c) => c.baseId).filter(Boolean));
  const remote = (base.data?.rows ?? []).filter((r) => !inStore.has(r.id));
  // Still asking whether the base runs, or waiting for its campaigns (an error ends the wait silently).
  const waiting = status === undefined || (!!status && !base.data && !base.error);

  const pickRemote = async (row: BaseCampaignRow) => {
    if (opening) return;
    setOpening(row.id);
    try {
      const c = await loadBaseCampaign(row.id);
      if (!alive.current) return;
      const name = capitalize(c.need?.name) ?? capitalize(c.title) ?? row.title;
      onPick(c.need ? reuseNeed(c.need, name) : needFromFields(c, name, row.client));
    } catch {
      if (!alive.current) return;
      setOpening(undefined);
      onNotice(`« ${row.title} » n’a pas pu être ouverte. Réessayez dans un instant.`);
    }
  };

  const pickLocal = (c: Campaign & { need: Need }) => {
    if (opening) return;
    onPick(reuseNeed(c.need, campaignName(c)));
  };

  const empty = local.length === 0 && remote.length === 0 && !waiting;

  return (
    <section aria-labelledby="ar-reuse-t" className="ar-reuse">
      <div className="ar-reuse__head">
        <h2 id="ar-reuse-t" className="ar-h2">
          Quel projet reprendre ?
        </h2>
        <p className="t-note muted">Je reprends son besoin et ses profils cibles ; vous l’ajustez ensuite avec moi.</p>
      </div>

      {empty ? (
        <p className="ar-reuse__empty">Aucun projet à reprendre pour l’instant.</p>
      ) : (
        <ul role="list" className="ar-reuse__list" aria-busy={waiting || undefined}>
          {local.map((c) => (
            <li key={c.id}>
              <ReuseRow
                title={campaignName(c)}
                meta={localMeta(c, me.id)}
                summary={stripMarks(c.need.headline ?? c.need.summary ?? "")}
                disabled={!!opening}
                onClick={() => pickLocal(c)}
              />
            </li>
          ))}
          {remote.map((r) => (
            <li key={r.id}>
              <ReuseRow title={r.title} meta={baseMeta(r)} summary={r.summary} disabled={!!opening} busy={opening === r.id} onClick={() => void pickRemote(r)} />
            </li>
          ))}
          {waiting &&
            [0, 1].map((i) => (
              <li key={`waiting-${i}`} className="ar-reuse__waiting" aria-hidden="true">
                <span className="skeleton" style={{ width: i ? "48%" : "62%" }} />
                <span className="skeleton" style={{ width: i ? "70%" : "38%" }} />
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

interface RowProps {
  title: string;
  meta: string;
  summary?: string;
  disabled: boolean;
  busy?: boolean;
  onClick: () => void;
}

function ReuseRow({ title, meta, summary, disabled, busy, onClick }: RowProps) {
  return (
    <button type="button" className="ar-reuse__row" aria-disabled={disabled || undefined} aria-busy={busy || undefined} onClick={onClick}>
      <span className="ar-reuse__text">
        <b>{title}</b>
        <span className="t-note muted">{meta}</span>
        {summary && <span className="t-note muted ar-reuse__summary">{summary}</span>}
      </span>
      <span className="ar-reuse__go">{busy ? "Ouverture…" : "Partir de ce besoin"}</span>
    </button>
  );
}
