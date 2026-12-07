import { useEffect, useRef, useState } from "react";
import { relativeTime } from "../../../../../packages/socle/domaine/data/campaign";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";

// « Brouillon enregistré à l’instant | il y a N min » (RG-11), the same on 01 (Cadrage) and on 01b
// (QualifiedNeed): every change of a draft is kept at once (local storage).

/** Last change of each draft seen in this session (the store keeps no time of its own). */
const changedAt = new Map<string, number>();

export function useSavedLabel(campaign: Campaign | undefined): string {
  const seen = useRef<Campaign>();
  const [, setTick] = useState(0);
  if (campaign && seen.current !== campaign) {
    if (seen.current?.id === campaign.id) changedAt.set(campaign.id, Date.now());
    seen.current = campaign;
  }
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!campaign) return "";
  const written = (campaign.need?.lines ?? []).reduce((at, l) => Math.max(at, l.freshAt ?? 0), campaign.createdAt);
  return `Brouillon enregistré ${relativeTime(Math.max(written, changedAt.get(campaign.id) ?? 0))}`;
}
