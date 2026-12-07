// Small icons of the scoping meeting screens (01c, 01d, 01e), drawn as in the mockups.

/** ▶ of « Réécouter » (8 × 8). */
export function IconPlay({ size = 8 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true">
      <path d="M1.5 1v6l5-3z" fill="currentColor" />
    </svg>
  );
}

/** Warning triangle of « Point à clarifier » and « À clarifier avec le client ». */
export function IconWarning() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 1.5 13 12.5H1z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M7 5.5v3.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="7" cy="10.4" r=".8" fill="currentColor" />
    </svg>
  );
}

/** Check of a covered topic (white on the ink disc). */
export function IconTick() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
      <path d="m2.5 6.2 2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPause() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <rect x="2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
      <rect x="7.4" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
    </svg>
  );
}

export function IconClose() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="m3 3 8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
