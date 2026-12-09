import { checkedTargets, type Need } from "../../../domaine/data/need";

// « Valider les N profils cibles »: the same wording and the same rule in the sheet's footer
// (NeedSheet) and under the composer of small screens (Cadrage), which both open 01b.

export interface NeedValidation {
  /** Checked targets. */
  checked: number;
  /** « Valider les 3 profils cibles », « Valider le profil cible ». */
  label: string;
  /** Why the button does nothing yet (it stays focusable, aria-disabled); undefined once it can validate. */
  blocked?: string;
}

export function needValidation(need: Need): NeedValidation {
  const checked = checkedTargets(need).length;
  const blocked =
    need.targets.length === 0
      ? "Les profils cibles s’affichent ici quand la mission est comprise."
      : checked === 0
        ? "Cochez au moins un profil cible pour valider."
        : undefined;
  const label = checked === 0 ? "Valider les profils cibles" : checked === 1 ? "Valider le profil cible" : `Valider les ${checked} profils cibles`;
  return { checked, label, blocked };
}
