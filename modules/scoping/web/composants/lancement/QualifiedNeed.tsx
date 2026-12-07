import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "../../../../../packages/socle/web/composants/AppShell";
import { useSavedLabel } from "../need/savedLabel";
import { checkedTargets, type Need, type TargetProfile } from "../../../domaine/data/need";
import { useSettings } from "../../../../../packages/socle/web/data/settings";
import { useStore } from "../../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { useNeedCounts } from "../../../../sourcing/web/lib/base/needCounts";
import { rememberLaunchPlan } from "../../../../sourcing/domaine/launch/plan";
import {
  cardOf,
  commonOf,
  commonText,
  conversationPath,
  evolutionOf,
  linkedinOf,
  needName,
  planBOf,
  qualifiedTitle,
  targetsLabel,
  tasksOf,
} from "../../../domaine/launch/qualified";
import { renderMarks } from "../../lib/marks";
import { formatNumber } from "../../../../../packages/socle/domaine/transverse/text";
import { BaseCount, CountFigure, targetCount } from "../../../../sourcing/web/composants/lancement/BaseCount";

// Speedway 01b · Le besoin qualifié (avant lancement).
// Reference: .reference/speedway/dc/03-01b-Le-besoin-qualifie-avant-lancement.dc.html
// The mission as it ended up after the challenge (tasks, how the need changed, what the target
// profiles share), one card per checked target, then what the base already holds and the launch.

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3 8h9.5M9 4.5 12.5 8 9 11.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Header({ campaign, name }: { campaign: Campaign; name: string }) {
  // The same time as on 01 for the same draft (« il y a 25 min » until something changes).
  const saved = useSavedLabel(campaign);
  return (
    <>
      <nav aria-label="Fil d’Ariane" className="breadcrumb">
        <Link to="/campagnes" className="lq-crumb">
          Projets
        </Link>
        <span aria-hidden="true" className="lq-crumb-sep">
          ›
        </span>
        <span aria-current="page">Nouveau projet · {name}</span>
      </nav>
      <span className="lq-spacer" />
      <span className="t-note muted lq-saved">{saved}</span>
    </>
  );
}

function TargetCard({ target, rank, need, count, pending }: { target: TargetProfile; rank: number; need: Need; count: number; pending: boolean }) {
  const card = cardOf(target, rank, need);
  return (
    <li className="lq-card">
      <div className="lq-card__top">
        <h3 className="lq-card__title">{target.title}</h3>
        <span className="lq-card__count">
          <b>
            <CountFigure value={count} pending={pending} />
          </b>{" "}
          en base
        </span>
      </div>
      <span className="lq-card__rank">{card.rankLabel}</span>
      <dl className="lq-card__facts">
        {card.experience && (
          <div className="lq-card__row">
            <dt className="lq-label">Expérience</dt>
            <dd>{renderMarks(card.experience)}</dd>
          </div>
        )}
        {card.mustKnow && (
          <div className="lq-card__row">
            <dt className="lq-label">Doit savoir</dt>
            <dd>{renderMarks(card.mustKnow)}</dd>
          </div>
        )}
        {card.caveat && (
          <div className="lq-card__row">
            <dt className="lq-label">{card.caveat.label}</dt>
            <dd>{renderMarks(card.caveat.text)}</dd>
          </div>
        )}
      </dl>
    </li>
  );
}

