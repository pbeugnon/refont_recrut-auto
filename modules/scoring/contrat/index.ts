// The contrat of scoring: what the other modules (and their api) may use of it — types and pure
// functions of its domaine. Anything not listed here is scoring's own business and may change
// without warning. Adding a name is a change of contrat: the owner of scoring reviews it.

export { initials, makeCandidate, makeCandidates, seeded } from "../domaine/candidates";
export type { CandidateContext } from "../domaine/candidates";
