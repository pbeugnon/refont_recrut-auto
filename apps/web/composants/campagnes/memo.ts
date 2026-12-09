import type { Campaign } from "../../../../packages/socle/domaine/data/types";
import type { SearchedBaseRow } from "./model";

// Speedway 00b · what the table needs and the store does not keep (yet):
// - when a campaign was closed from this screen (« Archivée / aujourd’hui »): the store's
//   `closeCampaign` only sets the status;
// - for a campaign of the base opened in the store, its row as the base last gave it: its stage,
//   its interviews, and whether the base counts it « en cours » or « terminée ».
// Kept next to the campaigns in localStorage; entries that no longer apply are dropped.

const KEY = "recrutauto-poc:campagnes-00b:v1";

interface Memo {
  closedAt: Record<string, number>;
  baseRows: Record<string, SearchedBaseRow>;
}

function load(): Memo {
  try {
    const raw = localStorage.getItem(KEY);
    const m = raw ? (JSON.parse(raw) as Partial<Memo>) : {};
    return { closedAt: m.closedAt ?? {}, baseRows: m.baseRows ?? {} };
  } catch {
    return { closedAt: {}, baseRows: {} };
  }
}

const memo: Memo = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(memo));
  } catch {
    // In memory only.
  }
}

/** When the campaign was closed from 00b, while it stays closed. */
export function closedAtOf(c: Campaign): number | undefined {
  return c.status === "closed" ? memo.closedAt[c.id] : undefined;
}

export function rememberClose(campaignId: string, at: number) {
  memo.closedAt[campaignId] = at;
  save();
}

export function forgetClose(campaignId: string) {
  if (!(campaignId in memo.closedAt)) return;
  delete memo.closedAt[campaignId];
  save();
}

export function knownBaseRow(baseId: string): SearchedBaseRow | undefined {
  return memo.baseRows[baseId];
}

/** Keeps the rows of the base whose campaign is opened in the store. */
export function rememberBaseRows(rows: SearchedBaseRow[], opened: Set<string>) {
  let changed = false;
  for (const r of rows) {
    if (!opened.has(r.id)) continue;
    const known = memo.baseRows[r.id];
    // `search`: a row kept before the base sent it is replaced, so that the counts use the server's words.
    if (known && known.status === r.status && known.step === r.step && known.lastActivityAt === r.lastActivityAt && known.search === r.search) continue;
    memo.baseRows[r.id] = r;
    changed = true;
  }
  if (changed) save();
}

/** Drops what no longer applies (a reopened campaign, a reset of the demo). */
export function pruneMemo(campaigns: Campaign[]) {
  const closed = new Set(campaigns.filter((c) => c.status === "closed").map((c) => c.id));
  const opened = new Set(campaigns.map((c) => c.baseId).filter((id): id is string => !!id));
  let changed = false;
  for (const id of Object.keys(memo.closedAt))
    if (!closed.has(id)) {
      delete memo.closedAt[id];
      changed = true;
    }
  for (const id of Object.keys(memo.baseRows))
    if (!opened.has(id)) {
      delete memo.baseRows[id];
      changed = true;
    }
  if (changed) save();
}
