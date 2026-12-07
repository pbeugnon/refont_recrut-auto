import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toApproach } from "../../../../../packages/socle/domaine/data/campaign";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { useCandidateActions } from "../../lib/actions";
import { draftPreview, draftText } from "../../../domaine/drafts";
import { IconClose } from "../../../../../packages/socle/web/composants/Icons";

type SendState = "waiting" | "sending" | "sent" | "failed" | "kept";

const SEND_STATE_LABEL: Record<SendState, string> = {
  waiting: "En attente",
  sending: "En cours…",
  sent: "Envoyé",
  failed: "Échec · brouillon conservé",
  kept: "Gardé pour plus tard",
};

function DraftOrigins({ reviewed, total }: { reviewed: number; total: number }) {
  const ai = total - reviewed;
  const mine =
    reviewed === 1 ? (
      <>
        <b className="ink">1</b> brouillon a été relu ou modifié par vous
      </>
    ) : (
      <>
        <b className="ink">{reviewed}</b> brouillons ont été relus ou modifiés par vous
      </>
    );
  const theirs =
    ai === 1 ? (
      <>
        <b className="ink">1</b> est tel que l’assistant l’a écrit
      </>
    ) : (
      <>
        <b className="ink">{ai}</b> sont tels que l’assistant les a écrits
      </>
    );
  if (ai === 0) return <>{mine}.</>;
  if (reviewed === 0) return <>Aucun brouillon n’a encore été relu : {theirs}.</>;
  return (
    <>
      {mine}, {theirs}.
    </>
  );
}

