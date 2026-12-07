import { useId, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { IconCheck } from "../../../../packages/socle/web/composants/Icons";
import { LetterView } from "../composants/omega/Letter";
import { SCORE_LONG_LABEL } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import { offersToValidate } from "../../domaine/data/pipeline/offers";
import type { OfferConditions } from "../../../../packages/socle/domaine/data/pipeline/types";
import { useSession } from "../../../../packages/socle/web/data/session";
import { useStore } from "../../../../packages/socle/web/data/store";
import { fullName, member } from "../../../../packages/socle/domaine/data/team";
import { useOfferActions } from "../../domaine/omega/actions";
import { firstSentence, whenSent } from "../../domaine/omega/format";
import { RECRUITER, letterOf, offerData, type OfferData } from "../../domaine/omega/offer";

// 12 · Validation interne de l’offre. The validator's view (Business Manager, Q18), with limited
// rights: conditions summarised first, then the letter and a reminder of the interviews.
// Two outcomes: validate, or ask for a change (comment required). The recruiter is told in both cases.

const SUMMARY: { key: keyof OfferConditions; label: string; placeholder: string }[] = [
  { key: "fixe", label: "Fixe annuel brut", placeholder: "[Montant]" },
  { key: "variable", label: "Variable", placeholder: "Aucune" },
  { key: "debut", label: "Prise de poste", placeholder: "[Date]" },
  { key: "essai", label: "Période d’essai", placeholder: "[Durée]" },
  { key: "teletravail", label: "Télétravail", placeholder: "[Jours]" },
];

function Review({ d, onDone }: { d: OfferData; onDone: () => void }) {
  const { offer } = d;
  const { me } = useSession();
  const actions = useOfferActions(d);
  const [comment, setComment] = useState("");
  const [error, setError] = useState(false);
  const [full, setFull] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const commentId = useId();
  const recruiter = RECRUITER.firstName;
  const paragraphs = letterOf(d, offer.submittedAt ?? Date.now());
  const excerpt = paragraphs.filter((p) => p.role === "greeting" || p.id === 2);
  const c = offer.conditions;

  const askChanges = () => {
    if (!comment.trim()) {
      setError(true);
      textareaRef.current?.focus();
      return;
    }
    actions.requestChanges(comment);
    onDone();
  };

  return (
    <>
      <main className="om-scroll">
        <div className="om-val__inner">
          <div className="om-head__title om-head__title--stack">
            <span className="kicker om-kicker">
              À valider · envoyée par {fullName(RECRUITER)} {offer.submittedAt ? whenSent(offer.submittedAt) : ""}
            </span>
            <h1 className="t-title">Offre pour {d.name}</h1>
            <span className="muted">{[d.campaignTitle, c.lieu, c.contrat].filter(Boolean).join(" · ")}</span>
          </div>

          <dl className="om-summary" aria-label="Conditions de l’offre">
            {SUMMARY.map(({ key, label, placeholder }) => {
              const value = c[key]?.trim();
              return (
                <div key={key} className="om-summary__item">
                  <dt className="t-note muted">{label}</dt>
                  <dd className={value ? "om-summary__value" : "om-summary__value om-summary__value--missing"}>{value || placeholder}</dd>
                </div>
              );
            })}
          </dl>

          <div className="om-val__cols">
            <section className="om-val__letter" aria-labelledby="om-vletter-title">
              <h2 id="om-vletter-title" className="h-sub">
                La lettre
              </h2>
              <div className="om-box">
                <LetterView paragraphs={full ? paragraphs : excerpt} label={`Lettre d’offre à ${d.name}`} flat />
                {!full && <span className="muted" aria-hidden="true">…</span>}
                <button className="link-btn om-link-btn om-self-start" aria-expanded={full} onClick={() => setFull((v) => !v)}>
                  {full ? "Replier la lettre" : "Lire la lettre complète"}
                </button>
              </div>
            </section>

            <section className="om-val__journey" aria-labelledby="om-journey-title">
              <h2 id="om-journey-title" className="h-sub">
                Rappel du parcours
              </h2>
              <dl className="om-journey">
                {d.interviews.map((i) => {
                  const who = i.interviewerId === me.id ? "Vous" : fullName(member(i.interviewerId));
                  const said = i.opinion?.text ?? i.report?.summary;
                  return (
                    <div key={i.id} className="om-journey__row">
                      <dt>Entretien {i.n}</dt>
                      <dd>
                        {who}
                        {said ? ` · ${firstSentence(said)}` : ""}
                      </dd>
                    </div>
                  );
                })}
                {d.candidate?.score && (
                  <div className="om-journey__row">
                    <dt>Score</dt>
                    <dd>{SCORE_LONG_LABEL[d.candidate.score]}</dd>
                  </div>
                )}
              </dl>
            </section>
          </div>

          <div className="om-comment">
            <label htmlFor={commentId} className="h-sub">
              Commentaire pour {recruiter} <span className="t-note muted om-comment__hint">· obligatoire si vous demandez une modification</span>
            </label>
            <textarea
              ref={textareaRef}
              id={commentId}
              className="field-input"
              rows={3}
              value={comment}
              aria-invalid={error && !comment.trim() ? true : undefined}
              aria-describedby={error ? `${commentId}-error` : undefined}
              onChange={(e) => {
                setComment(e.target.value);
                if (e.target.value.trim()) setError(false);
              }}
            />
            {error && (
              <span id={`${commentId}-error`} className="t-note om-error" role="alert">
                Dites à {recruiter} ce qu’il faut changer : le commentaire est obligatoire pour demander une modification.
              </span>
            )}
          </div>
        </div>
      </main>

      <footer className="om-foot om-foot--val">
        <button
          className="btn btn--primary"
          onClick={() => {
            actions.validate(comment);
            onDone();
          }}
        >
          Valider l’offre
        </button>
        <button className="btn btn--secondary" onClick={askChanges}>
          Demander une modification
        </button>
        <span className="t-note muted">
          {recruiter} sera prévenu. Une fois validée, c’est lui qui envoie l’offre à {d.first} par e-mail.
        </span>
      </footer>
    </>
  );
}

/** After the decision (or when coming back to an offer already decided). */
function Decided({ d, next }: { d: OfferData; next?: OfferData }) {
  const { viewAs, isRecruiter } = useSession();
  const navigate = useNavigate();
  const v = d.offer.validation;
  const ok = v?.decision === "ok";
  const recruiter = RECRUITER.firstName;

  return (
    <main className="om-scroll">
      <div className="om-val__inner">
        <section className="om-card om-card--wide" aria-labelledby="om-decided-title" role="status">
          <span className="kicker om-kicker">{ok ? "Offre validée" : "Modification demandée"}</span>
          <h1 id="om-decided-title" className="t-section">
            {ok ? (
              <span className="om-inline-icon">
                <IconCheck /> Offre pour {d.name} validée.
              </span>
            ) : (
              `Offre pour ${d.name} : modification demandée.`
            )}
          </h1>
          {v?.comment && <blockquote className="om-quote">« {v.comment} »</blockquote>}
          <p className="om-p">
            {ok
              ? `${recruiter} est prévenu : c’est lui qui envoie l’offre à ${d.first} par e-mail.`
              : `${recruiter} est prévenu. L’offre reviendra vers vous une fois reprise.`}
          </p>
          <div className="om-actions">
            {next ? (
              <Link to={`/offres-a-valider/${next.offer.id}`} className="btn btn--primary btn--small">
                Offre suivante : {next.name}
              </Link>
            ) : (
              <span className="t-note muted">Aucune autre offre à valider.</span>
            )}
            {!isRecruiter && (
              // POC only: the demo switches back to the recruiter's view.
              <button
                className="link-btn link-btn--muted"
                onClick={() => {
                  viewAs(RECRUITER.id);
                  navigate(ok ? `/offres/${d.offer.id}/suivi` : `/offres/${d.offer.id}`);
                }}
              >
                Démo : revenir à la vue de {recruiter}
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function Empty({ others }: { others: OfferData[] }) {
  const { viewAs, isRecruiter } = useSession();
  const navigate = useNavigate();
  const first = others[0];
  return (
    <main className="om-scroll">
      <div className="om-val__inner">
        <h1 className="t-title">Offres à valider</h1>
        <div className="om-empty">
          <p className="h-sub om-p">Aucune offre à valider.</p>
          {isRecruiter && first && (
            // POC only: the recruiter has no offer to validate; show the validator's view.
            <button
              className="link-btn link-btn--muted om-self-start"
              onClick={() => {
                viewAs(first.validator.id);
                navigate(`/offres-a-valider/${first.offer.id}`);
              }}
            >
              Démo : voir ce que voit {fullName(first.validator)}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

/** The recruiter (or another person) opens an offer someone else must validate. */
function NotYours({ d }: { d: OfferData }) {
  const { viewAs } = useSession();
  const navigate = useNavigate();
  return (
    <main className="om-scroll">
      <div className="om-val__inner">
        <h1 className="t-title">Offre pour {d.name}</h1>
        <div className="om-empty">
          <p className="om-p">
            {d.offer.status === "validation"
              ? `Cette offre attend la validation de ${fullName(d.validator)}.`
              : `Cette offre a été traitée par ${fullName(d.validator)}.`}
          </p>
          <div className="om-actions">
            {d.offer.status === "validation" && (
              <button
                className="btn btn--secondary btn--small"
                onClick={() => {
                  viewAs(d.validator.id);
                  navigate(`/offres-a-valider/${d.offer.id}`);
                }}
              >
                Voir ce que voit {d.validator.firstName}
              </button>
            )}
            <Link to={d.offer.status === "validation" ? `/offres/${d.offer.id}` : `/offres/${d.offer.id}/suivi`} className="link-btn link-btn--muted">
              Revenir à l’offre
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export function OffresAValider() {
  const { offerId } = useParams();
  const { me } = useSession();
  const { pipeline } = usePipeline();
  const { campaigns } = useStore();
  // Offers decided during this visit stay on screen with their confirmation.
  const [decided, setDecided] = useState<string[]>([]);

  const data = (id: string) => {
    const o = pipeline.offers.find((x) => x.id === id);
    return o ? offerData(o, campaigns, pipeline.interviews) : undefined;
  };
  const queue = offersToValidate(pipeline, me.id).map((o) => offerData(o, campaigns, pipeline.interviews));
  const current = offerId ? data(offerId) : undefined;

  if (!offerId) {
    if (queue.length) return <Navigate to={`/offres-a-valider/${queue[0].offer.id}`} replace />;
  } else if (!current) {
    return <Navigate to="/offres-a-valider" replace />;
  }

  const others = pipeline.offers.filter((o) => o.status === "validation").map((o) => offerData(o, campaigns, pipeline.interviews));
  const mine = current && current.offer.validatorId === me.id;
  const pending = current?.offer.status === "validation";
  const showList = queue.length > 1 || (queue.length > 0 && current && !pending);

  let body;
  if (!current) body = <Empty others={others} />;
  else if (!mine) body = <NotYours d={current} />;
  else if (pending)
    body = (
      <Review
        key={current.offer.id}
        d={current}
        onDone={() => setDecided((ids) => [...ids, current.offer.id])}
      />
    );
  else if (current.offer.validation) body = <Decided d={current} next={queue.find((x) => x.offer.id !== current.offer.id)} />;
  else body = <NotYours d={current} />;

  return (
    <AppShell mobileTitle="Offres à valider">
      <div className="om-screen om-val">
        {showList && (
          <nav className="om-val__list" aria-label="Offres à valider">
            <span className="t-note muted om-val__list-label">À valider · {queue.length}</span>
            <ul>
              {queue.map((x) => (
                <li key={x.offer.id}>
                  <Link
                    to={`/offres-a-valider/${x.offer.id}`}
                    className={x.offer.id === offerId ? "om-val__item is-current" : "om-val__item"}
                    aria-current={x.offer.id === offerId ? "page" : undefined}
                  >
                    <b>{x.name}</b>
                    <span className="t-note muted">
                      {x.campaignTitle}
                      {x.offer.submittedAt ? ` · envoyée ${whenSent(x.offer.submittedAt)}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
              {decided
                .filter((id) => !queue.some((x) => x.offer.id === id))
                .map((id) => {
                  const x = data(id);
                  if (!x) return null;
                  return (
                    <li key={id}>
                      <Link
                        to={`/offres-a-valider/${id}`}
                        className={id === offerId ? "om-val__item is-current" : "om-val__item"}
                        aria-current={id === offerId ? "page" : undefined}
                      >
                        <span>{x.name}</span>
                        <span className="t-note muted">{x.offer.validation?.decision === "ok" ? "Validée" : "Modification demandée"}</span>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </nav>
        )}
        <div className="om-val__main">{body}</div>
      </div>
    </AppShell>
  );
}
