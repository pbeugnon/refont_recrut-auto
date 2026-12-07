// Icons copied from the mockups. Only icons that help locate an item are used.

const common = { "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 1.5 } as const;

export const IconPlus = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" {...common} strokeWidth={1.8} strokeLinecap="round">
    <path d="M7 2v10M2 7h10" />
  </svg>
);
export const IconSearch = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" {...common} strokeLinecap="round">
    <circle cx="6" cy="6" r="4.2" />
    <path d="m9.2 9.2 3 3" />
  </svg>
);
export const IconBase = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common}>
    <ellipse cx="8" cy="4" rx="5.5" ry="2" />
    <path d="M2.5 4v8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V4M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2" />
  </svg>
);
export const IconCalendar = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeLinecap="round">
    <rect x="2" y="3" width="12" height="11" rx="2" />
    <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
  </svg>
);
export const IconChart = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeLinecap="round">
    <path d="M2 13.5h12M4 11V8M7 11V4.5M10 11V6.5M13 11V3" />
  </svg>
);
export const IconCampaigns = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common}>
    <rect x="2" y="3" width="12" height="10" rx="2" />
    <path d="M2 6.5h12" />
  </svg>
);
export const IconHelp = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeLinecap="round">
    <circle cx="8" cy="8" r="6.2" />
    <path d="M6.2 6.3a1.9 1.9 0 0 1 3.7.5c0 1.3-1.9 1.6-1.9 2.8" />
    <circle cx="8" cy="11.6" r=".9" fill="currentColor" stroke="none" />
  </svg>
);
export const IconSettings = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeLinecap="round">
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 1.5v2M8 12.5v2M14.5 8h-2M3.5 8h-2M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4M12.6 12.6l-1.4-1.4M4.8 4.8 3.4 3.4" />
  </svg>
);
export const IconSidebar = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common}>
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <path d="M6 2.5v11" />
  </svg>
);
export const IconMenu = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" {...common} strokeWidth={1.7} strokeLinecap="round">
    <path d="M3 5h12M3 9h12M3 13h12" />
  </svg>
);
export const IconSend = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
  </svg>
);
export const IconError = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden style={{ flex: "none", marginTop: 2 }}>
    <circle cx="9" cy="9" r="7.5" fill="none" stroke="var(--color-error)" strokeWidth="1.6" />
    <path d="M9 5v5" stroke="var(--color-error)" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="9" cy="12.6" r="1" fill="var(--color-error)" />
  </svg>
);
export const IconClose = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 14 14" {...common} strokeWidth={1.6} strokeLinecap="round">
    <path d="m3 3 8 8m0-8-8 8" />
  </svg>
);
export const IconRemove = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...common} strokeWidth={1.6} strokeLinecap="round">
    <path d="m2.5 2.5 7 7m0-7-7 7" />
  </svg>
);
export const IconBack = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 3.5 5.5 8l4.5 4.5" />
  </svg>
);
export const IconNext = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" {...common} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 3.5 10.5 8 6 12.5" />
  </svg>
);
export const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" {...common} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d="m2.5 7.5 3 3 6-7" />
  </svg>
);
export const IconExternal = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" {...common} strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 2h3v3M10 2 5.5 6.5M9 7v2.5a.5.5 0 0 1-.5.5h-6a.5.5 0 0 1-.5-.5v-6a.5.5 0 0 1 .5-.5H5" />
  </svg>
);
