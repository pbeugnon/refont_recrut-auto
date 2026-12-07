import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Avatar, CandidateStatusPill, NewTag } from "../../../../packages/socle/web/composants/campaign/bits";
import { CampaignLayout, useRefinePanel } from "../../../../packages/socle/web/composants/campaign/CampaignLayout";
import { GroupSendDialog } from "../../../hunting/web/composants/campaign/GroupSendDialog";
import { IconRemove, IconSearch } from "../../../../packages/socle/web/composants/Icons";
import { formatDay, outCandidates, removedCandidates, selectedCandidates, toApproach } from "../../../../packages/socle/domaine/data/campaign";
import { undoableVersion, useCampaign } from "../../../../packages/socle/web/data/store";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { useCandidateActions } from "../../../hunting/web/lib/actions";
import { pendingRefine, useRefine } from "../../../sourcing/web/lib/useRefine";
import { stageAction, stageLabel } from "../../../../packages/socle/web/composants/pipeline/stage";
import { stageOf, usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { PipelineStage } from "../../../../packages/socle/domaine/data/pipeline/types";

function where(x: Candidate) {
  return (
    <>
      {x.location ?? <i>lieu non renseigné</i>} · {x.years} ans
    </>
  );
}

function matchesQuery(x: Candidate, q: string) {
  if (!q) return true;
  const s = q.toLocaleLowerCase("fr");
  return [x.name, x.company, x.role].some((v) => v.toLocaleLowerCase("fr").includes(s));
}

/** Action of a row, by status and by where the candidate stands after porte 1. « R » triggers it. */
function rowAction(c: Campaign, x: Candidate, stage: PipelineStage): { label: string; to: string; kind: "primary" | "secondary" | "link" } | null {
  if (x.score === "C") return null;
  const next = stageAction(c.id, x, stage);
  if (next) return { ...next, kind: "secondary" };
  if (x.status === "replied") {
    const reading = x.conversation?.reading;
    if (reading?.status === "done" && reading.intent === "interested") return { label: "Proposer des créneaux", to: `/campagnes/${c.id}/creneaux/${x.id}`, kind: "secondary" };
    return { label: "Lire la réponse", to: `/campagnes/${c.id}/messages/${x.id}`, kind: "link" };
  }
  if (x.status === "sent") return { label: "Voir le message", to: `/campagnes/${c.id}/messages/${x.id}`, kind: "link" };
  if (x.status === "draft_ready") return { label: x.sendFailed ? "Réessayer l’envoi" : "Relire le brouillon", to: dossier(c, x), kind: "secondary" };
  return { label: "Rédiger l’approche", to: dossier(c, x), kind: "secondary" };
}

function dossier(c: Campaign, x: Candidate) {
  return `/campagnes/${c.id}/candidats/${x.id}`;
}

/** Status in words: the pipeline stage once there is one, the approach status before. */
function StatusCell({ x, stage, short }: { x: Candidate; stage: PipelineStage; short?: boolean }) {
  const label = x.score === "C" ? undefined : stageLabel(stage);
  if (!label) return <CandidateStatusPill x={x} short={short} />;
  const tone = stage.kind === "interview" || stage.kind === "offer" || stage.kind === "hired" ? "pill--replied" : stage.kind === "ended" ? "pill--c" : "pill--outline";
  return <span className={`pill ${tone}`}>{label}</span>;
}

// ---------- Preview of a refinement (03b): effect shown before anything is applied ----------
function RefinePreview({ campaign }: { campaign: Campaign }) {
  const pending = pendingRefine(campaign)!;
  const effect = pending.effect!;
  const rows = [
    ...effect.arrivals.map((x) => ({ x, match: x.match, before: undefined as number | undefined, effect: "new" as const })),
    ...selectedCandidates(campaign).map((x) => {
      const match = effect.matches[x.id] ?? x.match;
      const leaves = effect.leaving.includes(x.id);
      const kept = effect.keptApproached.includes(x.id);
      return { x, match, before: match !== x.match ? x.match : undefined, effect: leaves ? ("out" as const) : kept ? ("kept" as const) : ("stays" as const) };
    }),
  ].sort((a, b) => b.match - a.match);

  return (
    <>
      <div role="status" className="preview-banner">
        <b>Aperçu de la modification</b>
        <span className="t-note muted">
          <b className="ink">+{effect.arrivals.length}</b> A Players arrivent · <b className="ink">{effect.leaving.length}</b>{" "}
          {effect.leaving.length > 1 ? "passeraient" : "passerait"} sous 95 % · les profils déjà approchés restent
        </span>
      </div>
      <div className="cl__scroll">
        <div role="table" aria-label="Aperçu des A Players après modification" className="ctable ctable--preview">
          <div role="row" className="crow crow--head crow--preview">
            <span role="columnheader" />
            <span role="columnheader">Candidat</span>
            <span role="columnheader">Lieu · expérience</span>
            <span role="columnheader">Adéq.</span>
            <span role="columnheader">Effet</span>
          </div>
          {rows.map(({ x, match, before, effect: e }) => (
            <div role="row" key={x.id} className={e === "new" ? "crow crow--preview is-new" : "crow crow--preview"}>
              <Avatar name={x.name} />
              <span role="cell" className="crow__who">
                <b className={e === "out" ? "muted" : ""}>{x.name}</b>
                <span className="t-note muted">
                  {x.role} · {x.company}
                </span>
              </span>
              <span role="cell" className="t-note muted">
                {where(x)}
              </span>
              <span role="cell" className={e === "out" ? "crow__match muted" : "crow__match"}>
                {match} %{" "}
                {before !== undefined && (
                  <span className="t-note muted" style={{ fontWeight: 400 }}>
                    {match > before ? "↑" : "↓"} {before}
                  </span>
                )}
              </span>
              <span role="cell">
                {e === "new" && <NewTag />}
                {e === "stays" && <span className="pill pill--outline-soft">Reste</span>}
                {e === "kept" && <span className="pill pill--sent">Déjà approché·e · reste</span>}
                {e === "out" && <span className="pill pill--c">Sortirait de la liste</span>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ---------- Mobile row: swipe left to remove (annulable) ----------
function MobileRow({ c, x, stage, onRemove }: { c: Campaign; x: Candidate; stage: PipelineStage; onRemove: () => void }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const to = dossier(c, x);
  const navigate = useNavigate();
  const moved = useRef(false);

  const onDown = (e: PointerEvent) => {
    start.current = e.clientX;
    moved.current = false;
  };
  const onMove = (e: PointerEvent) => {
    if (start.current === null) return;
    const d = Math.min(0, e.clientX - start.current);
    if (Math.abs(d) > 6) moved.current = true;
    setDx(d);
  };
  const onUp = () => {
    if (dx < -90) onRemove();
    start.current = null;
    setDx(0);
  };

  return (
    <div className="mrow-wrap">
      {dx < 0 && (
        <span className="mrow-under" aria-hidden="true">
          Retirer
        </span>
      )}
      <a
        href={to}
        className="mrow"
        style={{ transform: `translateX(${dx}px)` }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={(e) => {
          e.preventDefault();
          if (!moved.current) navigate(to);
        }}
      >
        <span className="mrow__text">
          <b>
            {x.name} {x.isNew && <NewTag />}
          </b>
          <span className="t-note muted">
            {x.role} · {x.location ?? "lieu non renseigné"} · {x.years} ans
          </span>
        </span>
        <StatusCell x={x} stage={stage} short />
      </a>
    </div>
  );
}

function SelectedView({ campaign }: { campaign: Campaign }) {
  const { remove } = useCandidateActions(campaign);
  const { setOpen } = useRefinePanel();
  const { pipeline } = usePipeline();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [groupOpen, setGroupOpen] = useState(false);
  const rowsRef = useRef<(HTMLDivElement | null)[]>([]);

  const selected = selectedCandidates(campaign);
  const rows = useMemo(() => selected.filter((x) => matchesQuery(x, query)), [selected, query]);
  const pending = toApproach(campaign).length;
  const searching = campaign.status === "searching";

  const focusRow = (i: number) => {
    const next = Math.max(0, Math.min(rows.length - 1, i));
    setActive(next);
    rowsRef.current[next]?.focus();
  };

  // Discreet shortcuts: ↑↓ navigate, Entrée open the profile, R main action, Suppr remove.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>, x: Candidate, i: number) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusRow(i + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusRow(i - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      navigate(dossier(campaign, x));
    } else if (e.key === "r" || e.key === "R") {
      const a = rowAction(campaign, x, stageOf(pipeline, x.id));
      if (a) {
        e.preventDefault();
        navigate(a.to);
      }
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(x);
      requestAnimationFrame(() => focusRow(i));
    }
  };

  if (!searching && selected.length === 0) {
    return (
      <section className="empty-state">
        <p className="t-phrase empty-state__title">Aucun profil n’atteint 95 % pour ce portrait.</p>
        <p className="muted" style={{ margin: 0 }}>
          {campaign.eligible ?? 0} profils ont été lus. Le portrait est peut-être trop précis : relisez les éléments requis.
        </p>
        {/* Q8: the threshold cannot change here; only the portrait can. */}
        <button className="btn btn--primary btn--small" onClick={() => setOpen(true)}>
          Revoir le portrait
        </button>
      </section>
    );
  }

  return (
    <>
      <div className="cl__toolbar">
        <div role="group" aria-label="Affichage" className="segmented">
          <button aria-pressed="true">Sélectionnés · {selected.length}</button>
          <Link to={`/campagnes/${campaign.id}/candidats/retires`} className="segmented__link">
            Retirés · {removedCandidates(campaign).length}
          </Link>
        </div>
        <label className="searchbox">
          <IconSearch />
          <span className="sr-only">Rechercher un candidat</span>
          <input placeholder="Rechercher un nom, une entreprise" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <span style={{ flex: 1 }} />
        <span className="t-note muted cl__sort">
          Trier par <b className="ink">adéquation</b>
        </span>
        {pending > 0 && (
          <button className="btn btn--primary btn--small" onClick={() => setGroupOpen(true)}>
            Envoyer à tous <span className="btn__aside">· {pending} à approcher</span>
          </button>
        )}
      </div>

      {searching && campaign.search && (
        <section className="searching" aria-live="polite">
          <span className="t-phrase" style={{ fontFamily: "var(--font-display)", fontWeight: 700 }}>
            Je parcours le vivier
          </span>
          <div className="progress">
            <span style={{ width: `${(campaign.search.read / campaign.search.total) * 100}%` }} />
          </div>
          <span className="t-note muted">
            {campaign.search.read} profils lus sur {campaign.search.total} · {selected.length} A Player{selected.length > 1 ? "s" : ""} pour l’instant. Vous pouvez déjà
            rédiger une approche.
          </span>
        </section>
      )}

      <div className="cl__scroll">
        <div role="table" aria-label="A Players du projet" className="ctable">
          <div role="row" className="crow crow--head">
            <span role="columnheader" />
            <span role="columnheader">Candidat</span>
            <span role="columnheader">Lieu · expérience</span>
            <span role="columnheader">Pourquoi ce profil</span>
            <span role="columnheader">Adéq.</span>
            <span role="columnheader">Statut</span>
            <span role="columnheader" />
            <span role="columnheader" />
          </div>
          {rows.map((x, i) => {
            const stage = stageOf(pipeline, x.id);
            const a = rowAction(campaign, x, stage);
            const isActive = i === active;
            return (
              <div
                role="row"
                key={x.id}
                ref={(el) => (rowsRef.current[i] = el)}
                tabIndex={isActive ? 0 : -1}
                className={isActive ? "crow is-active" : "crow"}
                onFocus={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                onKeyDown={(e) => onKeyDown(e, x, i)}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest("a, button")) navigate(dossier(campaign, x));
                }}
                aria-label={`${x.name}, ${x.match} %`}
              >
                <Avatar name={x.name} />
                <span role="cell" className="crow__who">
                  <b>
                    <Link to={dossier(campaign, x)} tabIndex={-1} className="crow__name">
                      {x.name}
                    </Link>{" "}
                    {x.isNew && <NewTag />}
                  </b>
                  <span className="t-note muted">
                    {x.role} · {x.company}
                  </span>
                </span>
                <span role="cell" className="t-note muted">
                  {where(x)}
                </span>
                <span role="cell" className="t-note muted">
                  {x.why}
                </span>
                <span role="cell" className="crow__match">
                  {x.match} %
                </span>
                <span role="cell">
                  <StatusCell x={x} stage={stage} />
                </span>
                <span role="cell">
                  {a && (
                    <Link
                      to={a.to}
                      tabIndex={-1}
                      className={a.kind === "link" ? "row-btn row-btn--link" : isActive && a.kind === "secondary" ? "row-btn row-btn--primary" : "row-btn row-btn--secondary"}
                    >
                      {a.label}
                    </Link>
                  )}
                </span>
                <span role="cell">
                  <button className="row-x" aria-label={`Retirer ${x.name} du projet`} tabIndex={-1} onClick={() => remove(x)}>
                    <IconRemove />
                  </button>
                </span>
              </div>
            );
          })}
          {searching && (
            <div className="cand-skeleton" aria-hidden="true">
              <span className="skeleton" style={{ width: "70%" }} />
              <span className="skeleton" style={{ width: "55%" }} />
            </div>
          )}
          {rows.length === 0 && query && <p className="muted" style={{ padding: "16px" }}>Aucun A Player ne correspond à « {query} ».</p>}
        </div>
        <p className="t-note muted shortcuts" aria-hidden="true">
          Raccourcis : ↑ ↓ naviguer · Entrée ouvrir le profil · R action principale · Suppr retirer
        </p>

        <div className="mlist" role="list" aria-label="A Players du projet">
          {rows.map((x) => (
            <div role="listitem" key={x.id}>
              <MobileRow c={campaign} x={x} stage={stageOf(pipeline, x.id)} onRemove={() => remove(x)} />
            </div>
          ))}
          <p className="t-note muted" style={{ margin: 0, padding: 16 }}>
            Glisser une ligne vers la gauche pour retirer le profil (annulable).
          </p>
        </div>
      </div>

      {groupOpen && <GroupSendDialog campaign={campaign} onClose={() => setGroupOpen(false)} />}
    </>
  );
}

function RemovedView({ campaign }: { campaign: Campaign }) {
  const { restore } = useCandidateActions(campaign);
  const removed = removedCandidates(campaign);
  const out = outCandidates(campaign);
  const lastVersion = campaign.versions.at(-1);
  const { undo } = useRefine(campaign);
  const canUndo = !!undoableVersion(campaign);

  return (
    <>
      <div className="cl__toolbar">
        <div role="group" aria-label="Affichage" className="segmented">
          <Link to={`/campagnes/${campaign.id}/candidats`} className="segmented__link">
            Sélectionnés · {selectedCandidates(campaign).length}
          </Link>
          <button aria-pressed="true">Retirés · {removed.length}</button>
        </div>
        <span className="t-note muted">Profils que vous avez écartés de ce projet. Les réintégrer ne relance pas la recherche.</span>
      </div>
      <div className="cl__scroll">
        {removed.length === 0 ? (
          <p className="muted" style={{ padding: "8px 16px" }}>
            Aucun profil retiré. Un profil retiré se range ici ; vous pouvez le réintégrer à tout moment.
          </p>
        ) : (
          <div role="table" aria-label="Profils retirés" className="ctable ctable--removed">
            <div role="row" className="crow crow--head crow--removed">
              <span role="columnheader" />
              <span role="columnheader">Candidat</span>
              <span role="columnheader">Lieu · expérience</span>
              <span role="columnheader">Retiré</span>
              <span role="columnheader">Adéq.</span>
              <span role="columnheader" />
            </div>
            {removed.map((x) => (
              <div role="row" key={x.id} className="crow crow--removed">
                <Avatar name={x.name} />
                <span role="cell" className="crow__who">
                  <b>{x.name}</b>
                  <span className="t-note muted">
                    {x.role} · {x.company}
                  </span>
                </span>
                <span role="cell" className="t-note muted">
                  {where(x)}
                </span>
                <span role="cell" className="t-note muted">
                  Par vous, le {formatDay(x.removedAt!)}
                </span>
                <span role="cell" className="crow__match">
                  {x.match} %
                </span>
                <span role="cell">
                  <button className="row-btn row-btn--secondary" onClick={() => restore(x)}>
                    Réintégrer
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
        {out.length > 0 && lastVersion && (
          <div className="out-note">
            <span style={{ flex: 1, minWidth: 280 }}>
              <b>
                {out.length} profil{out.length > 1 ? "s sont sortis" : " est sorti"} après la modification du {formatDay(lastVersion.at)}.
              </b>{" "}
              <span className="t-note muted">
                {out.length > 1 ? "Ils ne sont plus des A Players" : "Il n’est plus un A Player"} pour ce portrait.{" "}
                {out.length > 1 ? "Ils reviendront" : "Il reviendra"} si la modification est annulée.
              </span>
            </span>
            {canUndo && (
              <button className="row-btn row-btn--secondary" onClick={undo}>
                Annuler la modification
              </button>
            )}
            <Link to={`/campagnes/${campaign.id}/parametres`} className="t-note" style={{ fontWeight: 600 }}>
              Voir l’historique du portrait
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

export function Candidats({ view = "selected" }: { view?: "selected" | "removed" }) {
  const { id } = useParams();
  const campaign = useCampaign(id);
  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status === "scoping") return <Navigate to={`/campagnes/${campaign.id}/cadrage`} replace />;
  const pending = pendingRefine(campaign);

  return (
    <CampaignLayout campaign={campaign} tab="candidats">
      {pending?.effect ? <RefinePreview campaign={campaign} /> : view === "removed" ? <RemovedView campaign={campaign} /> : <SelectedView campaign={campaign} />}
    </CampaignLayout>
  );
}

