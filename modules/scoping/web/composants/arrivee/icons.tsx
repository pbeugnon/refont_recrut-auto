// Speedway 01 · 0 · Arrivée: the icons of the mockup, drawn as they are there.
// Reference: .reference/speedway/dc/01-01-0-Arrivee-sur-Nouvelle-campagne-avant-decrire.dc.html

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.5 } as const;

/** « Décrire la mission ». */
export const IconDescribe = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" {...line} strokeLinejoin="round" />
  </svg>
);

/** « Partir d’une fiche de poste », and the file joined to the composer. */
export const IconJobPosting = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 1.5h6l3 3v10h-9z" {...line} strokeLinejoin="round" />
    <path d="M5.5 8h5M5.5 10.5h5" {...line} strokeLinecap="round" />
  </svg>
);

/** « Reprendre une campagne ». */
export const IconReuse = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <rect x="5" y="5" width="9" height="9" rx="2" {...line} />
    <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" {...line} />
  </svg>
);

/** « Partir d’une réunion de cadrage ». */
export const IconMeeting = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <rect x="1.5" y="4" width="9" height="8" rx="1.5" {...line} />
    <path d="m10.5 7 4-2.2v6.4l-4-2.2" {...line} strokeLinejoin="round" />
  </svg>
);

/** « Joindre une fiche de poste ». */
export const IconAttach = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path
      d="M10.5 4.5 5.8 9.2a1.4 1.4 0 0 0 2 2l5-5a2.8 2.8 0 0 0-4-4l-5 5a4.2 4.2 0 0 0 6 6l4.2-4.2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

/** « Dicter ». */
export const IconMic = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" {...line} />
    <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" {...line} strokeLinecap="round" />
  </svg>
);

/** « Arrêter la dictée ». */
export const IconStop = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" />
  </svg>
);

/** « Ou inspirez-vous d’un exemple ». */
export const IconQuote = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path
      d="M2 7.5V11h3.5V7.5H3.6c0-1.6.7-2.6 2-3l-.5-1.3C3.1 3.8 2 5.3 2 7.5zm6.5 0V11H12V7.5h-1.9c0-1.6.7-2.6 2-3l-.5-1.3c-2 .6-3.1 2.1-3.1 4.3z"
      fill="currentColor"
    />
  </svg>
);
