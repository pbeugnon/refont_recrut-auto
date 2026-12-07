// People of the organisation who appear in the product (Beta, Omega).
// Pierre is the recruiter; Business Managers interview and validate offers.

export type TeamRole = "recruteur" | "business_manager";

export interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  title: string;
  role: TeamRole;
}

export const TEAM: TeamMember[] = [
  { id: "pierre", firstName: "Pierre", lastName: "Beugnon", title: "Recruteur", role: "recruteur" },
  { id: "marc", firstName: "Marc", lastName: "Dupuis", title: "Business Manager", role: "business_manager" },
  { id: "claire", firstName: "Claire", lastName: "Lenoir", title: "Business Manager", role: "business_manager" },
  { id: "julie", firstName: "Julie", lastName: "Roche", title: "Business Manager", role: "business_manager" },
  // Speedway 00b « Toute l’équipe »: the other recruiter of the agency (owner of Product Owner senior).
  { id: "nadia", firstName: "Nadia", lastName: "Benoît", title: "Chargé·e de recrutement", role: "recruteur" },
];

// The rest of the agency, as in the Speedway base (data/speedway.db, table team): they lead or
// interview on campaigns of the base (00b « Toute l’équipe », campaigns opened from the base).
// Kept apart from TEAM so the pickers of the demo story (créneaux, signature) do not change.
const OTHER_MEMBERS: TeamMember[] = [
  { id: "mina-con", firstName: "Mina", lastName: "Conti", title: "Chargé·e de recrutement", role: "recruteur" },
  { id: "gwenaelle-pey", firstName: "Gwenaëlle", lastName: "Peyrot", title: "Chargé·e de recrutement", role: "recruteur" },
  { id: "ludovic-pet", firstName: "Ludovic", lastName: "Petrov", title: "Business Manager", role: "business_manager" },
  { id: "thibault-had", firstName: "Thibault", lastName: "Haddad", title: "Business Manager", role: "business_manager" },
  { id: "axel-cam", firstName: "Axel", lastName: "Camara", title: "Business Manager", role: "business_manager" },
  { id: "guillaume-tei", firstName: "Guillaume", lastName: "Teixeira", title: "Business Manager", role: "business_manager" },
  { id: "florian-lam", firstName: "Florian", lastName: "Lamy", title: "Business Manager", role: "business_manager" },
];

export function member(id: string): TeamMember {
  return TEAM.find((m) => m.id === id) ?? OTHER_MEMBERS.find((m) => m.id === id) ?? TEAM[0];
}

export function fullName(m: TeamMember): string {
  return `${m.firstName} ${m.lastName}`;
}

export function memberInitials(m: TeamMember): string {
  return `${m.firstName[0]}${m.lastName[0]}`;
}
