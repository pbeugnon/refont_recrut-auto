import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { DEMO_USER as CURRENT_USER } from "../../domaine/data/demoUser";

// Account preferences (16 · Mon compte) and company profile (20 · Profil entreprise), saved
// automatically in localStorage: there is no « Enregistrer » button. In the target product
// this is server state. The store lives outside React so that `useSettings()` also works
// without the provider; `SettingsProvider` applies the display preferences to the document.

export const ACCOUNT_EMAIL = "pbeugnon@diametral.com";

export type Tone = "warm" | "direct" | "formal";
export type Address = "vous" | "tu";
export type Theme = "light" | "dark" | "system";
export type Density = "comfortable" | "compact";
export type NotifEvent = "reply" | "decision" | "offer" | "asideBack";

export interface AccountSettings {
  /** Used by the assistant to greet (REC-213); empty means « Bonjour. » alone. Stored as typed. */
  firstName: string;
  lastName: string;
  /** Visible to the candidates in the messages. */
  jobTitle: string;
  /** Data URL of the photo, when changed. */
  photo?: string;
  connections: { linkedin: boolean; microsoft: boolean };
  tone: Tone;
  address: Address;
  signature: string;
  /** « 09:00 », working days only. */
  followUpTime: string;
  blockSlots: boolean;
  notifications: Record<NotifEvent, { email: boolean; teams: boolean }>;
  morningDigest: boolean;
  /** Only « light » for now: dark mode is being studied (Q9). */
  theme: Theme;
  density: Density;
  reduceMotion: boolean;
}

export type MemberRole = "recruteur" | "intervieweur" | "validateur" | "intervieweur_validateur" | "sponsor" | "lecteur";

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  recruteur: "Recruteur",
  intervieweur: "Intervieweur",
  validateur: "Validateur d’offres",
  intervieweur_validateur: "Intervieweur · validateur",
  sponsor: "Sponsor · lecture et monitoring",
  lecteur: "Lecteur",
};

export interface CompanyMember {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  admin?: boolean;
  /** « Maintenant », « Hier »… or « Invitation envoyée ». */
  lastSeen: string;
  invited?: boolean;
}

export interface CompanySettings {
  displayName: string;
  legalName: string;
  website: string;
  sector: string;
  size: string;
  /** Data URL of the logo, when replaced. */
  logo?: string;
  sites: string[];
  pitch: string;
  strengths: string[];
  benefits: string;
  members: CompanyMember[];
  /** Microsoft 365 domain authorised for the company. */
  domain: string;
  // TODO(Q19): who signs for Diametral? Placeholder until Diametral answers.
  docusignSigner: string;
  // TODO(Q17): Diametral's offer template. Generic structure until it is provided.
  offerTemplate?: string;
  contractTemplate?: string;
}

// Values in [brackets] are to be provided by Diametral.
export const DEFAULT_ACCOUNT: AccountSettings = {
  firstName: CURRENT_USER.firstName,
  lastName: CURRENT_USER.lastName,
  jobTitle: "Talent Acquisition",
  connections: { linkedin: true, microsoft: true },
  tone: "warm",
  address: "vous",
  signature: `${CURRENT_USER.firstName}\nTalent Acquisition`,
  followUpTime: "09:00",
  blockSlots: true,
  notifications: {
    reply: { email: true, teams: true },
    decision: { email: true, teams: false },
    offer: { email: true, teams: true },
    asideBack: { email: false, teams: true },
  },
  morningDigest: true,
  theme: "light",
  density: "comfortable",
  reduceMotion: false,
};

export const DEFAULT_COMPANY: CompanySettings = {
  displayName: CURRENT_USER.organization,
  legalName: "[Raison sociale]",
  website: "[URL du site]",
  sector: "Conseil",
  size: "[Effectif]",
  sites: ["[Ville du siège]"],
  pitch: "[Présentation de Diametral en deux ou trois phrases : métier, clients, ce qui vous distingue.]",
  strengths: ["[Atout 1]"],
  benefits: "[Télétravail, mutuelle, tickets restaurant, formation…]",
  members: [
    { id: "pierre", name: `${CURRENT_USER.firstName} ${CURRENT_USER.lastName}`, email: ACCOUNT_EMAIL, role: "recruteur", admin: true, lastSeen: "Maintenant" },
    { id: "nadia", name: "Nadia Benoît", email: "[e-mail]", role: "recruteur", lastSeen: "Il y a 1 heure" },
    // Business Managers (data/team.ts): they interview and validate the offers.
    { id: "julie", name: "Julie Roche", email: "[e-mail]", role: "intervieweur_validateur", lastSeen: "Hier" },
    { id: "marc", name: "Marc Dupuis", email: "[e-mail]", role: "intervieweur_validateur", lastSeen: "Il y a 2 jours" },
    { id: "claire", name: "Claire Lenoir", email: "[e-mail]", role: "intervieweur_validateur", lastSeen: "Il y a 3 jours" },
    { id: "sponsor", name: "[Sponsor]", email: "[e-mail]", role: "sponsor", lastSeen: "Il y a 5 jours" },
    { id: "lecteur", name: "[Lecteur]", email: "[e-mail]", role: "lecteur", lastSeen: "Il y a 2 semaines" },
  ],
  domain: "[domaine]",
  docusignSigner: "[Signataire]",
};

interface SettingsState {
  account: AccountSettings;
  company: CompanySettings;
  /** Last automatic save, for the « Enregistré » feedback. */
  savedAt?: number;
}

const KEY = "recrutauto-poc:settings:v1";

function load(): SettingsState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { account: DEFAULT_ACCOUNT, company: DEFAULT_COMPANY };
    const saved = JSON.parse(raw) as Partial<SettingsState>;
    const account = { ...DEFAULT_ACCOUNT, ...saved.account };
    return {
      account: {
        ...account,
        connections: { ...DEFAULT_ACCOUNT.connections, ...saved.account?.connections },
        notifications: { ...DEFAULT_ACCOUNT.notifications, ...saved.account?.notifications },
      },
      company: { ...DEFAULT_COMPANY, ...saved.company },
    };
  } catch {
    return { account: DEFAULT_ACCOUNT, company: DEFAULT_COMPANY };
  }
}

let state: SettingsState = load();
const listeners = new Set<() => void>();

function commit(next: SettingsState) {
  state = { ...next, savedAt: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify({ account: state.account, company: state.company }));
  } catch {
    // Storage unavailable (private window): the POC keeps working in memory.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function updateAccount(patch: Partial<AccountSettings>) {
  commit({ ...state, account: { ...state.account, ...patch } });
}

export function updateCompany(patch: Partial<CompanySettings>) {
  commit({ ...state, company: { ...state.company, ...patch } });
}

export function resetSettings() {
  commit({ account: DEFAULT_ACCOUNT, company: DEFAULT_COMPANY });
}

export interface SettingsValue extends SettingsState {
  updateAccount: typeof updateAccount;
  updateCompany: typeof updateCompany;
  resetSettings: typeof resetSettings;
}

/** Current settings outside React (drafts, greeting). */
export function getSettings(): SettingsState {
  return state;
}

export function useSettings(): SettingsValue {
  const s = useSyncExternalStore(subscribe, () => state);
  return { ...s, updateAccount, updateCompany, resetSettings };
}

/** Applies the display preferences to the whole app (`data-density`, `data-reduce-motion` on <html>). */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { account } = useSettings();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = account.density;
    if (account.reduceMotion) root.dataset.reduceMotion = "true";
    else delete root.dataset.reduceMotion;
  }, [account.density, account.reduceMotion]);
  return <>{children}</>;
}
