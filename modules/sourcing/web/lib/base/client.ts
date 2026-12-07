import { useEffect, useRef, useState } from "react";
import { extendSkills } from "../../../domaine/transverse/search";
import { useHiddenBase } from "../../../../../packages/socle/web/data/deletedCampaigns";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import type {
  BaseCampaignDetail,
  BaseClient,
  BaseFacets,
  BaseStatus,
  CampaignsRequest,
  CampaignsResponse,
  ConsultantsRequest,
  ConsultantsResponse,
  CountRequest,
  FiltersRequest,
  FiltersResponse,
  CountResponse,
  ProfileDetail,
  SearchRequest,
  SearchResponse,
  Stats,
  StatsPeriod,
} from "../../../domaine/base/types";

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

// ---------- Speedway ----------

/** 01·0, 01, 01b, 01e: profiles of the base matching the target profiles of a need. */
export function useBaseCount(request: CountRequest | null): Query<CountResponse> {
  const key = request ? `compter:${JSON.stringify(request)}` : null;
  return useQuery(
    key,
    (signal) =>
      call<CountResponse>("/compter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal,
      }),
    150,
  );
}

/** 03b « Affiner la recherche »: what each filter of a launched campaign removes in the base. */
export function useBaseFilters(request: FiltersRequest | null): Query<FiltersResponse> {
  const key = request ? `filtres:${JSON.stringify(request)}` : null;
  return useQuery(
    key,
    (signal) =>
      call<FiltersResponse>("/filtres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal,
      }),
    150,
  );
}

/** 01e « D’abord chez Diametral ». */
export function useBaseConsultants(request: ConsultantsRequest | null): Query<ConsultantsResponse> {
  const params = request
    ? new URLSearchParams({
        ...(request.skills?.length ? { competences: request.skills.join(",") } : {}),
        ...(request.roles?.length ? { metiers: request.roles.join(",") } : {}),
        ...(request.availableBy ? { disponible_avant: String(request.availableBy) } : {}),
        ...(request.limit ? { limite: String(request.limit) } : {}),
      }).toString()
    : null;
  return useQuery(params !== null ? `consultants:${params}` : null, (signal) => call<ConsultantsResponse>(`/consultants?${params}`, { signal }));
}

/** 00b « Toute l’équipe » and « Les miennes », with the base; campaigns deleted here are left out. */
export function useBaseCampaigns(request: CampaignsRequest | null): Query<CampaignsResponse> {
  const hidden = useHiddenBase();
  const params = request
    ? new URLSearchParams({
        etat: request.state,
        responsable: request.owner,
        ...(request.q ? { q: request.q } : {}),
        ...(request.sort ? { tri: request.sort } : {}),
        ...(request.offset ? { decalage: String(request.offset) } : {}),
        ...(hidden.length ? { masquees: hidden.join(",") } : {}),
        ...(request.limit ? { limite: String(request.limit) } : {}),
      }).toString()
    : null;
  return useQuery(params !== null ? `campagnes:${params}` : null, (signal) => call<CampaignsResponse>(`/campagnes?${params}`, { signal }), 120);
}

/** 00b: a campaign of the team, shaped for the store; the caller adds it (`importCampaign`) and opens it. */
export async function loadBaseCampaign(id: string): Promise<Campaign> {
  const { campaign } = await loadBaseCampaignDetail(id);
  return campaign;
}

/** The same, with who leads it and the profile of the base behind each candidate. */
export function loadBaseCampaignDetail(id: string): Promise<BaseCampaignDetail> {
  return call<BaseCampaignDetail>(`/campagnes/${encodeURIComponent(id)}`);
}

/** 01c « Ce que l’on sait déjà du client ». */
export function useBaseClient(name: string | null): Query<BaseClient> {
  return useQuery(name ? `client:${name}` : null, (signal) => call<BaseClient>(`/clients?${new URLSearchParams({ nom: name ?? "" })}`, { signal }));
}
