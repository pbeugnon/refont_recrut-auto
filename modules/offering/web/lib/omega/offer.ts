import type { Step } from "../../../../../packages/socle/web/composants/pipeline/Stepper";
import { firstName } from "../../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../../packages/socle/web/data/pipeline";
import type { Interview, Offer, Signer } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { useStore } from "../../../../../packages/socle/web/data/store";
import { fullName, member, type TeamMember } from "../../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../../packages/socle/domaine/data/types";
import { earliestStart, numberWord, shortDay } from "../../../domaine/omega/format";
import { composeLetter, type LetterParagraph } from "../../../domaine/omega/letter";

// Everything the offer screens (11 → 14) read about one offer, plus the shared derivations
// (journey bar, notice period, signatures).

/** The recruiter: the one who writes and sends offers. */
export const RECRUITER: TeamMember = member("pierre");

export interface OfferData {
  offer: Offer;
  campaign?: Campaign;
  candidate?: Candidate;
  /** Candidate's full name. */
  name: string;
  first: string;
  campaignTitle: string;
  interviews: Interview[];
  validator: TeamMember;
}

export function useOfferData(offerId: string | undefined): OfferData | undefined {
  const { pipeline } = usePipeline();
  const { campaigns } = useStore();
  const offer = pipeline.offers.find((o) => o.id === offerId);
  if (!offer) return undefined;
  return offerData(offer, campaigns, pipeline.interviews);
}

export function offerData(offer: Offer, campaigns: Campaign[], allInterviews: Interview[]): OfferData {
  const campaign = campaigns.find((c) => c.id === offer.campaignId);
  const candidate = campaign?.candidates.find((x) => x.id === offer.candidateId);
  const name = candidate?.name ?? "Candidat·e";
  return {
    offer,
    campaign,
    candidate,
    name,
    first: firstName(name),
    campaignTitle: campaign?.title ?? offer.conditions.poste,
    interviews: allInterviews.filter((i) => i.candidateId === offer.candidateId && i.status === "done").sort((a, b) => a.n - b.n),
    validator: member(offer.validatorId),
  };
}

/** The letter of an offer, with the recruiter's edits. */
export function letterOf(d: OfferData, date = d.offer.sentAt ?? Date.now()): LetterParagraph[] {
  return composeLetter({
    firstName: d.first,
    conditions: d.offer.conditions,
    interviewCount: d.interviews.length,
    date,
    signature: fullName(RECRUITER),
    edits: d.offer.letterEdits,
  });
}

/** « trois entretiens, décision de Marc Dupuis le 22 octobre ». */
export function journeyLine(d: OfferData): string | undefined {
  const n = d.interviews.length;
  if (!n) return undefined;
  const last = d.interviews[n - 1];
  const count = n === 1 ? "un entretien" : `${numberWord(n)} entretiens`;
  if (!last.decision) return count;
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(last.decision.at).replace(/^1 /, "1er ");
  return `${count}, décision de ${fullName(member(last.decision.by))} le ${day}`;
}

// ---------- Notice period ----------

const MONTH_WORDS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 };

/** Notice period found in the interviews (report, transcript, notes), else the one the offer keeps. */
export function noticeOf(d: OfferData): { months: number; source: string } | undefined {
  for (const i of d.interviews) {
    const texts = [i.report?.summary, ...(i.report?.items.map((x) => x.text) ?? []), ...i.transcript.map((x) => x.text), i.notes];
    for (const text of texts) {
      const m = text?.match(/préavis (?:de )?(\d+|un|une|deux|trois|quatre|cinq|six) mois/i);
      if (m) {
        const months = /^\d+$/.test(m[1]) ? Number(m[1]) : MONTH_WORDS[m[1].toLowerCase()];
        if (months) return { months, source: `entretien ${i.n}` };
      }
    }
  }
  return d.offer.notice;
}

/** « Préavis de trois mois (entretien 1) : au plus tôt fin janvier. » */
export function noticeNote(d: OfferData): string | undefined {
  const notice = noticeOf(d);
  if (!notice) return undefined;
  return `Préavis de ${numberWord(notice.months)} mois (${notice.source}) : au plus tôt ${earliestStart(notice.months)}.`;
}

// ---------- Journey bar ----------

export function createdAt(o: Offer): number {
  return o.history.length ? Math.min(...o.history.map((h) => h.at)) : Date.now();
}

export function signedCount(o: Offer): number {
  return o.signature?.signers.filter((s) => s.status === "signed").length ?? 0;
}

