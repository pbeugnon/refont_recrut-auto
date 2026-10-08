import { useEffect, useRef } from "react";
import { fieldText } from "../data/campaign";
import { useStore } from "../data/store";
import { makeCandidate, type CandidateContext } from "./candidates";

function uniqueCandidate(seed: string, index: number, ctx: CandidateContext, taken: string[]) {
  for (let k = 0; k < 20; k++) {
    const x = makeCandidate(seed, index + k * 1000, ctx);
    if (!taken.includes(x.name)) return x;
  }
  return makeCandidate(seed, index, ctx);
}

// Simulates the sourcing + scoring of launched campaigns: profiles are read and A Players
// appear one by one (the most seen state of the product). Replaced by server events later.

const TICK_MS = 400;

export function SearchSimulator() {
  const { campaigns, dispatch } = useStore();
  const ref = useRef(campaigns);
  ref.current = campaigns;

  useEffect(() => {
    const timer = setInterval(() => {
      for (const c of ref.current) {
        if (c.status !== "searching" || !c.search) continue;
        const read = Math.min(c.search.total, c.search.read + 4 + Math.floor(Math.random() * 7));
        const found = Math.random() < 0.4;
        const ctx = {
          location: fieldText(c, "location"),
          skills: fieldText(c, "skills"),
          sectors: fieldText(c, "sectors"),
          seniority: fieldText(c, "seniority"),
        };
        dispatch({
          type: "searchProgress",
          campaignId: c.id,
          read,
          candidate: found ? uniqueCandidate(c.id, c.candidates.length, ctx, c.candidates.map((x) => x.name)) : undefined,
        });
        if (read >= c.search.total) dispatch({ type: "searchDone", campaignId: c.id });
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [dispatch]);

  return null;
}
