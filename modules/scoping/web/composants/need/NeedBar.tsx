import { checkedTargets, understoodCount } from "../../../domaine/data/need";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { useNeedCounts } from "../../../../sourcing/web/lib/base/needCounts";
import { exchangeStart, isFresh } from "./fresh";
import { formatCount } from "./TargetList";

// Speedway 01 · small screens (≤ 900 px): the sheet never covers the conversation. A compact bar
// sits above it (« Le besoin · 3 profils cochés · 47 en base », what was understood « à l’instant »)
// and « Tout voir » opens the full sheet in a dialog. Hidden on wide screens (speedway-besoin.css).

interface Props {
  campaign: Campaign;
  /** The dialog with the full sheet is open. */
  expanded: boolean;
  onOpen: () => void;
}

export function NeedBar({ campaign, expanded, onOpen }: Props) {
  const need = campaign.need;
  const counts = useNeedCounts(need);
  const since = exchangeStart(campaign);
  const fresh = need?.lines.filter((l) => isFresh(l, since)).at(-1);

  let summary: string;
  if (need && need.targets.length > 0) {
    const k = checkedTargets(need).length;
    summary = `${k} profil${k > 1 ? "s" : ""} coché${k > 1 ? "s" : ""} · ${formatCount(counts.total)} en base`;
  } else {
    const n = understoodCount(need);
    summary = n > 0 ? `${n} élément${n > 1 ? "s" : ""} compris` : "Je remplis la fiche au fil de la conversation";
  }

  return (
    <section aria-label="Le besoin, en bref" className="nd-bar">
      <div className="nd-bar__row">
        <p className="nd-bar__summary" aria-live="polite">
          <b className="nd-bar__title">Le besoin</b> · {summary}
        </p>
        <button type="button" className="nd-bar__all" aria-haspopup="dialog" aria-expanded={expanded} onClick={onOpen}>
          Tout voir
        </button>
      </div>
      {fresh && (
        <p className="nd-bar__fresh">
          <b>À l’instant :</b> {fresh.label} · {fresh.value}
        </p>
      )}
    </section>
  );
}
