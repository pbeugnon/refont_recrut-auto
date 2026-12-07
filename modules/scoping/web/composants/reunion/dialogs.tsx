import { useEffect, useId, useRef, type ReactNode } from "react";
import type { AgendaMeeting } from "../../../domaine/data/meeting";
import type { BaseConsultant } from "../../../../sourcing/domaine/base/types";
import type { ScriptLine } from "../../../domaine/reunion/script";
import { joinFr } from "../../../../../packages/socle/domaine/transverse/text";
import { IconClose } from "./icons";
import { Transcript, revealLine } from "./parts";

// Native dialogs of 01e: the whole transcript (« Lire la transcription », « Réécouter ») and a
// consultant of Diametral (« Voir »). Escape and a click outside close them; the focus goes back
// to the button that opened them.

interface DialogProps {
  title: string;
  sub?: string;
  /** Under the subtitle, out of the body that scrolls: stays in sight when the body opens on a passage. */
  notice?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  small?: boolean;
  footer?: ReactNode;
}

export function ReunionDialog({ title, sub, notice, onClose, children, small, footer }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={small ? "modal rc-dialog rc-dialog--small" : "modal rc-dialog"}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="rc-dialog__head">
        <div className="rc-dialog__titles">
          <h2 id={titleId} className="rc-dialog__title">
            {title}
          </h2>
          {sub && <span className="rc-note">{sub}</span>}
          {notice}
        </div>
        <button type="button" className="icon-btn icon-btn--44 rc-dialog__close" aria-label="Fermer" onClick={onClose}>
          <IconClose />
        </button>
      </div>
      <div className="rc-dialog__body">{children}</div>
      {footer && <div className="rc-dialog__foot">{footer}</div>}
    </dialog>
  );
}

const DIALOG_PREFIX = "rc-full";

interface TranscriptDialogProps {
  lines: ScriptLine[];
  meeting: AgendaMeeting | undefined;
  sub: string;
  /** Opened with « Réécouter »: the passage to show. */
  replayAt?: number;
  onClose: () => void;
}

export function TranscriptDialog({ lines, meeting, sub, replayAt, onClose }: TranscriptDialogProps) {
  useEffect(() => {
    if (replayAt !== undefined) revealLine(DIALOG_PREFIX, replayAt);
  }, [replayAt]);

  return (
    <ReunionDialog
      title="Transcription de la réunion"
      sub={sub}
      notice={
        replayAt !== undefined && (
          <p className="rc-dialog__demo" role="status">
            Démo : pas d’enregistrement audio, le passage est surligné dans la transcription.
          </p>
        )
      }
      onClose={onClose}
    >
      <p className="rc-note rc-dialog__legend">Les passages utiles à la fiche sont marqués.</p>
      <Transcript lines={lines} meeting={meeting} prefix={DIALOG_PREFIX} label="Transcription de la réunion" replayAt={replayAt} />
    </ReunionDialog>
  );
}

const NUMBER = new Intl.NumberFormat("fr-FR");

export function ConsultantDialog({ consultant, onClose }: { consultant: BaseConsultant; onClose: () => void }) {
  const c = consultant;
  const matched = c.matched ? [c.matched.role, ...c.matched.skills].filter((x): x is string => !!x) : [];
  return (
    <ReunionDialog
      small
      title={c.name}
      sub={`${c.role} · ${c.years} ans d’expérience`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn--secondary btn--small" onClick={onClose}>
          Fermer
        </button>
      }
    >
      <dl className="rc-person">
        <div>
          <dt>Disponibilité</dt>
          <dd>{c.availability.charAt(0).toLocaleUpperCase("fr") + c.availability.slice(1)}</dd>
        </div>
        {c.status === "mission" && c.client && (
          <div>
            <dt>Mission en cours</dt>
            <dd>Chez {c.client}</dd>
          </div>
        )}
        {matched.length > 0 && (
          <div>
            <dt>Ce qui correspond à la mission</dt>
            <dd>{joinFr(matched)}</dd>
          </div>
        )}
        <div>
          <dt>Compétences</dt>
          <dd>{c.skills.join(", ")}</dd>
        </div>
        <div>
          <dt>Ville</dt>
          <dd>{c.city}</dd>
        </div>
        <div>
          <dt>Taux journalier</dt>
          <dd>{NUMBER.format(c.tjm)} € par jour</dd>
        </div>
      </dl>
    </ReunionDialog>
  );
}
