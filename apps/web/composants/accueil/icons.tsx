// Speedway 00 · Accueil: the icons of the mockup that Icons.tsx does not have.

const common = { "aria-hidden": true, focusable: false, fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** « n’a pas encore choisi de créneau », decisions and follow-ups (À faire). */
export const IconClock = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeWidth={1.5}>
    <circle cx="8" cy="8" r="5.8" />
    <path d="M8 5v3.2l2 1.3" />
  </svg>
);

/** Between two steps of the funnel. */
export const IconStepChevron = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" {...common} strokeWidth={1.8}>
    <path d="m7 4 5 5-5 5" />
  </svg>
);

/** The value went up (the words carry the judgement). */
export const IconTrendUp = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...common} strokeWidth={1.6} className="ac-trend-ic">
    <path d="M6 10V2.5M2.8 5.5 6 2.3l3.2 3.2" />
  </svg>
);

export const IconTrendDown = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...common} strokeWidth={1.6} className="ac-trend-ic">
    <path d="M6 2v7.5M2.8 6.5 6 9.7l3.2-3.2" />
  </svg>
);
