import { useId, useLayoutEffect, useRef } from "react";
import type { CampaignRow } from "./model";

// Speedway 00b · « Supprimer… » asks before deleting (native modal dialog, like « Clôturer… »). Échap,
// « Annuler » or a click outside keep the campaign; the focus goes back to the row's « … ». Right after
// the deletion, a toast offers « Annuler » once more.

interface Props {
  row: CampaignRow;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteDialog({ row, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();

  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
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
          Supprimer « {row.title} » ?
        </h2>
        <div id={textId} className="cp-confirm__text">
          <p>
            La campagne disparaît de Speedway, avec son cadrage, ses candidats suivis, ses entretiens et ses offres. Les profils restent dans la base de
            profils.
          </p>
          <p>{row.live ? "Pour la garder sans la poursuivre, clôturez-la plutôt. " : ""}Vous pourrez annuler juste après ; ensuite, la suppression est définitive.</p>
        </div>
      </div>
      <div className="cp-confirm__foot">
        <button type="button" className="btn btn--secondary" onClick={() => leave(onCancel)}>
          Annuler
        </button>
        <button type="button" className="btn btn--primary cp-confirm__delete" onClick={() => leave(onConfirm)}>
          Supprimer la campagne
        </button>
      </div>
    </dialog>
  );
}
