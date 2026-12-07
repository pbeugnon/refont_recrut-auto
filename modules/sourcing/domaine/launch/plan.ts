// What 01b showed when the recruiter launched a need-based campaign: « N profils correspondent déjà »
// (read first, « classés dès le lancement ») then « environ L profils à analyser sur LinkedIn ».
// The search simulator (lib/SearchSimulator.tsx) reads the base first for N profiles, then
// LinkedIn. Kept in localStorage next to the campaigns, so that a reload mid-search goes on.

export interface LaunchPlan {
  /** Profiles of the base read first (the big number of 01b). */
  base: number;
  /** Profiles left to analyse on LinkedIn. */
  linkedin: number;
  /** Where the numbers came from (useNeedCounts). */
  source: "base" | "estimate";
  at: number;
}

const KEY = "speedway-poc:launch-plans:v1";

function readAll(): Record<string, LaunchPlan> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, LaunchPlan>) : {};
  } catch {
    return {};
  }
}

let plans: Record<string, LaunchPlan> | undefined;

export function rememberLaunchPlan(campaignId: string, plan: LaunchPlan): void {
  plans = { ...(plans ?? readAll()), [campaignId]: plan };
  try {
    localStorage.setItem(KEY, JSON.stringify(plans));
  } catch {
    // Storage unavailable: the plan lives in memory for this page load.
  }
}

export function launchPlanOf(campaignId: string): LaunchPlan | undefined {
  plans ??= readAll();
  return plans[campaignId];
}
