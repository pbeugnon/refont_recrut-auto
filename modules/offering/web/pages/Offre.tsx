import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { LetterEditor, LetterView } from "../composants/omega/Letter";
import { Stepper } from "../../../../packages/socle/web/composants/pipeline/Stepper";
import { missingConditions } from "../../domaine/data/pipeline/offers";
import type { OfferConditions } from "../../../../packages/socle/domaine/data/pipeline/types";
import { useSession } from "../../../../packages/socle/web/data/session";
import { fullName, memberInitials } from "../../../../packages/socle/domaine/data/team";
import { formatTime } from "../../../../packages/socle/domaine/dates";
import { useOfferActions } from "../../domaine/omega/actions";
import { whenSent } from "../../domaine/omega/format";
import { journeyLine, letterOf, noticeNote, offerSteps, useOfferData, type OfferData } from "../../domaine/omega/offer";

// 11 · Rédiger l’offre. Left, the conditions (what the interviews already told, the rest to
// complete); right, the letter written by the assistant, updated live. The offer goes to the
// validator before anything is sent to the candidate.

const MISSING_WORDS: Record<string, string> = {
  fixe: "la rémunération",
  debut: "la date de début",
  essai: "la période d’essai",
  teletravail: "le télétravail",
};

function joinFr(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

interface FieldProps {
  id: string;
  label: string;
  /** Source of a pre-filled value (« du portrait »), or « facultatif ». */
  source?: string;
  todo?: boolean;
  value: string;
  placeholder?: string;
  type?: string;
  readOnly: boolean;
  note?: ReactNode;
  onChange: (value: string) => void;
}

function Field({ id, label, source, todo, value, placeholder, type = "text", readOnly, note, onChange }: FieldProps) {
  return (
    <div className="om-field">
      <label className="om-field__label" htmlFor={id}>
        {label}
        {todo ? <span className="om-todo">À compléter</span> : source ? <span className="om-field__src">{source}</span> : null}
      </label>
      <input
        id={id}
        type={type}
        className={todo ? "field-input field-input--todo om-input" : "field-input om-input"}
        value={value}
        placeholder={placeholder}
        readOnly={readOnly}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {note && (
        <span id={`${id}-note`} className="t-note muted">
          {note}
        </span>
      )}
    </div>
  );
}

function OfferEditor({ d }: { d: OfferData }) {
  const { offer, validator } = d;
  const actions = useOfferActions(d);
  const { viewAs } = useSession();
  const navigate = useNavigate();
  const status = offer.status;
  const editable = status === "draft";
  const c = offer.conditions;
  const missing = missingConditions(c);
  const paragraphs = letterOf(d, Date.now());
  const total = paragraphs.length;

  // First opening: the assistant writes the letter, paragraph by paragraph. Fields stay editable.
  const writing = !offer.letterAt;
  const [shown, setShown] = useState(() => (offer.letterAt ? total : 0));
  useEffect(() => {
    if (!writing) return;
    if (shown >= total) {
      actions.letterWritten();
      return;
    }
    const t = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 1400 : 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writing, shown, total]);

  const set = (key: keyof OfferConditions) => (value: string) => actions.setCondition(key, value);
  const text = (key: keyof OfferConditions) => c[key] ?? "";
  const todo = (key: keyof OfferConditions) => !c[key]?.trim();
  const src = (key: keyof OfferConditions, fallback?: string) => offer.sources?.[key] ?? fallback;
  const notice = noticeNote(d);
  const journey = journeyLine(d);
  const requested = offer.validation?.decision === "changes" ? offer.validation : undefined;

  const help = (() => {
    if (status === "changes_requested") return `Reprenez l’offre pour appliquer la demande de ${validator.firstName}.`;
    if (missing.length) return `Complétez ${joinFr(missing.map((k) => MISSING_WORDS[k]))}.`;
    if (writing) return "La lettre s’écrit encore, un instant.";
    return `${validator.firstName} reçoit l’offre avant tout envoi à ${d.first}.`;
  })();

  return (
    <div className="om-screen">
      <header className="om-head">
        <div className="om-head__title">
          <h1 className="t-title">Offre pour {d.name}</h1>
          <span className="muted">
            {d.campaignTitle}
            {journey ? ` · ${journey}` : ""}
          </span>
        </div>
        <Stepper label="Étapes de l’offre" steps={offerSteps(d)} />
      </header>

      <div className="om-split">
        <form className="om-pane om-conditions" aria-labelledby="om-cond-title" onSubmit={(e) => e.preventDefault()}>
          <div className="om-pane__head">
            <h2 id="om-cond-title" className="h-sub">
              Conditions
            </h2>
            <span className={missing.length ? "t-note om-count" : "t-note muted"}>{missing.length ? `${missing.length} à compléter` : "Tout est complété"}</span>
          </div>

          {status === "changes_requested" && requested && (
            <section className="om-card" aria-labelledby="om-changes-title">
              <div className="om-card__who">
                <span className="person-avatar person-avatar--soft om-avatar-36" aria-hidden="true">
                  {memberInitials(validator)}
                </span>
                <h3 id="om-changes-title" className="h-sub">
                  {validator.firstName} demande une modification.
                </h3>
              </div>
              {requested.comment && <blockquote className="om-quote">« {requested.comment} »</blockquote>}
              <button type="button" className="btn btn--primary btn--small om-self-start" onClick={actions.resume}>
                Reprendre l’offre
              </button>
              <span className="t-note muted">L’offre revient en rédaction ; une nouvelle validation sera nécessaire.</span>
            </section>
          )}
          {status === "draft" && requested?.comment && (
            <p className="om-reminder t-note">
              <b>Demande de {validator.firstName}</b> · « {requested.comment} »
            </p>
          )}

          <Field id="of-poste" label="Poste" source={src("poste", "du portrait")} value={text("poste")} readOnly={!editable} onChange={set("poste")} />
          <div className="om-grid">
            <Field id="of-contrat" label="Type de contrat" source={src("contrat")} value={text("contrat")} readOnly={!editable} onChange={set("contrat")} />
            <Field id="of-lieu" label="Lieu" source={src("lieu", "du portrait")} value={text("lieu")} readOnly={!editable} onChange={set("lieu")} />
          </div>
          <Field
            id="of-fixe"
            label="Rémunération fixe annuelle brute"
            todo={todo("fixe")}
            value={text("fixe")}
            placeholder="Montant en euros"
            readOnly={!editable}
            onChange={set("fixe")}
          />
          <Field id="of-var" label="Part variable" source="facultatif" value={text("variable")} placeholder="Aucune" readOnly={!editable} onChange={set("variable")} />
          <div className="om-grid">
            <Field
              id="of-debut"
              label="Date de début"
              todo={todo("debut")}
              value={text("debut")}
              placeholder="jj/mm/aaaa"
              readOnly={!editable}
              note={notice}
              onChange={set("debut")}
            />
            <Field id="of-essai" label="Période d’essai" todo={todo("essai")} value={text("essai")} placeholder="Durée" readOnly={!editable} onChange={set("essai")} />
          </div>
          <Field
            id="of-tt"
            label="Télétravail"
            todo={todo("teletravail")}
            value={text("teletravail")}
            placeholder="Jours par semaine"
            readOnly={!editable}
            onChange={set("teletravail")}
          />
          <Field
            id="of-limite"
            label="Réponse attendue avant le"
            source="proposé : 7 jours"
            type="date"
            value={text("deadline")}
            readOnly={!editable}
            onChange={set("deadline")}
          />
        </form>

        <section className="om-pane om-pane--linen om-letter" aria-labelledby="om-letter-title">
          <div className="om-pane__head">
            <h2 id="om-letter-title" className="h-sub">
              La lettre
            </h2>
            {/* Q17: no Diametral template yet, generic structure. */}
            <span className="t-note muted">Rédigée par l’assistant · se met à jour avec les conditions · modèle Diametral à venir</span>
          </div>
          {writing && (
            <div className="om-writing" role="status">
              <span className="avatar-r avatar-r--28" aria-hidden="true">
                r
              </span>
              <span className="om-writing__text">
                <b>Je rédige la lettre à partir des conditions.</b>
                <span className="t-note muted">Les champs restent modifiables pendant ce temps.</span>
              </span>
            </div>
          )}
          {writing ? (
            <LetterView paragraphs={paragraphs.slice(0, shown)} highlight writing={Math.min(3, total - shown)} label={`Lettre d’offre à ${d.name}, en cours de rédaction`} />
          ) : editable ? (
            <LetterEditor paragraphs={paragraphs} label={`Lettre d’offre à ${d.name}`} onEdit={actions.editParagraph} />
          ) : (
            <LetterView paragraphs={paragraphs} highlight label={`Lettre d’offre à ${d.name}`} />
          )}
        </section>
      </div>

      <footer className="om-foot">
        {status === "validation" ? (
          <>
            <span className="om-foot__state" role="status">
              <b>En attente de la validation de {fullName(validator)}</b>
              {offer.submittedAt && (
                <span className="t-note muted">
                  Envoyée {whenSent(offer.submittedAt)}, à {formatTime(offer.submittedAt)}
                </span>
              )}
            </span>
            <button
              className="link-btn link-btn--muted om-link-btn"
              onClick={() => {
                viewAs(validator.id);
                navigate(`/offres-a-valider/${offer.id}`);
              }}
            >
              Voir ce que voit {validator.firstName}
            </button>
          </>
        ) : (
          <>
            <button
              className="btn btn--primary"
              disabled={status !== "draft" || missing.length > 0 || writing}
              aria-describedby="om-send-help"
              onClick={actions.sendToValidation}
            >
              Envoyer en validation à {fullName(validator)}
            </button>
            <span id="om-send-help" className="t-note">
              {help}
            </span>
            <span className="om-foot__spacer" />
            <span className="t-note muted">Brouillon enregistré</span>
          </>
        )}
      </footer>
    </div>
  );
}

export function Offre() {
  const { offerId } = useParams();
  const d = useOfferData(offerId);
  if (!d) return <Navigate to="/campagnes" replace />;
  if (!["draft", "changes_requested", "validation"].includes(d.offer.status)) return <Navigate to={`/offres/${d.offer.id}/suivi`} replace />;
  return (
    <AppShell mobileTitle={`Offre · ${d.name}`}>
      <OfferEditor key={d.offer.id} d={d} />
    </AppShell>
  );
}
