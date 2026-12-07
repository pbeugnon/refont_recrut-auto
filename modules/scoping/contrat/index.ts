// The contrat of scoping: what the other modules (and their api) may use of it — types and pure
// functions of its domaine. Anything not listed here is scoping's own business and may change
// without warning. Adding a name is a change of contrat: the owner of scoping reviews it.

export { agendaMeeting } from "../domaine/data/meeting";
export { checkedTargets, inBaseFor, matchingInBase, understoodCount } from "../domaine/data/need";
export type { Need, NeedOrigin, TargetProfile, TargetQuery } from "../domaine/data/need";
export { DEMO_DURATION } from "../domaine/reunion/script";
export { extractFields } from "../domaine/scoping/mockTransport";
