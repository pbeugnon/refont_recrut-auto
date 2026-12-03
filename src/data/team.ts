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

export function member(id: string): TeamMember {
  return TEAM.find((m) => m.id === id) ?? TEAM[0];
}

export function fullName(m: TeamMember): string {
  return `${m.firstName} ${m.lastName}`;
}

export function memberInitials(m: TeamMember): string {
  return `${m.firstName[0]}${m.lastName[0]}`;
}
