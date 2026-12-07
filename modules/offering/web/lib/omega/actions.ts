import { useToast } from "../../../../../packages/socle/web/composants/Toast";
import { usePipeline } from "../../../../../packages/socle/web/data/pipeline";
import { isoIn, isoToTs } from "../../../domaine/data/pipeline/offers";
import { defaultSteps } from "../../../../farming/contrat";
import type { Offer, OfferConditions, Signer } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { newId, useStore } from "../../../../../packages/socle/web/data/store";
import { fullName, member } from "../../../../../packages/socle/domaine/data/team";
import { addMonths, dayMonth, deName, isoLong } from "../../../domaine/omega/format";
import { DIAMETRAL_PLACEHOLDER, RECRUITER, currentSignerIndex, newEnvelope, type OfferData } from "./offer";

// Every change of an offer (11 → 14), with its history entry and its feedback.
// Simulations (opening, answers, signatures) are local and deterministic.

export function useOfferActions(d: OfferData) {
  const { dispatchPipeline } = usePipeline();
  const { dispatch } = useStore();
  const toast = useToast();
  const o = d.offer;
  const id = o.id;
  const validatorName = fullName(d.validator);

  const transition = (patch: Partial<Offer>, log?: { label: string; note?: string; at?: number }[]) =>
    dispatchPipeline({ type: "offerTransition", id, patch, log });

  const setSigners = (signers: Signer[], extra: Partial<NonNullable<Offer["signature"]>> = {}) => ({
    signature: { ...o.signature!, ...extra, signers },
  });

  return {
    // ---------- 11 · Rédaction ----------
    setCondition(key: keyof OfferConditions, value: string) {
      dispatchPipeline({ type: "offerUpdate", id, patch: { conditions: { ...o.conditions, [key]: value } } });
    },
    editParagraph(paragraphId: number, text: string) {
      dispatchPipeline({ type: "offerUpdate", id, patch: { letterEdits: { ...(o.letterEdits ?? {}), [paragraphId]: text } } });
    },
    letterWritten() {
      dispatchPipeline({ type: "offerUpdate", id, patch: { letterAt: Date.now() } });
    },
    sendToValidation() {
      transition({ status: "validation", submittedAt: Date.now() }, [{ label: `Envoyée en validation à ${validatorName}` }]);
      toast({ text: `Offre envoyée en validation à ${validatorName}.` });
    },
    resume() {
      transition({ status: "draft" }, [{ label: "Offre reprise en rédaction" }]);
    },

    // ---------- 12 · Validation ----------
    validate(comment: string) {
      const c = comment.trim();
      transition({ status: "validated", validation: { at: Date.now(), decision: "ok", comment: c || undefined } }, [
        { label: `Validée par ${validatorName}`, note: c ? `« ${c} »` : undefined },
      ]);
      toast({ text: `Offre validée. ${RECRUITER.firstName} est prévenu.` });
    },
    requestChanges(comment: string) {
      const c = comment.trim();
      transition({ status: "changes_requested", validation: { at: Date.now(), decision: "changes", comment: c } }, [
        { label: `Modification demandée par ${validatorName}`, note: `« ${c} »` },
      ]);
      toast({ text: `Demande envoyée à ${RECRUITER.firstName}.` });
    },

    // ---------- 13 · Envoi, décision ----------
    sendToCandidate() {
      const deadlineTs = o.conditions.deadline ? isoToTs(o.conditions.deadline) : undefined;
      const tooLate = deadlineTs === undefined || deadlineTs < Date.now();
      const conditions = tooLate ? { ...o.conditions, deadline: isoIn(7) } : o.conditions;
      transition({ status: "sent", sentAt: Date.now(), openedAt: undefined, conditions }, [{ label: "Offre envoyée par e-mail" }]);
      toast({ text: `Offre envoyée à ${d.first} par e-mail.` });
    },
    /** Simulated: the candidate opens the e-mail a few seconds after sending. */
    opened() {
      transition({ openedAt: Date.now() }, [{ label: `Offre ouverte par ${d.first}` }]);
    },
    /** The candidate answers; the assistant's reading applies by itself (like porte 1). */
    answer(kind: "accepted" | "refused", text: string) {
      const now = Date.now();
      if (kind === "accepted") {
        transition({ status: "signing", reply: { at: now, text, reading: "accepted" }, signature: newEnvelope(d.name) }, [
          { label: "Offre acceptée", note: "lecture appliquée seule", at: now },
          { label: "Contrat envoyé en signature", note: "DocuSign", at: now },
        ]);
      } else {
        transition({ status: "refused", reply: { at: now, text, reading: "refused" } }, [{ label: "Offre déclinée", note: "lecture appliquée seule", at: now }]);
      }
    },
    /** « Changer »: the recruiter corrects the reading. */
    correctReading(kind: "accepted" | "refused") {
      if (!o.reply || o.reply.reading === kind) return;
      const reply = { ...o.reply, reading: kind, corrected: true };
      if (kind === "accepted") {
        transition({ status: "signing", reply, signature: newEnvelope(d.name, o.signature?.signers[1]?.name) }, [
          { label: "Lecture corrigée : offre acceptée" },
          { label: "Contrat envoyé en signature", note: "DocuSign" },
        ]);
      } else {
        transition({ status: "refused", reply, signature: o.signature ? { ...o.signature, cancelled: true } : undefined }, [
          { label: "Lecture corrigée : offre déclinée", note: o.signature ? "enveloppe DocuSign annulée" : undefined },
        ]);
      }
    },
    extendDeadline() {
      const previous = o.conditions.deadline;
      const base = Math.max(Date.now(), (previous && isoToTs(previous)) || 0);
      const deadline = isoIn(7, base);
      transition({ conditions: { ...o.conditions, deadline } }, [{ label: `Délai prolongé jusqu’au ${isoLong(deadline)}` }]);
      toast({
        text: `Délai prolongé jusqu’au ${isoLong(deadline)}.`,
        action: { label: "Annuler", onClick: () => dispatchPipeline({ type: "offerUpdate", id, patch: { conditions: { ...o.conditions, deadline: previous } } }) },
      });
    },
    /** Demo: bring the deadline to tomorrow to show the « pas encore de réponse » state. */
    demoDeadlineTomorrow() {
      dispatchPipeline({ type: "offerUpdate", id, patch: { conditions: { ...o.conditions, deadline: isoIn(1) } } });
    },
    putAside() {
      const now = Date.now();
      const resumeAt = addMonths(now, 6);
      const relationId = newId("rel");
      const city = o.conditions.lieu || d.campaign?.fields.location || "";
      dispatchPipeline({
        type: "relationCreate",
        relation: {
          id: relationId,
          campaignId: o.campaignId,
          candidateId: o.candidateId,
          since: now,
          resumeAt,
          origin: "offre déclinée",
          quote: o.reply?.text,
          steps: defaultSteps(d.first, resumeAt, d.campaignTitle, city),
          status: "active",
        },
      });
      transition({ afterRefusal: { kind: "aside", at: now, relationId } }, [{ label: "Mise de côté", note: `reprise le ${dayMonth(resumeAt)}` }]);
      toast({ text: `${d.first} passe dans « À reprendre » · reprise le ${dayMonth(resumeAt)}.` });
    },
    endRelation() {
      transition({ afterRefusal: { kind: "end", at: Date.now() } }, [{ label: "Fin de la relation" }]);
      toast({ text: `Relation terminée avec ${d.first} pour ce projet.` });
    },

    // ---------- 14 · Signature ----------
    /** Demo: the signer whose turn it is signs; the next one receives the envelope. */
    sign() {
      const i = currentSignerIndex(o);
      if (i < 0) return;
      const now = Date.now();
      const signers = o.signature!.signers.map((s, k): Signer => {
        if (k === i) return { ...s, status: "signed", openedAt: s.openedAt ?? now - 2 * 60_000, signedAt: now };
        if (k === i + 1) return { ...s, status: "received", receivedAt: now };
        return s;
      });
      const who = i === 0 ? `Signature ${deName(d.first)}` : `Signature Diametral`;
      transition(setSigners(signers, { linkExpired: false }), [{ label: who, note: i === 0 ? undefined : signers[i].name }]);
    },
    resendLink() {
      const i = currentSignerIndex(o);
      if (i < 0) return;
      const now = Date.now();
      const signers = o.signature!.signers.map((s, k): Signer => (k === i ? { ...s, resentAt: now } : s));
      transition(setSigners(signers), [{ label: "Lien de signature renvoyé", note: signers[i].name }]);
      toast({ text: `Lien renvoyé à ${signers[i].name}.` });
    },
    /** Demo: the link of the signer whose turn it is expires. */
    demoExpire() {
      dispatchPipeline({ type: "offerUpdate", id, patch: { signature: { ...o.signature!, linkExpired: true } } });
    },
    renewLink() {
      const i = currentSignerIndex(o);
      const now = Date.now();
      const signers = o.signature!.signers.map((s, k): Signer => (k === i ? { ...s, status: "received", receivedAt: now, openedAt: undefined, resentAt: now } : s));
      transition(setSigners(signers, { linkExpired: false }), [{ label: "Nouveau lien de signature envoyé", note: signers[i]?.name }]);
      toast({ text: `Nouveau lien envoyé à ${signers[i]?.name ?? d.first}.` });
    },
    changeSigner(memberId: string) {
      const name = fullName(member(memberId));
      const now = Date.now();
      const signers = o.signature!.signers.map((s, k): Signer => {
        if (k !== 1) return s;
        const turn = s.status !== "waiting";
        return { name, role: "Signataire Diametral", status: turn ? "received" : "waiting", receivedAt: turn ? now : undefined };
      });
      transition(setSigners(signers), [{ label: "Signataire Diametral changé", note: name }]);
      toast({ text: `${name} signera pour Diametral.` });
    },
    cancelEnvelope() {
      const previous = o.signature!;
      transition({ status: "accepted", signature: { ...previous, cancelled: true } }, [{ label: "Enveloppe DocuSign annulée" }]);
      toast({
        text: "Enveloppe DocuSign annulée.",
        action: { label: "Annuler", onClick: () => transition({ status: "signing", signature: { ...previous, cancelled: false } }, [{ label: "Enveloppe DocuSign rétablie" }]) },
      });
    },
    newEnvelope() {
      transition({ status: "signing", signature: newEnvelope(d.name, o.signature?.signers[1]?.name ?? DIAMETRAL_PLACEHOLDER) }, [
        { label: "Contrat envoyé en signature", note: "nouvelle enveloppe DocuSign" },
      ]);
      toast({ text: `Nouvelle enveloppe envoyée à ${d.first}.` });
    },
    confirmHire() {
      transition({ status: "hired", hiredAt: Date.now() }, [{ label: "Embauche confirmée" }]);
      toast({ text: `Embauche de ${d.name} confirmée.` });
    },
    closeCampaign() {
      dispatch({ type: "closeCampaign", campaignId: o.campaignId });
      dispatchPipeline({ type: "offerUpdate", id, patch: { campaignKept: false } });
      toast({
        text: `Projet ${d.campaignTitle} clôturée.`,
        action: { label: "Annuler", onClick: () => dispatch({ type: "reopenCampaign", campaignId: o.campaignId }) },
      });
    },
    keepCampaign() {
      dispatchPipeline({ type: "offerUpdate", id, patch: { campaignKept: true } });
    },
  };
}
