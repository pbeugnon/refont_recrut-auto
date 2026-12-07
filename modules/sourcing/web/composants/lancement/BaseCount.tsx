import { Link } from "react-router-dom";
import { inBaseFor, type Need, type TargetProfile } from "../../../../scoping/domaine/data/need";
import { CURRENT_USER } from "../../../../../packages/socle/domaine/data/user";
import type { NeedCounts } from "../../lib/base/needCounts";
import { formatNumber } from "../../../../../packages/socle/domaine/transverse/text";

// 01b « Avant de lancer · dans votre base »: the profiles of the base matching the checked targets
// (big live number), who among them is already known, one bar per target, LinkedIn next, and the
// two actions. Every figure comes from useNeedCounts, as on 01, 01·0 and 01e.

/** A figure of the count, or a placeholder while the first count is on its way. */
export function CountFigure({ value, pending }: { value: number; pending: boolean }) {
  if (pending) return <span aria-hidden="true" className="skeleton lq-skel" />;
  return <>{formatNumber(value)}</>;
}

/** Profiles of the base for a target, as counted (the need's estimate if the count does not name it). */
export function targetCount(counts: NeedCounts, target: TargetProfile, need: Need): number {
  return counts.perTarget[target.id] ?? inBaseFor(target, need);
}

/** « dont 9 déjà en contact avec Diametral et 4 dans À reprendre ». */
function knownLine(inContact: number | undefined, toResume: number | undefined): string | undefined {
  const contact = inContact ? `${formatNumber(inContact)} déjà en contact avec ${CURRENT_USER.organization}` : "";
  const resume = toResume ? `${formatNumber(toResume)} dans À reprendre` : "";
  if (!contact && !resume) return undefined;
  return `dont ${[contact, resume].filter(Boolean).join(" et ")}`;
}

interface Props {
  need: Need;
  targets: TargetProfile[];
  counts: NeedCounts;
  /** The first count is on its way: figures are not shown yet. */
  pending: boolean;
  linkedin: number;
  backTo: string;
  onLaunch: () => void;
}

export function BaseCount({ need, targets, counts, pending, linkedin, backTo, onLaunch }: Props) {
  const perTarget = targets.map((t) => targetCount(counts, t, need));
  const max = Math.max(0, ...perTarget);
  const known = pending ? undefined : knownLine(counts.inContact, counts.toResume);
  const n = targets.length;

  return (
    <section aria-labelledby="lq-cnt-t" aria-busy={pending || counts.loading} className="lq-count">
      <div className="lq-count__main">
        <span id="lq-cnt-t" className="lq-label">
          Avant de lancer · dans votre base
        </span>
        <span className="lq-count__big" aria-live="polite" aria-atomic="true">
          <b className="lq-count__n">
            <CountFigure value={counts.total} pending={pending} />
          </b>
          <span className="lq-count__words">
            {counts.total > 1 || pending ? (
              <>
                profils correspondent
                <br />
                déjà à cette mission
              </>
            ) : (
              <>
                profil correspond
                <br />
                déjà à cette mission
              </>
            )}
          </span>
        </span>
        {known && <span className="lq-note">{known}</span>}
      </div>

      <div className="lq-count__detail">
        <ul className="lq-bars" aria-label="Profils en base, par profil cible">
          {targets.map((t, i) => {
            const value = perTarget[i];
            const width = !pending && max > 0 ? `${Math.round((value / max) * 100)}%` : "0%";
            return (
              <li key={t.id} className="lq-bar">
                <span className="lq-bar__label">{t.title}</span>
                <span className="lq-bar__track" aria-hidden="true">
                  <span className="lq-bar__fill" style={{ width }} title={pending ? undefined : `${t.title} : ${value} profil${value > 1 ? "s" : ""} en base`} />
                </span>
                <b className="lq-bar__n">
                  <CountFigure value={value} pending={pending} />
                </b>
              </li>
            );
          })}
        </ul>
        {linkedin > 0 && !pending && <span className="lq-note lq-bars__next">Puis environ {formatNumber(linkedin)} profils à analyser sur LinkedIn · compté à l’instant</span>}
      </div>

      <div className="lq-actions">
        <button type="button" className="btn btn--primary" onClick={onLaunch}>
          Lancer la recherche · {n} profil{n > 1 ? "s" : ""}
        </button>
        <Link to={backTo} className="btn btn--secondary">
          Revenir à la conversation
        </Link>
      </div>
    </section>
  );
}
