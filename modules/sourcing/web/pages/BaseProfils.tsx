import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { IconExternal, IconRemove, IconSearch } from "../../../../packages/socle/web/composants/Icons";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { FilterMenu, MenuButton } from "../../../../packages/socle/web/composants/transverse/Menus";
import { CANDIDATE_STATUS_LABEL } from "../../../../packages/socle/domaine/data/campaign";
import { stageOf, usePipeline, type PipelineState } from "../../../../packages/socle/web/data/pipeline";
import { poolProfiles } from "../../domaine/data/pool";
import { newId, useStore } from "../../../../packages/socle/web/data/store";
import type { Candidate } from "../../../../packages/socle/domaine/data/types";
import { useBaseFacets, useBaseSearch, useBaseStatus } from "../lib/base/client";
import { membershipText, relationText } from "../../domaine/base/labels";
import type { FacetOption, SearchRequest } from "../../domaine/base/types";
import { initials } from "../../../scoring/contrat";
import {
  NO_FILTERS,
  SENIORITY_BUCKETS,
  SITUATION_LABEL,
  buildEntries,
  campaignFromSearch,
  search,
  situationOf,
  situationText,
  understand,
  type BaseEntry,
  type CriterionKey,
  type Filters,
  type Hits,
  type Membership,
  type Result,
  type Situation,
} from "../../domaine/transverse/search";
import { dayMonthOrdinal, formatNumber, highlight, plural } from "../../../../packages/socle/domaine/transverse/text";
import { deName } from "../../../../packages/socle/domaine/beta/format";

// 15 · Base de profils. Every profile known to Speedway: the candidates of every campaign of the
// store, then the profiles of the Speedway base (data/speedway.db, 36 000 profiles, searched by
// /api/base with this screen's own matching) or, without the base, the pool (data/pool.ts).
// Natural-language search, understood criteria as removable chips (like the portrait), filters on
// the fields of the brief only: never the school (Diplôme sensible). `?q=` prefills the search;
// `?focus=1` focuses the input (⌘K).

const EXAMPLES = ["head of data à Lyon qui connaît Snowflake", "contrôleur de gestion à Paris, consolidation IFRS", "product owner à Nantes, méthodes agiles"];

/** Simulated reading time of the assistant before the criteria appear. */
const READING_MS = 450;

/** Profiles of the base shown at once, then « Afficher plus », up to what the API sends (500). */
const PAGE = 60;
const MAX_SHOWN = 500;

/** Same order as `search`: relevance, then the most recently read. */
function byRelevance(a: Result, b: Result): number {
  return b.score - a.score || b.entry.readOn - a.entry.readOn || a.entry.candidate.name.localeCompare(b.entry.candidate.name, "fr");
}

