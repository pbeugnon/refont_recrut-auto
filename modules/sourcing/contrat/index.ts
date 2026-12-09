// The contrat of sourcing: what the other modules (and their api) may use of it — types and pure
// functions of its domaine. Anything not listed here is sourcing's own business and may change
// without warning. Adding a name is a change of contrat: the owner of sourcing reviews it.

export type { BaseCampaignRow, BaseClient, BaseConsultant, BaseSituation, CampaignsRequest, CampaignsResponse, CampaignsSort, CampaignsState, ConsultantsRequest, Stats, StatsPeriod } from "../domaine/base/types";
export { rememberLaunchPlan } from "../domaine/launch/plan";
