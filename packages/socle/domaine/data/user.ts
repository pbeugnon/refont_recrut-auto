import { getSettings } from "../../web/data/settings";

// The signed-in recruiter, read from Mon compte (16) and Profil entreprise (20) at each use, so
// that a change there shows everywhere: greeting, drafts, sidebar.
export const CURRENT_USER = {
  // REC-213: greeting uses the first name; without it, "Bonjour." alone.
  get firstName(): string {
    return getSettings().account.firstName.trim();
  },
  get lastName(): string {
    return getSettings().account.lastName.trim();
  },
  get role(): string {
    return getSettings().company.members.find((m) => m.id === "pierre")?.admin ? "Administrateur" : "Recruteur";
  },
  get organization(): string {
    return getSettings().company.displayName.trim() || "Diametral";
  },
};
