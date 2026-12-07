import { STEP_LABELS, type RowStage } from "./model";

// Speedway 00b · « Étape »: six segments (Cadrage · Recherche · Approche · Entretiens · Offre ·
// Signature), then the stage in words and its detail. The segments are drawn for the eye only
// (aria-hidden): the stage is always written.
// In progress: the steps before are done, this one is current. Finished: every step up to the one
// reached is done (all six for « Poste pourvu »), none is current.

export function StageBar({ step, live }: { step: number; live: boolean }) {
  return (
    <span className="cp-bar" aria-hidden="true">
      {STEP_LABELS.map((label, i) => {
        const state = live ? (i < step ? "done" : i === step ? "current" : "todo") : i <= step ? "done" : "todo";
        return <span key={label} className={`cp-bar__seg is-${state}`} />;
      })}
    </span>
  );
}

export function StageCell({ stage, live }: { stage: RowStage; live: boolean }) {
  return (
    <span className="cp-st">
      <StageBar step={stage.step} live={live} />
      <b className="cp-st__label">{stage.label}</b>
      <span className="cp-st__detail">{stage.detail}</span>
    </span>
  );
}
