import { useEffect, useRef } from "react";
import { fieldText } from "../../../../packages/socle/domaine/data/campaign";
import { checkedTargets } from "../../../scoping/domaine/data/need";
import { useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { useBaseStatus } from "./base/client";
import { makeCandidate, type CandidateContext } from "../../../scoring/domaine/candidates";
import { harvestBase, linkedinCandidate, personKey } from "../../domaine/launch/baseSearch";
import { launchPlanOf } from "../../domaine/launch/plan";

function uniqueCandidate(seed: string, index: number, ctx: CandidateContext, taken: string[]) {
  for (let k = 0; k < 20; k++) {
    const x = makeCandidate(seed, index + k * 1000, ctx);
    if (!taken.includes(x.name)) return x;
  }
  return makeCandidate(seed, index, ctx);
}

// Simulates the sourcing + scoring of launched campaigns: profiles are read and A Players
// appear one by one (the most seen state of the product). Replaced by server events later.
//
// Speedway (01b « Lancer la recherche »): for a campaign launched from a need, when the Speedway
// base runs, « la base est analysée en premier : ces N profils sont classés dès le lancement ». Its
// A Players (≥ 95 %) are taken from the base (lib/launch/baseSearch.ts) and join the campaign one by
// one, best first, while the N profiles are read; then the profiles left on LinkedIn are read at
// the usual pace, with an A Player now and then. Without the base, or for a campaign without need
// (the seeded « Product Owner senior »), the original simulation runs.

const TICK_MS = 400;
/** Chance that a tick of the LinkedIn part brings an A Player. */
const LINKEDIN_FIND = 0.15;
/** The usual LinkedIn part (« environ 315 profils »): bigger ones are read faster, in about as many ticks. */
const LINKEDIN_PACE = 315;

type BaseRun =
  | { state: "loading"; controller: AbortController }
  /** The base could not be read, or this search did not start from 01b: the original simulation. */
  | { state: "off" }
  | {
      state: "ready";
      /** A Players of the base still to add, best first. */
      queue: Candidate[];
      /** Profiles of the base read first. */
      base: number;
      perTick: number;
      readStep: number;
    };

function fromNeed(c: Campaign): boolean {
  return !!c.need && checkedTargets(c.need).length > 0;
}

export function SearchSimulator() {
  const { campaigns, dispatch } = useStore();
  const { status } = useBaseStatus();
  const ref = useRef(campaigns);
  ref.current = campaigns;
  const baseRef = useRef(status);
  baseRef.current = status;
  const runsRef = useRef(new Map<string, BaseRun>());

  useEffect(() => {
    const runs = runsRef.current;

    // The original simulation: profiles read at a steady pace, an A Player now and then.
    const randomTick = (c: Campaign) => {
      const search = c.search!;
      const read = Math.min(search.total, search.read + 4 + Math.floor(Math.random() * 7));
      const found = Math.random() < 0.4;
      let candidate: Candidate | undefined;
      if (found && fromNeed(c)) {
        // Same pace; the profiles found answer the checked targets of the need.
        candidate = linkedinCandidate(c, c.candidates.length, new Set(c.candidates.map(personKey)));
      } else if (found) {
        const ctx = {
          location: fieldText(c, "location"),
          skills: fieldText(c, "skills"),
          sectors: fieldText(c, "sectors"),
          seniority: fieldText(c, "seniority"),
        };
        candidate = uniqueCandidate(c.id, c.candidates.length, ctx, c.candidates.map((x) => x.name));
      }
      dispatch({ type: "searchProgress", campaignId: c.id, read, candidate });
      if (read >= search.total) dispatch({ type: "searchDone", campaignId: c.id });
    };

    // The base first, then LinkedIn. False when the base could not be read: the caller falls back.
    const baseTick = (c: Campaign): boolean => {
      const search = c.search!;
      const run = runs.get(c.id);
      if (!run) {
        const plan = launchPlanOf(c.id);
        // Launched from 01b (its plan is kept), or a search that has not started yet. A campaign of
        // the team opened while searching (00b) already holds its A Players from the base.
        if (!plan && (search.read > 0 || c.candidates.length > 0)) {
          runs.set(c.id, { state: "off" });
          return false;
        }
        const loading: BaseRun = { state: "loading", controller: new AbortController() };
        runs.set(c.id, loading);
        harvestBase(c, plan?.base, loading.controller.signal)
          .then(({ aPlayers, matching }) => {
            if (runs.get(c.id) !== loading) return;
            const base = Math.min(search.total, plan?.base ?? matching);
            const perTick = aPlayers.length > 16 ? 2 : 1;
            const ticks = Math.max(3, Math.ceil(aPlayers.length / perTick));
            runs.set(c.id, { state: "ready", queue: aPlayers, base, perTick, readStep: Math.max(1, Math.ceil(base / ticks)) });
          })
          .catch(() => {
            if (runs.get(c.id) === loading) runs.set(c.id, { state: "off" });
          });
        return true;
      }
      if (run.state === "loading") return true;
      if (run.state === "off") return false;

      const people = new Set(c.candidates.map(personKey));
      // 1 · The base: its A Players join one by one, best first, while its profiles are read.
      if (run.queue.length || search.read < run.base) {
        const ids = new Set(c.candidates.map((x) => x.id));
        let added = 0;
        while (run.queue.length && added < run.perTick) {
          const x = run.queue.shift()!;
          // Never twice the same person (a reload during the search finds the ones already added).
          if (ids.has(x.id) || people.has(personKey(x))) continue;
          dispatch({ type: "addCandidate", campaignId: c.id, candidate: x });
          added++;
        }
        const read = search.read < run.base ? Math.min(run.base, search.read + run.readStep) : search.read;
        if (read !== search.read) dispatch({ type: "searchProgress", campaignId: c.id, read });
        if (!run.queue.length && read >= search.total) dispatch({ type: "searchDone", campaignId: c.id });
        return true;
      }

      // 2 · LinkedIn: the profiles left, at the usual pace; an A Player now and then.
      const scale = Math.max(1, (search.total - run.base) / LINKEDIN_PACE);
      const read = Math.min(search.total, search.read + Math.round((4 + Math.floor(Math.random() * 7)) * scale));
      const candidate = Math.random() < LINKEDIN_FIND ? linkedinCandidate(c, c.candidates.length, people) : undefined;
      dispatch({ type: "searchProgress", campaignId: c.id, read, candidate });
      if (read >= search.total) dispatch({ type: "searchDone", campaignId: c.id });
      return true;
    };

    const timer = setInterval(() => {
      const searching = new Set<string>();
      for (const c of ref.current) {
        if (c.status !== "searching" || !c.search) continue;
        searching.add(c.id);
        if (fromNeed(c)) {
          const base = baseRef.current;
          // Whether the base runs is known within a moment: wait for it.
          if (base === undefined) continue;
          if (base && baseTick(c)) continue;
        }
        randomTick(c);
      }
      // A search that ended (or a reset of the demo) forgets its run.
      for (const [id, run] of runs) {
        if (searching.has(id)) continue;
        if (run.state === "loading") run.controller.abort();
        runs.delete(id);
      }
    }, TICK_MS);
    return () => {
      clearInterval(timer);
      for (const run of runs.values()) if (run.state === "loading") run.controller.abort();
      runs.clear();
    };
  }, [dispatch]);

  return null;
}