export function QualifiedNeed({ campaign, need }: { campaign: Campaign; need: Need }) {
  const { dispatch } = useStore();
  const navigate = useNavigate();
  useSettings(); // « déjà en contact avec Diametral »: the company name comes from Profil entreprise
  const counts = useNeedCounts(need);
  // The first count is on its way: no figure yet, rather than an estimate replaced a moment later.
  const pending = counts.loading && counts.source === "estimate";

  const name = needName(campaign);
  const targets = checkedTargets(need);
  const n = targets.length;
  const tasks = tasksOf(need);
  const evolution = evolutionOf(need);
  // Without any target checked there is no profile to expect anything from (the page asks to check one).
  const common = n > 0 ? commonOf(need) : [];
  const summary = need.summary?.trim() || need.headline?.trim();
  const backTo = conversationPath(campaign);
  const linkedin = linkedinOf(need, counts.linkedin);
  const planB = planBOf(need);

  const launch = () => {
    const base = counts.total;
    // Without any figure (nothing counted, no market size), the search reads a usual volume.
    const total = base + linkedin > 0 ? base + linkedin : 300 + Math.floor(Math.random() * 150);
    rememberLaunchPlan(campaign.id, { base: Math.min(base, total), linkedin, source: counts.source, at: Date.now() });
    // The store derives the 11 fields of the screens after launch from the need.
    dispatch({ type: "launch", campaignId: campaign.id, total });
    navigate(`/campagnes/${campaign.id}/candidats`);
  };

  const mission = tasks.length > 0 || evolution.length > 0;

  return (
    <AppShell mobileTitle={name} header={<Header campaign={campaign} name={name} />}>
      <main className="lq">
        <div className="lq__inner">
          <div className="lq-head">
            <span className="lq-kicker">{n ? "Besoin qualifié · prêt à lancer" : "Avant de lancer"}</span>
            <h1 className="lq-title">{n ? qualifiedTitle(campaign) : `${name} : aucun profil cible retenu`}</h1>
            {summary && <p className="lq-summary">{renderMarks(summary)}</p>}
          </div>

          {mission && (
            <div className={tasks.length > 0 && evolution.length > 0 ? "lq-cols" : "lq-cols lq-cols--one"}>
              {tasks.length > 0 && (
                <section aria-labelledby="lq-do-t">
                  <h2 id="lq-do-t" className="lq-h2">
                    Ce que la personne devra faire
                  </h2>
                  <ol className="lq-tasks">
                    {tasks.map((task, i) => (
                      <li key={i} className="lq-task">
                        <span aria-hidden="true" className="lq-task__n">
                          {i + 1}
                        </span>
                        <span>{renderMarks(task)}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {evolution.length > 0 && (
                <section aria-labelledby="lq-ch-t">
                  <h2 id="lq-ch-t" className="lq-h2">
                    Comment le besoin a évolué
                  </h2>
                  <ul className="lq-evo">
                    {evolution.map((step, i) => (
                      <li key={i} className="lq-evo__row">
                        <span>{renderMarks(step.from)}</span>
                        <span className="lq-evo__arrow">
                          <Arrow />
                          <span className="sr-only">devient</span>
                        </span>
                        <span>{renderMarks(step.to)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {common.length > 0 && (
            <section aria-labelledby="lq-cm-t" className="lq-common">
              <h2 id="lq-cm-t" className="lq-h2">
                {n > 1 ? `Commun aux ${n} profils` : "Attendu du profil"}
              </h2>
              <ul className="lq-chips">
                {common.map((point, i) => (
                  <li key={i} className={point.kind === "appreciated" ? "lq-chip lq-chip--plus" : point.kind === "toClarify" ? "lq-clarify" : "lq-chip"}>
                    {renderMarks(commonText(point))}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {n > 0 ? (
            <>
              <section aria-labelledby="lq-tg-t">
                <h2 id="lq-tg-t" className="sr-only">
                  {n > 1 ? `Les ${targetsLabel(n)}` : "Le profil cible"}
                </h2>
                <ul className="lq-cards">
                  {targets.map((t, i) => (
                    <TargetCard key={t.id} target={t} rank={i + 1} need={need} count={targetCount(counts, t, need)} pending={pending} />
                  ))}
                </ul>
              </section>

              <BaseCount need={need} targets={targets} counts={counts} pending={pending} linkedin={linkedin} backTo={backTo} onLaunch={launch} />

              <p className="lq-note lq-foot">
                {pending ? (
                  "La base est analysée en premier : ses profils sont classés dès le lancement."
                ) : counts.total > 1 ? (
                  <>La base est analysée en premier : ces {formatNumber(counts.total)} profils sont classés dès le lancement.</>
                ) : counts.total === 1 ? (
                  "La base est analysée en premier : ce profil est classé dès le lancement."
                ) : (
                  "La base est analysée en premier."
                )}
                {planB && !pending && (
                  <>
                    {" "}
                    Le plan B, {planB.title} ({formatNumber(targetCount(counts, planB, need))} en base), peut être ajouté plus tard sans relancer.
                  </>
                )}
              </p>
            </>
          ) : (
            <section aria-labelledby="lq-none-t" className="lq-none">
              <h2 id="lq-none-t" className="lq-h2">
                {need.targets.length ? "Aucun profil cible n’est coché" : "Pas encore de profil cible"}
              </h2>
              <p className="lq-none__text">
                {need.targets.length
                  ? "Cochez au moins un des profils proposés dans la conversation pour lancer la recherche."
                  : "Décrivez d’abord la mission dans la conversation : les profils capables de la tenir y seront proposés."}
              </p>
              <Link to={backTo} className="btn btn--primary">
                Revenir à la conversation
              </Link>
            </section>
          )}
        </div>
      </main>
    </AppShell>
  );
}
