// The front contrat of sourcing: the components and hooks that the other fronts may mount. Reserved
// to the fronts (an api never imports it). Adding a name is a change of contrat: the owner of
// sourcing reviews it.

export { BaseCount, CountFigure, targetCount } from "../web/composants/lancement/BaseCount";
export { loadBaseCampaign, useBaseCampaigns, useBaseClient, useBaseConsultants, useBaseStatus } from "../web/lib/base/client";
export { useNeedCounts } from "../web/lib/base/needCounts";
export type { NeedCounts } from "../web/lib/base/needCounts";
export { pendingRefine, useRefine } from "../web/lib/useRefine";
