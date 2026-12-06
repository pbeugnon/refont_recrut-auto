import { useSyncExternalStore } from "react";

// Campaigns deleted from 00b (« Supprimer… »). A campaign of the store is removed from it; what is kept
// here stops it from coming back:
// - `store`: a seeded campaign that joins the stored ones once (LATE_SEEDS) stays out;
// - `base`: a campaign of the fictional base (read-only SQLite) is hidden by the server itself
//   (GET /api/base/campagnes?masquees=…), so that pages, totals and filters stay right.
// « Réinitialiser la démo » (/reinitialiser) forgets everything.

const KEY = "recrutauto-poc:campagnes-supprimees:v1";

interface Deleted {
  store: string[];
  base: string[];
}

function load(): Deleted {
  try {
    const raw = localStorage.getItem(KEY);
    const d = raw ? (JSON.parse(raw) as Partial<Deleted>) : {};
    return { store: Array.isArray(d.store) ? d.store : [], base: Array.isArray(d.base) ? d.base : [] };
  } catch {
    return { store: [], base: [] };
  }
}

let deleted: Deleted = load();
const listeners = new Set<() => void>();

function commit(next: Deleted) {
  deleted = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(deleted));
  } catch {
    // In memory only.
  }
  listeners.forEach((l) => l());
}

export interface DeletedRef {
  campaignId?: string;
  baseId?: string;
}

export function rememberDeleted({ campaignId, baseId }: DeletedRef) {
  commit({
    store: campaignId && !deleted.store.includes(campaignId) ? [...deleted.store, campaignId] : deleted.store,
    base: baseId && !deleted.base.includes(baseId) ? [...deleted.base, baseId] : deleted.base,
  });
}

/** « Annuler » right after a deletion. */
export function forgetDeleted({ campaignId, baseId }: DeletedRef) {
  commit({ store: deleted.store.filter((id) => id !== campaignId), base: deleted.base.filter((id) => id !== baseId) });
}

export function clearDeleted() {
  if (deleted.store.length || deleted.base.length) commit({ store: [], base: [] });
}

export function isDeletedCampaign(campaignId: string): boolean {
  return deleted.store.includes(campaignId);
}

export function isHiddenBase(baseId: string): boolean {
  return deleted.base.includes(baseId);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const hiddenBase = () => deleted.base;

/** The campaigns of the base deleted here (a new array after each change). */
export function useHiddenBase(): string[] {
  return useSyncExternalStore(subscribe, hiddenBase, hiddenBase);
}
