// Journey bar shared by the candidate screens (08, 09: Approche · Entretien 1 · 2 · 3 · Offre)
// and the offer screens (11, 13, 14: Rédaction · Validation · Envoi · Décision · Signature · Embauche).
// Each step: label, sub-line (date or state), and its status written in words via the sub-line.

export interface Step {
  label: string;
  sub?: string;
  state: "done" | "current" | "todo";
}

export function Stepper({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol className="stepper" aria-label={label}>
      {steps.map((s) => (
        <li key={s.label} className={`stepper__step is-${s.state}`} aria-current={s.state === "current" ? "step" : undefined}>
          <span className="stepper__label">{s.label}</span>
          <span className="stepper__sub">{s.sub ?? "—"}</span>
        </li>
      ))}
    </ol>
  );
}
