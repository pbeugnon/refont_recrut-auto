import { useId, useLayoutEffect, useRef } from "react";
import type { CampaignRow } from "./model";

// Speedway 00b · « Clôturer… » asks before closing (native modal dialog). Échap, « Annuler » or a
// click outside keep the campaign as it is; the focus goes back to the row's « … ».

interface Props {
  row: CampaignRow;
  onConfirm: () => void;
  onCancel: () => void;
}

export function CloseDialog({ row, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();

  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // Closed before it leaves the page, so that the browser gives the focus back.
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  const leave = (then: () => void) => {
    if (ref.current?.open) ref.current.close();
    then();
  };

  return (
    <dialog
      ref={ref}
      className="modal cp-confirm"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(e) => {
        e.preventDefault();
        leave(onCancel);
      }}
      onClick={(e) => e.target === ref.current && leave(onCancel)}
    >
      <div className="cp-confirm__body">
        <h2 id={titleId} className="cp-confirm__title">
          Clôturer « {row.title} » ?
        </h2>
        <p id={textId} className="cp-confirm__text">
          La campagne passe dans « Terminées ». Ses candidats restent dans la base de profils et peuvent être repris dans une
          nouvelle campagne. Vous pourrez la rouvrir ensuite.
        </p>
      </div>
      <div className="cp-confirm__foot">
        <button type="button" className="btn btn--secondary" onClick={() => leave(onCancel)}>
          Annuler
        </button>
        <button type="button" className="btn btn--primary" onClick={() => leave(onConfirm)}>
          Clôturer la campagne
        </button>
      </div>
    </dialog>
  );
}
