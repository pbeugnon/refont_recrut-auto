import { useMemo } from "react";
import { inBaseFor, matchingInBase, type Need } from "../../data/need";
import { useBaseCount, useBaseStatus } from "./client";
import type { CountRequest } from "./types";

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
  /** Where the numbers come from: the base, or the estimate of the need (no base, or no query). */
  source: "base" | "estimate";
  /** A new count is on its way (the previous numbers stay shown). */
  loading: boolean;
}

function estimate(need: Need): Omit<NeedCounts, "loading"> {
  const perTarget = Object.fromEntries(need.targets.map((t) => [t.id, inBaseFor(t, need)]));
  return { perTarget, total: matchingInBase(need), inContact: need.inContact, toResume: need.toResume, linkedin: need.linkedin, source: "estimate" };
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
    if (!need) return { perTarget: {}, total: 0, source: "estimate", loading: status === undefined };
    if (request && remote.data) {
      const d = remote.data;
      return { perTarget: d.perTarget, total: d.total, inContact: d.inContact, toResume: d.toResume, linkedin: d.linkedin, source: "base", loading: remote.loading };
    }
    // Waiting for the first answer of the base, or no base: the estimate of the need.
    return { ...estimate(need), loading: status === undefined || (!!request && remote.loading) };
  }, [need, request, remote.data, remote.loading, status]);
}
