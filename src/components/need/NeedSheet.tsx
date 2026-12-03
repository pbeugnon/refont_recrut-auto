import type { Campaign } from "../../data/types";

// Speedway 01 · « Le besoin, tel que je le comprends »: the right-hand sheet of the scoping, the same
// in the written conversation (02-01…) and in the voice one (08-01… « même fiche »). Headline, « La
// mission » with provenance pills, « Expérience attendue » (two handles), the ranked target
// profiles with their counts in the base, then « Valider les N profils cibles ».

export interface NeedSheetProps {
  campaign: Campaign;
  /** « Valider les N profils cibles »: opens 01b by default (/campagnes/:id/lancement). */
  onValidate?: () => void;
  /** "voice": inside the voice conversation (08), same content. */
  variant?: "page" | "voice";
}

export function NeedSheet({ campaign }: NeedSheetProps) {
  return (
    <section aria-label="Le besoin tel que je le comprends" className="nd-sheet">
      <span className="kicker">Le besoin, tel que je le comprends</span>
      <h1 className="h-sub">{campaign.need?.headline ?? campaign.title ?? "Mission à décrire"}</h1>
    </section>
  );
}
