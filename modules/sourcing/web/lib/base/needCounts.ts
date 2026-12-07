import { useMemo } from "react";
import { inBaseFor, matchingInBase, type Need, type TargetProfile } from "../../../../scoping/domaine/data/need";
import { useBaseCount, useBaseStatus } from "./client";
import type { CountRequest } from "../../../domaine/base/types";

// « N profils de votre base correspondent » (01·0, 01, 01b, 01e): counted in the Speedway base when
// it runs (POST /api/base/compter), estimated from the need otherwise (data/need.ts). Every screen
// that shows a count reads it here, so they all agree.

export interface NeedCounts {
  /** Profiles of the base per target id (every target, checked or not). */
  perTarget: Record<string, number>;
  /** Distinct profiles matching the checked targets. */
  total: number;
  /** Among `total`: already in contact with Diametral. */
  inContact?: number;
  /** Among `total`: in « À reprendre ». */
  toResume?: number;
  /** Profiles left to analyse outside the base (LinkedIn). */
  linkedin?: number;
  /**
   * « ~180 au total » per target id: the market estimate of the need, kept in the same proportion
   * to the base count as in the need (the Speedway base is ten times the base of the mockups),
   * rounded, and never below the base count.
   */
  totals: Record<string, number>;
  /** Where the numbers come from: the base, or the estimate of the need (no base, or no query). */
  source: "base" | "estimate";
  /** A new count is on its way (the previous numbers stay shown). */
  loading: boolean;
}

/** « ~2 400 » rather than « ~2 364 »: an estimate is shown round. */
function roundEstimate(n: number): number {
  const step = n < 100 ? 5 : n < 1000 ? 10 : 100;
  return Math.round(n / step) * step;
}

/** Market estimate of a target for a count in the base (see NeedCounts.totals). */
export function marketTotal(target: TargetProfile, countInBase: number): number {
  const ratio = target.inBase > 0 && target.total > 0 ? target.total / target.inBase : 0;
  // Nobody in the base: the market estimate of the need still says what LinkedIn holds.
  const total = ratio && countInBase > 0 ? roundEstimate(countInBase * ratio) : target.total;
  return Math.max(total, countInBase);
}

function totalsOf(need: Need, perTarget: Record<string, number>): Record<string, number> {
  return Object.fromEntries(need.targets.map((t) => [t.id, marketTotal(t, perTarget[t.id] ?? inBaseFor(t, need))]));
}

function estimate(need: Need): Omit<NeedCounts, "loading"> {
  const perTarget = Object.fromEntries(need.targets.map((t) => [t.id, inBaseFor(t, need)]));
  return {
    perTarget,
    total: matchingInBase(need),
    inContact: need.inContact,
    toResume: need.toResume,
    linkedin: need.linkedin,
    totals: totalsOf(need, perTarget),
    source: "estimate",
  };
}

export function useNeedCounts(need: Need | undefined): NeedCounts {
  const { status } = useBaseStatus();
  const request = useMemo<CountRequest | null>(() => {
    if (!status || !need || need.targets.length === 0 || need.targets.some((t) => !t.query)) return null;
    return {
      targets: need.targets.map((t) => ({ id: t.id, query: t.query!, checked: t.checked })),
      ...(need.experience ? { experience: { min: need.experience.min, max: need.experience.max } } : {}),
    };
  }, [status, need]);
  const remote = useBaseCount(request);

  return useMemo(() => {
    if (!need) return { perTarget: {}, total: 0, totals: {}, source: "estimate", loading: status === undefined };
    if (request && remote.data) {
      const d = remote.data;
      return {
        perTarget: d.perTarget,
        total: d.total,
        inContact: d.inContact,
        toResume: d.toResume,
        linkedin: d.linkedin,
        totals: totalsOf(need, d.perTarget),
        source: "base",
        loading: remote.loading,
      };
    }
    // Waiting for the first answer of the base, or no base: the estimate of the need.
    return { ...estimate(need), loading: status === undefined || (!!request && remote.loading) };
  }, [need, request, remote.data, remote.loading, status]);
}
