import { firstName } from "../../../../../packages/socle/domaine/data/campaign";
import type { Interview } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { fullName, member } from "../../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../../packages/socle/domaine/data/types";
import { displayTitle } from "../../../../../packages/socle/web/composants/portrait/Portrait";
import { getSettings } from "../../../../../packages/socle/web/data/settings";
import { CURRENT_USER } from "../../../../../packages/socle/web/data/user";
import { candidateLink, type SalleInfo } from "../../../domaine/visio/salle";

// What the candidate's waiting room shows (maquette 48), from the interview, its project and the
// Profil entreprise. Placeholders of the profile (« [Présentation…] ») are left out.

const filled = (t?: string) => (t && !t.trim().startsWith("[") ? t.trim() : undefined);

export function salleInfo(i: Interview, c: Campaign, x: Candidate): SalleInfo {
  const company = getSettings().company;
  const recruiter = { nom: `${CURRENT_USER.firstName} ${CURRENT_USER.lastName}`.trim(), titre: "Recruteur" };
  const interviewer = member(i.interviewerId);
  const equipe = [recruiter];
  if (i.interviewerId !== "pierre") equipe.push({ nom: fullName(interviewer), titre: interviewer.title });
  return {
    prenom: firstName(x.name),
    poste: displayTitle(c.title) ?? "le poste",
    entreprise: CURRENT_USER.organization,
    debut: i.start,
    minutes: i.minutes,
    n: i.n,
    equipe,
    ...(filled(company.pitch) ? { presentation: filled(company.pitch) } : {}),
    ...(filled(c.fields.location) ? { lieu: filled(c.fields.location) } : {}),
    ...(filled(c.fields.contract) ? { contrat: filled(c.fields.contract) } : {}),
    ...(filled(company.sector) ? { secteur: filled(company.sector) } : {}),
  };
}

/** The candidate's link, with their waiting room (the room must be set). */
export function salleLink(origin: string, i: Interview, c: Campaign, x: Candidate): string {
  return i.salle ? candidateLink(origin, i.salle, salleInfo(i, c, x)) : "";
}
