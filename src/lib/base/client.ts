import { useEffect, useRef, useState } from "react";
import { extendSkills } from "../transverse/search";
import type { BaseFacets, BaseStatus, ProfileDetail, SearchRequest, SearchResponse, Stats, StatsPeriod } from "./types";

// Client of /api/base (server/base.ts). The base only exists where the dev or preview server
// runs with data/speedway.db: anywhere else (static deploy, no file), every hook reports the base
// as unavailable and the screens keep their demo data.

const API = "/api/base";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init);
  // A static host answers index.html: not the base.
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) throw new Error(`${res.status}`);
  return (await res.json()) as T;
}

// ---------- Status (once per page load) ----------
let statusPromise: Promise<BaseStatus | null> | undefined;
let statusValue: BaseStatus | null | undefined;
let vocabulary = 0;

function loadStatus(): Promise<BaseStatus | null> {
  statusPromise ??= call<BaseStatus>("/etat")
    .then((s) => {
      vocabulary = extendSkills(s.skills);
      return s;
    })
    .catch(() => null)
    .then((s) => (statusValue = s));
  return statusPromise;
}

/**
 * `status`: undefined while asking, null without base. `vocabulary` changes once the skills of the
 * base are known to the search (recompute what `understand` read).
 */
export function useBaseStatus(): { status: BaseStatus | null | undefined; vocabulary: number } {
  const [state, setState] = useState({ status: statusValue, vocabulary });
  useEffect(() => {
    if (statusValue !== undefined) return;
    let alive = true;
    loadStatus().then((status) => alive && setState({ status, vocabulary }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

// ---------- Queries ----------
export interface Query<T> {
  data?: T;
  loading: boolean;
  error?: string;
}

const cache = new Map<string, unknown>();

/** Fetches `key` (null = nothing to fetch), keeps the previous data while the next one loads. */
function useQuery<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>, delay = 0): Query<T> {
  const [state, setState] = useState<Query<T>>(() => ({ data: key ? (cache.get(key) as T | undefined) : undefined, loading: false }));
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!key) {
      setState({ loading: false });
      return;
    }
    const known = cache.get(key) as T | undefined;
    if (known) {
      setState({ data: known, loading: false });
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ data: s.data, loading: true }));
    const t = setTimeout(() => {
      fetcherRef
        .current(ctrl.signal)
        .then((data) => {
          if (cache.size > 200) cache.clear();
          cache.set(key, data);
          setState({ data, loading: false });
        })
        .catch((e: Error) => {
          if (!ctrl.signal.aborted) setState({ loading: false, error: e.message });
        });
    }, delay);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key, delay]);
  return state;
}

export function useBaseFacets(enabled: boolean): Query<BaseFacets> {
  return useQuery(enabled ? "facettes" : null, (signal) => call<BaseFacets>("/facettes", { signal }));
}

/** 15 · the search of the base, with the screen's criteria and filters (null = no base). */
export function useBaseSearch(request: SearchRequest | null): Query<SearchResponse> {
  const key = request ? `profils:${JSON.stringify(request)}` : null;
  return useQuery(
    key,
    (signal) =>
      call<SearchResponse>("/profils", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal,
      }),
    120,
  );
}

export function useBaseProfile(id: string | undefined, enabled: boolean): Query<ProfileDetail> {
  return useQuery(enabled && id ? `profil:${id}` : null, (signal) => call<ProfileDetail>(`/profils/${encodeURIComponent(id ?? "")}`, { signal }));
}

export function useBaseStats(query: { period: StatsPeriod; team: string; campaign: string } | null): Query<Stats> {
  const params = query ? new URLSearchParams({ periode: query.period, equipe: query.team, campagne: query.campaign }).toString() : null;
  return useQuery(params ? `stats:${params}` : null, (signal) => call<Stats>(`/statistiques?${params}`, { signal }));
}
