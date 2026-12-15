// The front contrat of processing: the components and hooks that the other fronts may mount. Reserved
// to the fronts (an api never imports it). Adding a name is a change of contrat: the owner of
// processing reviews it.

export { interviewFromProposal, nextInterviewNumber } from "../web/lib/beta/interviews";
export { candidateLink } from "../domaine/visio/salle";
export { salleLink } from "../web/lib/visio/info";