/** Filter options of the base plus those of the campaigns of the store. */
function mergeOptions(server: FacetOption[], local: Map<string, number>, keepOrder = false): FacetOption[] {
  const out = server.map((o) => ({ ...o, count: o.count + (local.get(o.value) ?? 0) }));
  for (const [value, count] of local) if (!out.some((o) => o.value === value)) out.push({ value, label: value, count });
  return keepOrder ? out : out.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

function Hl({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {highlight(text, terms).map((p, i) =>
        p.hit ? (
          <mark key={i} className="bp-hl">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** Where a campaign candidate stands, in words (« à approcher », « entretien 1 prévu »…). */
function stageText(pipeline: PipelineState, m: Membership): string {
  const x = m.candidate;
  if (x.removedAt) return "retiré·e du projet";
  if (x.outAtVersion !== undefined) return "sous le seuil depuis l’affinage";
  const stage = stageOf(pipeline, x.id);
  switch (stage.kind) {
    case "slots":
      return "créneaux proposés";
    case "interview":
      return `entretien ${stage.interview.n} prévu`;
    case "decision":
      return `entretien ${stage.interview.n} · décision à prendre`;
    case "aside":
      return "mis·e de côté";
    case "offer":
      return "offre en cours";
    case "hired":
      return "embauché·e";
    case "ended":
      return "parcours terminé";
  }
  if (x.score === "C") return "écarté·e";
  return CANDIDATE_STATUS_LABEL[x.status].toLowerCase();
}

function profileHref(e: BaseEntry): string {
  const m = e.memberships[0];
  return m ? `/campagnes/${m.campaign.id}/candidats/${m.candidate.id}` : `/profils/${e.candidate.id}`;
}

/** A valid id for aria-activedescendant (entry keys contain spaces). */
function optionId(e: BaseEntry): string {
  return `bp-opt-${e.candidate.id.replace(/[^\w-]/g, "_")}`;
}

function shownSkills(e: BaseEntry, hits: Hits): string[] {
  const matched = e.skills.filter((s) => hits.skills.includes(s));
  return [...matched, ...e.skills.filter((s) => !matched.includes(s))].slice(0, 2);
}

function languagesText(e: BaseEntry): string {
  return e.languages
    .map((l) => {
      if (/maternelle/.test(l.level)) return l.name;
      if (/^(courant|professionnel|notions)$/.test(l.level)) return `${l.name} ${l.level}`;
      return `${l.name} (${l.level})`;
    })
    .join(" · ");
}

function countBy<T>(entries: BaseEntry[], key: (e: BaseEntry) => T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const e of entries) for (const k of key(e)) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

// ---------- Preview ----------
function Preview({ result, onAdded }: { result: Result; onAdded: (campaignId: string, candidateId: string, title: string) => void }) {
  const { campaigns, dispatch } = useStore();
  const { pipeline } = usePipeline();
  const e = result.entry;
  const x = e.candidate;
  const targets = campaigns.filter((c) => c.status === "active" || c.status === "searching");
  const inCampaign = (id: string) => e.memberships.some((m) => m.campaign.id === id && !m.candidate.removedAt);

  // TODO(Q21): does a profile added by hand go through the A Player scoring (only A Players are
  // visible in a campaign)? For now it keeps the match it had and lands « À approcher ».
  const add = (campaignId: string) => {
    const candidate: Candidate = {
      id: newId("cand"),
      name: x.name,
      role: x.role,
      company: x.company,
      location: x.location,
      years: x.years,
      why: x.why,
      match: x.match,
      status: "to_approach",
    };
    dispatch({ type: "addCandidate", campaignId, candidate });
    const c = campaigns.find((y) => y.id === campaignId);
    onAdded(campaignId, candidate.id, displayTitle(c?.title) ?? "Sans titre");
  };

  const situation = situationOf(e);
  return (
    <aside className="bp-preview" aria-label={`Aperçu du profil ${deName(x.name)}`}>
      <div className="bp-preview__id">
        <span aria-hidden="true" className="bp-avatar bp-avatar--64">
          {initials(x.name)}
        </span>
        <div className="bp-preview__who">
          <h2 className="t-section">{x.name}</h2>
          <span>
            {x.role} chez {x.company}
          </span>
          <span className="t-note muted">
            {[x.location ?? "Lieu non renseigné", `${x.years} ${plural(x.years, "an")} d’expérience`, `profil lu le ${dayMonthOrdinal(e.readOn)}`].join(" · ")}
          </span>
        </div>
      </div>

      <div className="bp-preview__actions">
        <MenuButton
          className="btn btn--primary btn--small"
          menuLabel="Projets actifs"
          label={
            <>
              Ajouter à un projet <span aria-hidden="true">▾</span>
            </>
          }
          items={
            targets.length
              ? targets.map((c) => ({
                  key: c.id,
                  label: displayTitle(c.title) ?? "Sans titre",
                  hint: inCampaign(c.id) ? "Déjà dans le projet" : c.status === "searching" ? "Recherche en cours" : undefined,
                  disabled: inCampaign(c.id),
                  onSelect: () => add(c.id),
                }))
              : [{ key: "none", label: "Aucun projet actif", disabled: true, onSelect: () => {} }]
          }
        />
        <Link to={profileHref(e)} className="btn btn--secondary btn--small">
          Ouvrir le profil complet
        </Link>
        <a href="https://www.linkedin.com/" target="_blank" rel="noreferrer" className="bp-linkedin">
          LinkedIn <IconExternal />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      </div>

      <div className="bp-box">
        <span className="bp-box__label">DANS SPEEDWAY</span>
        {e.memberships.map((m) => (
          <span key={`${m.campaign.id}-${m.candidate.id}`}>
            <Link to={`/campagnes/${m.campaign.id}/candidats`} className="bp-box__campaign">
              {displayTitle(m.campaign.title) ?? "Sans titre"}
            </Link>{" "}
            · A Player {m.candidate.match} % · {stageText(pipeline, m)}
          </span>
        ))}
        {e.base?.memberships?.map((m) => (
          <span key={m.campaignId}>
            <span className="bp-box__campaign">{m.campaignName}</span> · {membershipText(m)}
          </span>
        ))}
        {e.base?.relation && <span>{relationText(e.base.relation)}</span>}
        {situation !== "campaign" && !e.base?.memberships?.length && <span>{SITUATION_LABEL[situation]}</span>}
      </div>

      {e.experiences.length > 0 && (
        <section className="bp-sec" aria-labelledby="bp-exp">
          <h3 id="bp-exp" className="h-sub">
            Expérience
          </h3>
          {e.experiences.map((r, i) => (
            <div key={i} className="bp-exp">
              <b>{r.title}</b>
              <span className="t-note muted">
                {r.company} · {r.period}
              </span>
            </div>
          ))}
        </section>
      )}

      {e.skills.length > 0 && (
        <section className="bp-sec" aria-labelledby="bp-skills">
          <h3 id="bp-skills" className="h-sub">
            Compétences et technologies
          </h3>
          <ul className="bp-tags">
            {e.skills.map((s) => {
              const ok = result.hits.skills.includes(s);
              return (
                <li key={s} className={ok ? "bp-tag bp-tag--ok" : "bp-tag"}>
                  {s}
                  {ok && <span className="sr-only"> (correspond à la recherche)</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="bp-sec" aria-labelledby="bp-lang">
        <h3 id="bp-lang" className="h-sub">
          Langues
        </h3>
        <span className="t-note muted">{languagesText(e)}</span>
      </section>
    </aside>
  );
}

// ---------- Page ----------
export function BaseProfils() {
  const { campaigns, dispatch } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const focus = params.get("focus");

  const [draft, setDraft] = useState(q);
  const [applied, setApplied] = useState(q);
  const [reading, setReading] = useState(false);
  const [removed, setRemoved] = useState<CriterionKey[]>([]);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [selectedKey, setSelectedKey] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // A new search (typed, or `?q=` from elsewhere): the assistant reads it, then the criteria appear.
  useEffect(() => {
    setDraft(q);
    if (!q.trim()) {
      setApplied("");
      setReading(false);
      setRemoved([]);
      return;
    }
    setReading(true);
    const t = setTimeout(() => {
      setApplied(q);
      setRemoved([]);
      setReading(false);
    }, READING_MS);
    return () => clearTimeout(t);
  }, [q]);

  // ⌘K lands here with `?focus=1`: focus the search, then drop the parameter so it works again.
  useEffect(() => {
    if (focus !== "1") return;
    input.current?.focus();
    input.current?.select();
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("focus");
        return next;
      },
      { replace: true },
    );
  }, [focus, setParams]);

  // « base »: the Speedway base answers; « demo »: no base, the pool of the demo; « loading »: asking.
  const { status, vocabulary } = useBaseStatus();
  const mode = status === undefined ? "loading" : status ? "base" : "demo";

  const entries = useMemo(() => buildEntries(campaigns, mode === "demo" ? poolProfiles() : []), [campaigns, mode]);
  // `vocabulary`: the skills of the base are understood once it has answered.
  const understood = useMemo(() => understand(applied), [applied, vocabulary]);
  const criteria = useMemo(() => understood.filter((c) => !removed.includes(c.key)), [understood, removed]);
  // Nothing understood (a name, a company…): the words are looked for as typed.
  const freeText = understood.length === 0 ? applied : "";
  const localResults = useMemo(() => search(entries, criteria, filters, freeText), [entries, criteria, filters, freeText]);

  // The base: the same search, run by the server on its 36 000 profiles, one page at a time.
  const signature = JSON.stringify([criteria, filters, freeText]);
  const [paging, setPaging] = useState({ signature, limit: PAGE });
  const limit = paging.signature === signature ? paging.limit : PAGE;
  const request = useMemo<SearchRequest | null>(
    () => (mode === "base" ? { criteria, filters, freeText, limit, exclude: entries.map((e) => e.key) } : null),
    [mode, criteria, filters, freeText, limit, entries],
  );
  const remote = useBaseSearch(request);
  const results = useMemo(
    () => (mode === "base" ? [...localResults, ...(remote.data?.results ?? [])].sort(byRelevance) : localResults),
    [mode, localResults, remote.data],
  );
  const total = mode === "base" ? localResults.length + (remote.data?.total ?? 0) : results.length;
  const hidden = mode === "base" && remote.data ? remote.data.total - remote.data.results.length : 0;
  const busy = reading || remote.loading || mode === "loading";
  // Until the base has answered once, the local count (campaigns of the store) would flash first.
  const counting = mode === "loading" || (mode === "base" && !remote.data && !remote.error);
  const hasSearch = criteria.length > 0 || freeText.trim().length > 0;
  const filtersOn = Object.values(filters).some((v) => v.length > 0);

  const selected = results.find((r) => r.entry.key === selectedKey) ?? results[0];

  // Filter options come from the base itself (and from the campaigns of the store).
  const facets = useBaseFacets(mode === "base");
  const options = useMemo(() => {
    const sorted = (m: Map<string, number>) =>
      [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([value, count]) => ({ value, label: value, count }));
    const situations = countBy(entries, (e) => [situationOf(e)]);
    const seniority = SENIORITY_BUCKETS.map((b) => ({ value: b.id, label: b.label, count: entries.filter((e) => b.test(e.candidate.years)).length }));
    const languages = countBy(entries, (e) => e.languages.map((l) => l.name).filter((n) => n !== "Français"));
    const sectors = countBy(entries, (e) => [e.sector]);
    const companies = countBy(entries, (e) => [e.candidate.company]);
    const server = mode === "base" ? facets.data : undefined;
    if (server) {
      return {
        seniority: mergeOptions(server.seniority, new Map(seniority.map((o) => [o.value, o.count])), true),
        languages: mergeOptions(server.languages, languages),
        sectors: mergeOptions(server.sectors, sectors),
        companies: mergeOptions(server.companies, companies),
        situation: mergeOptions(server.situation, situations as Map<string, number>, true),
      };
    }
    return {
      seniority,
      languages: sorted(languages),
      sectors: sorted(sectors),
      companies: sorted(companies),
      situation: (["campaign", "aside", "never"] as Situation[]).map((s) => ({ value: s, label: SITUATION_LABEL[s], count: situations.get(s) ?? 0 })),
    };
  }, [entries, mode, facets.data]);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const next = draft.trim();
    if (next === q) {
      // Same words: read again (the chips the recruiter removed come back).
      setRemoved([]);
      return;
    }
    setParams(next ? { q: next } : {});
  };

  const setFilter = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  const open = (r: Result) => navigate(profileHref(r.entry));

  const move = (delta: number) => {
    if (!results.length) return;
    const i = Math.max(0, results.findIndex((r) => r.entry.key === selected?.entry.key));
    const next = results[Math.min(results.length - 1, Math.max(0, i + delta))];
    setSelectedKey(next.entry.key);
    document.getElementById(optionId(next.entry))?.scrollIntoView({ block: "nearest" });
  };

  const onListKey = (ev: KeyboardEvent) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      move(1);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      move(-1);
    } else if (ev.key === "Home") {
      ev.preventDefault();
      move(-results.length);
    } else if (ev.key === "End") {
      ev.preventDefault();
      move(results.length);
    } else if (ev.key === "Enter" && selected) {
      ev.preventDefault();
      open(selected);
    }
  };

  const onRowClick = (r: Result) => {
    setSelectedKey(r.entry.key);
    // Small screens have no room for the preview: the row opens the full profile.
    if (window.matchMedia("(max-width: 900px)").matches) open(r);
  };

  const createCampaign = () => {
    const id = newId("c");
    const { title, fields, intro } = campaignFromSearch(criteria);
    dispatch({ type: "create", id, title, fields, intro });
    navigate(`/campagnes/${id}/cadrage`);
  };

  const onAdded = (campaignId: string, candidateId: string, title: string) => {
    toast({
      text: `${selected?.entry.candidate.name ?? "Le profil"} ajouté·e au projet ${title}.`,
      action: { label: "Ouvrir", onClick: () => navigate(`/campagnes/${campaignId}/candidats/${candidateId}`) },
    });
  };

  const looksLikeANeed = !reading && criteria.filter((c) => c.key !== "excludedCompanies").length >= 2;

  return (
    <AppShell mobileTitle="Base de profils">
      <div className="bp">
        <section className="bp-main" aria-label="Recherche dans la base">
          <header className="bp-head">
            <div className="bp-head__title">
              <h1 className="t-title">Base de profils</h1>
              <span className="t-note muted">Tous les profils connus de Speedway, tous projets confondus</span>
            </div>

            <form role="search" className="bp-search" onSubmit={submit}>
              <label htmlFor="bp-q" className="sr-only">
                Rechercher dans la base
              </label>
              <IconSearch />
              <input
                id="bp-q"
                ref={input}
                type="search"
                autoComplete="off"
                value={draft}
                placeholder="Décrivez qui vous cherchez, par exemple « head of data à Lyon qui connaît Snowflake »"
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="bp-search__btn">
                Rechercher
              </button>
            </form>

            {(reading || understood.length > 0 || applied) && (
              <div className="bp-understood" aria-live="polite">
                {reading ? (
                  <span className="t-note muted bp-reading">
                    L’assistant lit votre recherche
                    <span className="dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </span>
                ) : understood.length === 0 ? (
                  <span className="t-note muted">Je n’ai reconnu aucun critère : je cherche les mots tels quels dans les profils.</span>
                ) : (
                  <>
                    <span className="t-note muted">J’ai compris :</span>
                    {criteria.map((c) => (
                      <span key={c.key} className="bp-chip">
                        <b>{c.label}</b> {c.value}
                        <button type="button" aria-label={`Retirer le critère ${c.label.toLowerCase()}`} onClick={() => setRemoved((r) => [...r, c.key])}>
                          <IconRemove />
                        </button>
                      </span>
                    ))}
                    {removed.length > 0 && (
                      <button type="button" className="link-btn link-btn--muted" onClick={() => setRemoved([])}>
                        Rétablir {removed.length > 1 ? "les critères retirés" : "le critère retiré"}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="bp-filters">
              <div role="group" aria-label="Filtres" className="bp-filters__list">
                <FilterMenu label="Séniorité" options={options.seniority} selected={filters.seniority} onChange={(v) => setFilter("seniority", v)} />
                <FilterMenu label="Langues" options={options.languages} selected={filters.languages} onChange={(v) => setFilter("languages", v)} />
                <FilterMenu label="Secteurs" options={options.sectors} selected={filters.sectors} onChange={(v) => setFilter("sectors", v)} />
                <FilterMenu label="Entreprises" options={options.companies} selected={filters.companies} onChange={(v) => setFilter("companies", v)} />
                <FilterMenu
                  label="Déjà dans un projet"
                  options={options.situation}
                  selected={filters.situation}
                  onChange={(v) => setFilter("situation", v as Situation[])}
                />
                {filtersOn && (
                  <button type="button" className="link-btn link-btn--muted" onClick={() => setFilters(NO_FILTERS)}>
                    Effacer les filtres
                  </button>
                )}
              </div>
              <span className="t-note muted" role="status">
                <b className="ink">{counting ? "Comptage des profils…" : `${formatNumber(total)} ${plural(total, "profil")}`}</b>{" "}
                · {hasSearch ? "triés par pertinence" : "lus récemment en premier"}
              </span>
            </div>
          </header>

          <div className="bp-results" aria-busy={busy}>
            {!applied && !reading && (
              <div className="bp-empty">
                <p className="t-phrase" style={{ margin: 0 }}>
                  Décrivez la personne que vous cherchez, comme vous le diriez à un collègue.
                </p>
                <div className="bp-examples">
                  {EXAMPLES.map((ex) => (
                    <button key={ex} type="button" className="bp-example" onClick={() => setParams({ q: ex })}>
                      « {ex} »
                    </button>
                  ))}
                </div>
                <span className="t-note muted">En attendant, voici toute la base, des profils lus le plus récemment aux plus anciens.</span>
              </div>
            )}

            {results.length > 0 ? (
              <>
              <div
                ref={list}
                role="listbox"
                tabIndex={0}
                aria-label="Profils trouvés"
                aria-activedescendant={selected ? optionId(selected.entry) : undefined}
                className="bp-list"
                onKeyDown={onListKey}
              >
                {results.map((r) => {
                  const e = r.entry;
                  const x = e.candidate;
                  const skills = shownSkills(e, r.hits);
                  const isSel = r.entry.key === selected?.entry.key;
                  const sit = situationOf(e);
                  return (
                    <div
                      key={e.key}
                      id={optionId(e)}
                      role="option"
                      aria-selected={isSel}
                      className={`bp-row${isSel ? " is-selected" : ""}`}
                      onClick={() => onRowClick(r)}
                      onDoubleClick={() => open(r)}
                    >
                      <span aria-hidden="true" className="bp-avatar">
                        {initials(x.name)}
                      </span>
                      <span className="bp-row__main">
                        <b>{x.name}</b>
                        <span className="t-note muted">
                          <Hl text={x.role} terms={r.hits.role} /> · {r.hits.company ? <mark className="bp-hl">{x.company}</mark> : x.company}
                          {skills.length > 0 && (
                            <>
                              {" · "}
                              {skills.map((s, i) => (
                                <span key={s}>
                                  {i > 0 && ", "}
                                  {r.hits.skills.includes(s) ? <mark className="bp-hl">{s}</mark> : s}
                                </span>
                              ))}
                            </>
                          )}
                        </span>
                      </span>
                      <span className="t-note muted bp-row__where">
                        {x.location ? r.hits.location ? <mark className="bp-hl">{x.location}</mark> : x.location : "Lieu non renseigné"} ·{" "}
                        {r.hits.years ? <mark className="bp-hl">{x.years} {plural(x.years, "an")}</mark> : `${x.years} ${plural(x.years, "an")}`}
                      </span>
                      <span className={sit === "never" ? "t-note muted bp-row__never" : "bp-sit"}>{situationText(e)}</span>
                    </div>
                  );
                })}
              </div>
              {hidden > 0 && (
                <div className="bp-more">
                  {limit < MAX_SHOWN ? (
                    <button type="button" className="row-btn" disabled={remote.loading} onClick={() => setPaging({ signature, limit: limit + PAGE })}>
                      Afficher {Math.min(PAGE, hidden)} {plural(Math.min(PAGE, hidden), "profil")} de plus
                    </button>
                  ) : (
                    <span className="t-note muted">
                      {formatNumber(hidden)} autres profils : précisez la recherche ou ajoutez un filtre pour les voir.
                    </span>
                  )}
                  <span className="t-note muted">
                    {formatNumber(results.length)} sur {formatNumber(total)} affichés
                  </span>
                </div>
              )}
              </>
            ) : (
              !busy &&
              (applied || filtersOn) && (
                <div className="bp-none" role="status">
                  <p className="t-phrase" style={{ margin: 0 }}>
                    {hasSearch ? "Aucun profil de la base ne correspond à cette recherche." : "Aucun profil ne correspond à ces filtres."}
                  </p>
                  <span className="t-note muted">
                    {filtersOn ? "Effacez un filtre ou retirez un critère pour élargir la recherche." : "Retirez un critère ou élargissez la localisation."}
                  </span>
                  {filtersOn && (
                    <button type="button" className="row-btn" onClick={() => setFilters(NO_FILTERS)}>
                      Effacer les filtres
                    </button>
                  )}
                </div>
              )
            )}

            {looksLikeANeed && (
              <div className="bp-need">
                <span>Cette recherche ressemble à un besoin.</span>
                <button type="button" className="link-btn bp-need__cta" onClick={createCampaign}>
                  Créer un projet à partir de cette recherche
                </button>
              </div>
            )}
          </div>
        </section>

        {selected ? (
          <Preview key={selected.entry.key} result={selected} onAdded={onAdded} />
        ) : (
          <aside className="bp-preview bp-preview--empty" aria-label="Aperçu du profil">
            <span className="t-note muted">Sélectionnez un profil pour le voir ici.</span>
          </aside>
        )}
      </div>
    </AppShell>
  );
}
