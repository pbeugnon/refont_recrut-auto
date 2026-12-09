import { DAY, HOUR, dayAt } from "../../../../../packages/socle/domaine/data/seed";
import type { Offer, OfferConditions } from "../../../../../packages/socle/domaine/data/pipeline/types";

// Slice: offers (11 → 14). The offer goes to the validator before any sending; it is sent
// by e-mail; signature via DocuSign.

export type OffersAction =
  | { type: "offerCreate"; offer: Offer }
  | { type: "offerUpdate"; id: string; patch: Partial<Offer> }
  | { type: "offerLog"; id: string; label: string; note?: string }
  /** A change of state and its history entries (chronological order), in one step. */
  | { type: "offerTransition"; id: string; patch: Partial<Offer>; log?: { label: string; note?: string; at?: number }[] };

export function offersReducer(state: Offer[], action: OffersAction): Offer[] {
  switch (action.type) {
    case "offerCreate":
      return [...state.filter((o) => o.candidateId !== action.offer.candidateId), action.offer];
    case "offerUpdate":
      return state.map((o) => (o.id === action.id ? { ...o, ...action.patch } : o));
    case "offerLog":
      return state.map((o) => (o.id === action.id ? { ...o, history: [{ at: Date.now(), label: action.label, note: action.note }, ...o.history] } : o));
    case "offerTransition": {
      const now = Date.now();
      const entries = (action.log ?? []).map((e) => ({ at: e.at ?? now, label: e.label, note: e.note })).reverse();
      return state.map((o) => (o.id === action.id ? { ...o, ...action.patch, history: [...entries, ...o.history] } : o));
    }
  }
}

// ---------- Helpers ----------

/** Conditions the recruiter must fill before sending the offer to the validator. */
export const REQUIRED_CONDITIONS = ["fixe", "debut", "essai", "teletravail"] as const satisfies readonly (keyof OfferConditions)[];

export function missingConditions(c: OfferConditions): (typeof REQUIRED_CONDITIONS)[number][] {
  return REQUIRED_CONDITIONS.filter((k) => !c[k]?.trim());
}

/** Offers waiting for this person's validation (12). */
export function offersToValidate(pipeline: { offers: Offer[] }, userId: string): Offer[] {
  return pipeline.offers
    .filter((o) => o.status === "validation" && o.validatorId === userId)
    .sort((a, b) => (a.submittedAt ?? 0) - (b.submittedAt ?? 0));
}

/** For the sidebar badge « Offres à valider ». */
export function offersToValidateCount(pipeline: { offers: Offer[] }, userId: string): number {
  return offersToValidate(pipeline, userId).length;
}

/** ISO date (yyyy-mm-dd, local) in a number of days. */
export function isoIn(days: number, from = Date.now()): string {
  const d = new Date(from + days * DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local timestamp (midnight) of an ISO date. */
export function isoToTs(iso: string): number | undefined {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

// ---------- Seed ----------

export function seedOffers(): Offer[] {
  const eliseSent = dayAt(-7, 10, 3);
  return [
    // 11 · being written, 4 conditions to complete. The letter is written at the first opening.
    {
      id: "off-agathe",
      campaignId: "controleur-gestion",
      candidateId: "cg-agathe",
      status: "draft",
      conditions: { poste: "Contrôleur·se de gestion", contrat: "CDI", lieu: "Lyon", variable: "", deadline: isoIn(7) },
      sources: { poste: "du portrait", contrat: "entretien 1", lieu: "du portrait" },
      notice: { months: 3, source: "entretien 1" },
      validatorId: "marc",
      history: [{ at: dayAt(0, 8, 40), label: "Offre en rédaction" }],
    },
    // 12 · waiting for Marc's validation.
    {
      id: "off-bastien",
      campaignId: "controleur-gestion",
      candidateId: "cg-bastien",
      status: "validation",
      conditions: {
        poste: "Contrôleur·se de gestion",
        contrat: "CDI",
        lieu: "Lyon",
        fixe: "58 000 €",
        variable: "Aucune",
        debut: "4 janvier 2027",
        essai: "4 mois",
        teletravail: "2 jours",
        deadline: isoIn(9),
      },
      sources: { poste: "du portrait", contrat: "entretien 1", lieu: "du portrait" },
      validatorId: "marc",
      letterAt: dayAt(-1, 16, 2),
      submittedAt: dayAt(0, 9, 5),
      history: [
        { at: dayAt(0, 9, 5), label: "Envoyée en validation à Marc Dupuis" },
        { at: dayAt(-1, 16), label: "Offre en rédaction" },
      ],
    },
    // 13 / 14 · accepted, signature 1 of 2.
    {
      id: "off-elise",
      campaignId: "directeur-financier",
      candidateId: "df-elise",
      status: "signing",
      conditions: {
        poste: "Directeur·rice financier",
        contrat: "CDI",
        lieu: "Paris",
        fixe: "135 000 €",
        variable: "15 % sur objectifs",
        debut: "1er février 2027",
        essai: "4 mois",
        teletravail: "1 jour",
        deadline: isoIn(-1),
      },
      validatorId: "claire",
      letterAt: dayAt(-9, 11, 2),
      submittedAt: dayAt(-9, 15),
      validation: { at: dayAt(-8, 16, 20), decision: "ok", comment: "Parfait, go." },
      sentAt: eliseSent,
      openedAt: eliseSent + HOUR + 12 * 60_000,
      reply: { at: dayAt(-5, 18, 40), text: "Bonjour Pierre, c’est avec grand plaisir que j’accepte. Je préviens mon employeur dès demain.", reading: "accepted" },
      signature: {
        sentAt: dayAt(-5, 18, 45),
        signers: [
          { name: "Élise Moreau", role: "Candidate", status: "signed", receivedAt: dayAt(-5, 18, 45), openedAt: dayAt(-4, 8, 51), signedAt: dayAt(-4, 9, 2) },
          { name: "[Signataire Diametral]", role: "Signataire Diametral", status: "received", receivedAt: dayAt(-4, 9, 2) },
        ],
      },
      history: [
        { at: dayAt(-4, 9, 2), label: "Signature d’Élise" },
        { at: dayAt(-5, 18, 45), label: "Contrat envoyé en signature", note: "DocuSign" },
        { at: dayAt(-5, 18, 40), label: "Offre acceptée", note: "lecture appliquée seule" },
        { at: eliseSent + HOUR + 12 * 60_000, label: "Offre ouverte par Élise" },
        { at: eliseSent, label: "Offre envoyée par e-mail" },
        { at: dayAt(-8, 16, 20), label: "Validée par Claire Lenoir", note: "« Parfait, go. »" },
        { at: dayAt(-9, 15), label: "Envoyée en validation à Claire Lenoir" },
        { at: dayAt(-9, 11), label: "Offre en rédaction" },
      ],
    },
  ];
}