// 04b: sending is always triggered by the recruiter, after this confirmation. Each recipient
// receives their own message; messages leave one by one and a failure does not stop the others.
export function GroupSendDialog({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { send, ensureDraft } = useCandidateActions(campaign);
  // The recipient list is frozen when the dialog opens.
  const [recipientIds] = useState(() => toApproach(campaign).map((x) => x.id));
  const recipients = useMemo(
    () => recipientIds.map((id) => campaign.candidates.find((x) => x.id === id)!).filter(Boolean),
    [recipientIds, campaign.candidates],
  );
  const [checked, setChecked] = useState<Set<string>>(() => new Set(recipientIds));
  const [phase, setPhase] = useState<"confirm" | "sending" | "done">("confirm");
  const [states, setStates] = useState<Record<string, SendState>>({});
  const stop = useRef(false);

  useEffect(() => {
    ref.current?.showModal();
    recipients.forEach(ensureDraft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = recipients.filter((x) => checked.has(x.id));
  const unchecked = recipients.filter((x) => !checked.has(x.id));
  const reviewed = recipients.filter((x) => x.draft?.reviewed || x.draft?.edited).length;

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const start = async () => {
    setPhase("sending");
    stop.current = false;
    const queue = selected.map((x) => x.id);
    setStates(Object.fromEntries(queue.map((id) => [id, "waiting" as SendState])));
    for (const id of queue) {
      if (stop.current) {
        setStates((s) => ({ ...s, [id]: "kept" }));
        continue;
      }
      const x = campaign.candidates.find((c) => c.id === id);
      const latest = recipients.find((c) => c.id === id);
      const draft = latest?.draft ?? x?.draft;
      if (!x || !draft) continue;
      setStates((s) => ({ ...s, [id]: "sending" }));
      const ok = await send(x, draftText(draft.paragraphs));
      setStates((s) => ({ ...s, [id]: ok ? "sent" : "failed" }));
    }
    setPhase("done");
  };

  const queue = Object.keys(states);
  const sentCount = queue.filter((id) => states[id] === "sent").length;
  const failedCount = queue.filter((id) => states[id] === "failed").length;
  const keptCount = queue.filter((id) => states[id] === "kept").length;
  const close = () => {
    ref.current?.close();
    onClose();
  };

  const keptText =
    unchecked.length === 0
      ? ""
      : unchecked.length === 1
        ? ` · ${unchecked[0].name} gardé·e pour plus tard`
        : ` · ${unchecked.length} gardés pour plus tard`;

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="eg-title"
      onCancel={(e) => {
        if (phase === "sending") e.preventDefault();
        else onClose();
      }}
    >
      {phase === "confirm" ? (
        <>
          <div className="modal__head">
            <div className="modal__title-row">
              <h1 id="eg-title" className="t-section">
                Envoyer {selected.length} message{selected.length > 1 ? "s" : ""} d’approche ?
              </h1>
              <button className="icon-btn icon-btn--44" aria-label="Fermer" onClick={close} style={{ color: "var(--color-ink)", margin: "-8px -8px 0 0" }}>
                <IconClose />
              </button>
            </div>
            <p className="muted" style={{ margin: 0, maxWidth: 680 }}>
              Chaque A Player reçoit son propre message, rédigé pour lui. <DraftOrigins reviewed={reviewed} total={recipients.length} /> Décochez ceux que vous
              voulez garder pour plus tard.
            </p>
          </div>
          <div className="modal__toolbar">
            <label className="eg-all">
              <input
                type="checkbox"
                checked={unchecked.length === 0}
                ref={(el) => {
                  if (el) el.indeterminate = unchecked.length > 0 && selected.length > 0;
                }}
                onChange={() => setChecked(unchecked.length === 0 ? new Set() : new Set(recipientIds))}
              />
              Tout sélectionner
            </label>
            <span className="t-note muted">
              {selected.length} sur {recipients.length} sélectionnés{keptText}
            </span>
          </div>
          <div className="modal__body">
            <div role="list" className="eg-list">
              {recipients.map((x) => {
                const draft = x.draft;
                const mine = draft?.reviewed || draft?.edited;
                return (
                  <label role="listitem" key={x.id} className="eg-row">
                    <input type="checkbox" checked={checked.has(x.id)} onChange={() => toggle(x.id)} />
                    <b className={checked.has(x.id) ? "" : "muted"}>{x.name}</b>
                    <span className="t-note muted eg-row__preview">{draft ? draftPreview(draft.paragraphs) : "Rédaction…"}</span>
                    {/* The brick accent marks what the assistant wrote and nobody retouched. */}
                    <span className={mine ? "pill pill--outline" : "pill pill--ai"}>{mine ? "Relu par vous" : "Rédigé par l’assistant"}</span>
                    <Link to={`/campagnes/${campaign.id}/approche/${x.id}`} className="t-note" style={{ fontWeight: 600 }} onClick={close}>
                      Ouvrir
                    </Link>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="modal__foot">
            <button className="btn btn--primary" onClick={start} disabled={selected.length === 0}>
              {selected.length === 0 ? "Aucun message sélectionné" : `Envoyer ${selected.length > 1 ? `les ${selected.length} messages` : "le message"}`}
            </button>
            <button className="btn btn--secondary" onClick={close}>
              Annuler
            </button>
            <span className="t-note muted" style={{ flex: 1, minWidth: 220 }}>
              Les messages partent un par un sur LinkedIn. Un message envoyé ne peut pas être repris ; vous suivez la progression dans l’onglet Messages.
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="modal__head">
            <h1 id="eg-title" className="t-section">
              {phase === "sending"
                ? `${sentCount} message${sentCount > 1 ? "s" : ""} envoyé${sentCount > 1 ? "s" : ""} sur ${queue.length}`
                : `${sentCount} message${sentCount > 1 ? "s" : ""} envoyé${sentCount > 1 ? "s" : ""}`}
            </h1>
            <div className="progress progress--ink" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={sentCount + failedCount}>
              <span style={{ width: `${((sentCount + failedCount + keptCount) / Math.max(queue.length, 1)) * 100}%` }} />
            </div>
            {phase === "done" && (failedCount > 0 || keptCount > 0) && (
              <p className="muted" style={{ margin: 0 }}>
                {failedCount > 0 && `${failedCount} envoi${failedCount > 1 ? "s" : ""} refusé${failedCount > 1 ? "s" : ""} par LinkedIn : brouillon conservé, à renvoyer depuis la liste. `}
                {keptCount > 0 && `${keptCount} brouillon${keptCount > 1 ? "s" : ""} non envoyé${keptCount > 1 ? "s" : ""}, conservé${keptCount > 1 ? "s" : ""}.`}
              </p>
            )}
          </div>
          <div className="modal__body" aria-live="polite">
            <div className="eg-progress">
              {queue.map((id) => {
                const x = recipients.find((c) => c.id === id);
                const s = states[id];
                return (
                  <span key={id} className="eg-progress__row">
                    <span>{x?.name}</span>
                    <span className={s === "sent" ? "eg-progress__state is-sent" : s === "failed" ? "eg-progress__state is-failed" : "eg-progress__state"}>{SEND_STATE_LABEL[s]}</span>
                  </span>
                );
              })}
            </div>
          </div>
          <div className="modal__foot">
            {phase === "sending" ? (
              <>
                <button className="btn btn--secondary" onClick={() => (stop.current = true)}>
                  Arrêter les envois restants
                </button>
                <span className="t-note muted" style={{ flex: 1, minWidth: 220 }}>
                  Les envois partent un par un. Arrêter conserve les brouillons non envoyés ; un échec n’interrompt pas les suivants.
                </span>
              </>
            ) : (
              <>
                <Link to={`/campagnes/${campaign.id}/messages`} className="btn btn--primary" onClick={close}>
                  Suivre dans Messages
                </Link>
                <button className="btn btn--secondary" onClick={close}>
                  Fermer
                </button>
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
