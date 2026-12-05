// Speedway 00b · the two icons of the screen that src/components/Icons.tsx does not have, copied
// from the mockup (18-00b): « … » of a row and the chevron of « Trier ».

export const IconDots = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
    <circle cx="3.5" cy="8" r="1.3" />
    <circle cx="8" cy="8" r="1.3" />
    <circle cx="12.5" cy="8" r="1.3" />
  </svg>
);

export const IconChevronDown = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="m3 4.5 3 3 3-3" />
  </svg>
);
