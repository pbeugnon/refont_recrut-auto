import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconClose } from "../../../../../packages/socle/web/composants/Icons";

// Native dialog for the offer screens (« Revoir l’offre envoyée », « Ouvrir le contrat en grand »).

export function OmModal({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal om-modal"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="modal__head">
        <div className="modal__title-row">
          <div className="om-modal__title">
            <h1 id={titleId} className="t-section">
              {title}
            </h1>
            {sub && <span className="t-note muted">{sub}</span>}
          </div>
          <button className="icon-btn icon-btn--44 om-modal__close" aria-label="Fermer" onClick={onClose}>
            <IconClose />
          </button>
        </div>
      </div>
      <div className="modal__body om-modal__body">{children}</div>
    </dialog>
  );
}
