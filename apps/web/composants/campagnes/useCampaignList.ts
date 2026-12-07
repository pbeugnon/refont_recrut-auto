import { useEffect, useMemo, useRef, useState } from "react";
import { usePipeline, type PipelineState } from "../../../../packages/socle/web/data/pipeline";
import { useHiddenBase } from "../../../../packages/socle/web/data/deletedCampaigns";
import { useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../packages/socle/domaine/data/types";
import { useBaseCampaigns, useBaseStatus } from "../../../../modules/sourcing/web/lib/base/client";
import type { BaseCampaignRow, CampaignsRequest, CampaignsResponse } from "../../../../modules/sourcing/domaine/base/types";
import { closedAtOf, knownBaseRow, pruneMemo, rememberBaseRows } from "./memo";
import {
  NO_COUNTS,
  PAGE,
  addCounts,
  baseRowView,
  comparator,
  rowMatches,
  storeRow,
  tally,
  type CampaignRow,
  type Counts,
  type ListFilters,
  type RowComparator,
} from "./model";
import { searchTokens } from "./text";

// Speedway 00b · the rows of the table and the numbers of the filters.
//
// Without the base (no data/speedway.db), the store alone fills the table. With the base, its
// campaigns come 50 at a time, filtered, sorted and paged by the server (GET /api/base/campagnes);
// the campaigns of the store join them in the same order, and the numbers add up (store + base).
// A campaign of the base opened in the store shows once: as the base gives it while both agree, as
// the store has it once it changed here (closed, reopened, launched).

/** « now », moved every minute (« il y a 20 min » stays true without re-rendering at every tick). */
export function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// Derived rows are kept per object, so that unchanged rows keep their identity (memoised rows).
const storeRows = new WeakMap<Campaign, { pipeline: PipelineState; now: number; closedAt?: number; known?: BaseCampaignRow; row: CampaignRow }>();
const baseRows = new WeakMap<BaseCampaignRow, { opened?: Campaign; row: CampaignRow }>();

function storeRowOf(c: Campaign, pipeline: PipelineState, now: number, known: BaseCampaignRow | undefined): CampaignRow {
  const closedAt = closedAtOf(c);
  const hit = storeRows.get(c);
  if (hit && hit.pipeline === pipeline && hit.now === now && hit.closedAt === closedAt && hit.known === known) return hit.row;
  const row = storeRow(c, { pipeline, now, closedAt, known });
  storeRows.set(c, { pipeline, now, closedAt, known, row });
  return row;
}

function baseRowOf(r: BaseCampaignRow, opened: Campaign | undefined): CampaignRow {
  const hit = baseRows.get(r);
  if (hit && hit.opened === opened) return hit.row;
  const row = baseRowView(r, opened);
  baseRows.set(r, { opened, row });
  return row;
}

/**
 * Merges rows of the store into the rows of the base loaded so far, in the order asked. A row of the
 * store shows once the base reached its place in the order, or when the base has nothing more.
 */
function merge(base: CampaignRow[], local: CampaignRow[], cmp: RowComparator, everything: boolean): CampaignRow[] {
  const last = base[base.length - 1];
  const shown = everything ? local : last ? local.filter((r) => cmp(r, last) <= 0) : [];
  const out: CampaignRow[] = [];
  let i = 0;
  let j = 0;
  while (i < base.length || j < shown.length) {
    if (j >= shown.length || (i < base.length && cmp(shown[j], base[i]) >= 0)) out.push(base[i++]);
    else out.push(shown[j++]);
  }
  return out;
}

function countsOf(c: CampaignsResponse["counts"]): Counts {
  return { ...NO_COUNTS, ...c, discussing: c.discussing ?? 0 };
}

interface Pages {
  /** The filters (state, owner, search, order) these pages answer. */
  key: string;
  rows: BaseCampaignRow[];
  response?: CampaignsResponse;
  pages: number;
  failed?: boolean;
}

export interface CampaignList {
  /** Still asking whether the base runs, or waiting for its first page. */
  loading: boolean;
  /** The campaigns of the base are in the table. */
  withBase: boolean;
  live: CampaignRow[];
  closed: CampaignRow[];
  /** For the filters: owner and search applied; « Les miennes » with the state applied. */
  counts?: Counts;
  /** For the subtitle: owner applied, search ignored. */
  summary?: Counts;
  /** Campaigns matching every filter. */
  total: number;
  /** Rows on screen. */
  shown: number;
  /** « Afficher 50 campagnes de plus » has something to show. */
  hasMore: boolean;
  /** The next page is on its way. */
  fetching: boolean;
  /** No campaign at all, whatever the filters. */
  empty: boolean;
  /** The rows answer the previous filters; the next ones are on their way. */
  stale: boolean;
}

export function useCampaignList(filters: ListFilters, wanted: number): CampaignList {
  const { campaigns } = useStore();
  const { pipeline } = usePipeline();
  const { status } = useBaseStatus();
  const now = useMinute();
  const enabled = !!status;
  const q = filters.q.trim();

  // A campaign deleted here changes the pages of the base: they are asked again.
  const hidden = useHiddenBase();
  const key = JSON.stringify([filters.state, filters.owner, q, filters.sort, hidden]);
  const tokens = useMemo(() => searchTokens(q), [q]);
  const cmp = useMemo(() => comparator(filters.sort), [filters.sort]);

  // ---------- The base, one page of 50 at a time ----------
  const [acc, setAcc] = useState<Pages>({ key: "", rows: [], pages: 0 });
  const fresh = acc.key === key;
  const loadedPages = fresh ? acc.pages : 0;
  const exhausted = fresh && !!acc.response && acc.rows.length >= acc.response.total;
  const failed = fresh && !!acc.failed;
  const request: CampaignsRequest | null =
    enabled && !exhausted && !failed && loadedPages < wanted
      ? { state: filters.state, owner: filters.owner, ...(q ? { q } : {}), sort: filters.sort, offset: loadedPages * PAGE, limit: PAGE }
      : null;
  const requestKey = request ? `${key}#${loadedPages}` : "";
  const page = useBaseCampaigns(request);

  // The query keeps its previous answer while the next one loads: an answer is taken for the request
  // only when it arrives after it, never in the render where the request itself changed.
  const seen = useRef<{ requestKey: string; data?: CampaignsResponse; error?: string }>({ requestKey });
  useEffect(() => {
    const prev = seen.current;
    seen.current = { requestKey, data: page.data, error: page.error };
    if (!requestKey || prev.requestKey !== requestKey) return;
    if (page.data && page.data !== prev.data) {
      const data = page.data;
      const n = loadedPages;
      setAcc((a) => {
        if (n === 0) return { key, rows: data.rows, response: data, pages: 1 };
        if (a.key !== key || a.pages !== n) return a;
        return { key, rows: [...a.rows, ...data.rows], response: data, pages: n + 1 };
      });
    } else if (page.error && page.error !== prev.error) {
      // Never an error on screen: the table goes on with what it has (the store, the pages loaded).
      setAcc((a) => (a.key === key ? { ...a, failed: true } : { key, rows: [], pages: 0, failed: true }));
    }
  });

  // The subtitle counts the owner's campaigns whatever the search: a one-row request.
  const summaryKey = enabled ? filters.owner : "";
  const summaryQuery = useBaseCampaigns(enabled ? { state: "all", owner: filters.owner, limit: 1 } : null);
  const [summaryAcc, setSummaryAcc] = useState<{ owner: string; counts: CampaignsResponse["counts"] }>();
  const summarySeen = useRef<{ key: string; data?: CampaignsResponse }>({ key: summaryKey });
  useEffect(() => {
    const prev = summarySeen.current;
    summarySeen.current = { key: summaryKey, data: summaryQuery.data };
    if (!summaryKey || prev.key !== summaryKey || !summaryQuery.data || summaryQuery.data === prev.data) return;
    setSummaryAcc({ owner: summaryKey, counts: summaryQuery.data.counts });
  });

  // ---------- The store ----------
  const opened = useMemo(() => {
    const m = new Map<string, Campaign>();
    for (const c of campaigns) if (c.baseId) m.set(c.baseId, c);
    return m;
  }, [campaigns]);
  const loadedById = useMemo(() => new Map(acc.rows.map((r) => [r.id, r])), [acc.rows]);

  useEffect(() => {
    pruneMemo(campaigns);
  }, [campaigns]);
  useEffect(() => {
    rememberBaseRows(acc.rows, new Set(opened.keys()));
  }, [acc.rows, opened]);

  // The first page failed: the store alone, as without the base.
  const withBase = enabled && !(failed && acc.pages === 0);
  const fetching = request !== null;

  return useMemo((): CampaignList => {
    // Campaigns of the base opened here: shown as the store has them once they differ from the base.
    const diverged = new Set<string>();
    const localRows: CampaignRow[] = [];
    const replaced: CampaignRow[] = [];
    for (const c of campaigns) {
      if (!c.baseId) {
        localRows.push(storeRowOf(c, pipeline, now, undefined));
        continue;
      }
      const known = loadedById.get(c.baseId) ?? knownBaseRow(c.baseId);
      if (!withBase) localRows.push(storeRowOf(c, pipeline, now, known));
      else if (known && known.status !== c.status) {
        localRows.push(storeRowOf(c, pipeline, now, known));
        diverged.add(c.baseId);
        replaced.push(baseRowOf(known, c));
      }
    }

    const summaryLocal = tally(localRows, { state: "all", owner: filters.owner }, []);
    const listLocal = tally(localRows, filters, tokens);
    const local = localRows.filter((r) => rowMatches(r, filters, tokens)).sort(cmp);

    // ---------- The store alone ----------
    if (!withBase) {
      const loading = status === undefined;
      const visible = local.slice(0, wanted * PAGE);
      return {
        loading,
        withBase: false,
        live: visible.filter((r) => r.live),
        closed: visible.filter((r) => !r.live),
        ...(loading ? {} : { counts: listLocal, summary: summaryLocal }),
        total: local.length,
        shown: visible.length,
        hasMore: local.length > visible.length,
        fetching: false,
        empty: !loading && campaigns.length === 0,
        stale: false,
      };
    }

    // ---------- The store and the base ----------
    const response = acc.response;
    if (!response) {
      return { loading: true, withBase: true, live: [], closed: [], total: 0, shown: 0, hasMore: false, fetching, empty: false, stale: false };
    }
    // The base counted the diverged campaigns as it has them: the store's view replaces them.
    const fromBase = (c: Counts, f: Pick<ListFilters, "state" | "owner">, t: string[]) => addCounts(c, tally(replaced, f, t), -1);
    const counts = addCounts(fromBase(countsOf(response.counts), filters, tokens), listLocal);
    const summaryBase = fresh && !q ? response.counts : summaryAcc?.owner === filters.owner ? summaryAcc.counts : undefined;
    const summary = summaryBase ? addCounts(fromBase(countsOf(summaryBase), { state: "all", owner: filters.owner }, []), summaryLocal) : undefined;

    // Rows of the previous filters, while the next ones are on their way, are narrowed here.
    const baseShown = acc.rows
      .filter((r) => !diverged.has(r.id))
      .map((r) => baseRowOf(r, opened.get(r.id)))
      .filter((r) => fresh || rowMatches(r, filters, tokens));
    // The base sends « En cours » first, then « Terminées ».
    const liveInBase = filters.state === "closed" ? 0 : response.counts.live;
    const liveDone = !fresh || failed || acc.rows.length >= liveInBase;
    const allDone = !fresh || failed || exhausted;

    const live = merge(
      baseShown.filter((r) => r.live),
      local.filter((r) => r.live),
      cmp,
      liveDone,
    );
    const closed = liveDone ? merge(baseShown.filter((r) => !r.live), local.filter((r) => !r.live), cmp, allDone) : [];
    return {
      loading: false,
      withBase: true,
      live,
      closed,
      counts,
      summary,
      total: filters.state === "live" ? counts.live : filters.state === "closed" ? counts.closed : counts.all,
      shown: live.length + closed.length,
      hasMore: fresh && !allDone,
      fetching,
      empty: !!summary && summary.all === 0 && filters.owner === "all",
      stale: !fresh,
    };
  }, [campaigns, pipeline, now, withBase, status, acc, fresh, failed, exhausted, loadedById, opened, filters, tokens, cmp, q, wanted, summaryAcc, fetching]);
}