const AFTER_VALIDATION: Offer["status"][] = ["validated", "sent", "accepted", "refused", "signing", "hired"];
const AFTER_SENDING: Offer["status"][] = ["sent", "accepted", "refused", "signing", "hired"];
const ANSWERED: Offer["status"][] = ["accepted", "refused", "signing", "hired"];

/** Rédaction · Validation · Envoi · Décision · Signature (· Embauche). */
export function offerSteps(d: OfferData, opts: { hire?: boolean; sendLabel?: string } = {}): Step[] {
  const o = d.offer;
  const s = o.status;
  const v = d.validator;
  const steps: Step[] = [];

  steps.push(s === "draft" || s === "changes_requested" ? { label: "Rédaction", sub: s === "draft" ? "En cours" : "À reprendre", state: "current" } : { label: "Rédaction", sub: shortDay(createdAt(o)), state: "done" });

  if (s === "validation") steps.push({ label: "Validation", sub: `${v.firstName} · en attente`, state: "current" });
  else if (AFTER_VALIDATION.includes(s)) steps.push({ label: "Validation", sub: o.validation ? `${v.firstName} · ${shortDay(o.validation.at)}` : v.firstName, state: "done" });
  else steps.push({ label: "Validation", sub: s === "changes_requested" ? "Modification demandée" : fullName(v), state: "todo" });

  const sendLabel = opts.sendLabel ?? "Envoi";
  if (s === "validated") steps.push({ label: sendLabel, sub: "À envoyer", state: "current" });
  else if (AFTER_SENDING.includes(s)) steps.push({ label: sendLabel, sub: o.sentAt ? shortDay(o.sentAt) : undefined, state: "done" });
  else steps.push({ label: sendLabel, state: "todo" });

  if (s === "sent") steps.push({ label: "Décision", sub: "En attente", state: "current" });
  else if (ANSWERED.includes(s)) {
    const word = s === "refused" ? "Refusée" : "Acceptée";
    steps.push({ label: "Décision", sub: o.reply ? `${word} · ${shortDay(o.reply.at)}` : word, state: "done" });
  } else steps.push({ label: "Décision", state: "todo" });

  const total = o.signature?.signers.length ?? 2;
  if (s === "signing") steps.push({ label: "Signature", sub: `${signedCount(o)} sur ${total}`, state: "current" });
  else if (s === "accepted") steps.push({ label: "Signature", sub: o.signature?.cancelled ? "Enveloppe annulée" : "À envoyer", state: "current" });
  else if (s === "hired") steps.push({ label: "Signature", sub: `${total} sur ${total}`, state: "done" });
  else steps.push({ label: "Signature", state: "todo" });

  if (opts.hire) steps.push(s === "hired" && o.hiredAt ? { label: "Embauche", sub: shortDay(o.hiredAt), state: "done" } : { label: "Embauche", state: "todo" });
  return steps;
}

// ---------- Signature ----------

export const DIAMETRAL_PLACEHOLDER = "[Signataire Diametral]";

/** A new DocuSign envelope: the candidate first, then the Diametral signer (Q19: still to name). */
export function newEnvelope(candidateName: string, diametralName = DIAMETRAL_PLACEHOLDER): NonNullable<Offer["signature"]> {
  const now = Date.now();
  return {
    sentAt: now,
    signers: [
      { name: candidateName, role: "Candidat·e", status: "received", receivedAt: now },
      { name: diametralName, role: "Signataire Diametral", status: "waiting" },
    ],
  };
}

/** The signer whose turn it is (received or opened, not signed). */
export function currentSignerIndex(o: Offer): number {
  return o.signature?.signers.findIndex((x) => x.status === "received" || x.status === "opened") ?? -1;
}

export function signerInitials(s: Signer): string {
  if (s.name.startsWith("[")) return "[ ]";
  return s.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// ---------- Candidate's answer (porte 3) ----------

/** Demo answers; the assistant reads them like the first replies (porte 1). */
export function demoAnswer(kind: "accepted" | "refused", recruiterFirst: string): string {
  return kind === "accepted"
    ? `Bonjour ${recruiterFirst}, c’est avec grand plaisir que j’accepte. Je préviens mon employeur dès demain.`
    : `Bonjour ${recruiterFirst}, merci pour votre proposition. Mon employeur m’a fait une contre-proposition, je préfère rester pour le moment.`;
}

/** The answer leaves the door open (« pour le moment »): the assistant suggests setting aside. */
export function suggestsAside(text: string): string | undefined {
  return text.match(/pour le moment|pour l’instant|pas maintenant|plus tard|dans quelques mois/i)?.[0];
}
