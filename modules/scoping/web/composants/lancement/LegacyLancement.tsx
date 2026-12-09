import { Fragment, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "../../../../../packages/socle/web/composants/AppShell";
import { displayTitle } from "../../../../../packages/socle/web/composants/portrait/Portrait";
import { FIELDS, OPTIONAL_FIELDS, REQUIRED_FIELDS, type FieldKey } from "../../../../../packages/socle/domaine/data/fields";
import { useStore } from "../../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";

// 02 · Avant le lancement, for the campaigns without a Speedway need (the 11-field portrait):
// the screen as it was before 01b « Le besoin qualifié ». Campaigns with a need open 01b.

function capitalize(s: string) {
  return s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);
}
function lower(s: string) {
  return s.charAt(0).toLocaleLowerCase("fr") + s.slice(1);
}

/** The portrait read back as one sentence. Values are shown as typed (REC-212).
 *  TODO(Q1): the mockup lowercases « anglais courant »; kept verbatim until Q1 is settled. */
function PortraitPhrase({ campaign }: { campaign: Campaign }) {
  const title = displayTitle(campaign.title);
  const optional = OPTIONAL_FIELDS.filter((f) => campaign.fields[f.key]);
  return (
    <p className="launch__phrase">
      {title ? (
        <>
          Un·e <b className="launch__title">{title}</b>{" "}
        </>
      ) : (
        <>
          Un·e <i className="launch__empty">poste à préciser</i>{" "}
        </>
      )}
      {REQUIRED_FIELDS.map((f, i) => {
        const value = campaign.fields[f.key];
        const lead = i === 0 ? f.lead : f.lead.replace(/^,\s*/, "");
        return (
          <Fragment key={f.key}>
            {i > 0 && ", "}
            {lead} {value ? <b className="launch__value">{value}</b> : <i className="launch__empty">{f.launchEmpty ?? `${lower(f.label)} à préciser`}</i>}
          </Fragment>
        );
      })}
      .
      {optional.length > 0 && " "}
      {optional.map((f, i) => (
        <Fragment key={f.key}>
          {i > 0 && ", "}
          {i === 0 ? capitalize(f.launchLead ?? f.lead) : lower(f.launchLead ?? f.lead)} <b className="launch__value">{campaign.fields[f.key]}</b>
        </Fragment>
      ))}
      {optional.length > 0 && "."}
    </p>
  );
}

export function LegacyLancement({ campaign }: { campaign: Campaign }) {
  const { dispatch } = useStore();
  const navigate = useNavigate();
  const empty = FIELDS.filter((f) => !campaign.fields[f.key]);
  // REC-216: empty fields listed with a checkbox, required first; required ones pre-checked as drawn.
  const [checked, setChecked] = useState<Set<FieldKey>>(() => new Set(empty.filter((f) => f.required).map((f) => f.key)));

  const emptyRequired = empty.filter((f) => f.required);
  const emptyOptional = empty.filter((f) => !f.required);
  const selected = empty.filter((f) => checked.has(f.key)).map((f) => f.key);

  const toggle = (key: FieldKey) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // REC-216: launching never requires anything; one click, even with nothing checked.
  const launch = () => {
    dispatch({ type: "launch", campaignId: campaign.id, total: 300 + Math.floor(Math.random() * 150) });
    navigate(`/campagnes/${campaign.id}/candidats`);
  };
  const complete = () => navigate(`/campagnes/${campaign.id}/cadrage`, { state: { ask: selected } });

  const row = (f: (typeof empty)[number]) => (
    <label key={f.key} className="launch__row">
      <input type="checkbox" checked={checked.has(f.key)} onChange={() => toggle(f.key)} />
      <span style={{ flex: 1, fontWeight: f.required ? 600 : 400 }}>{f.label}</span>
      <span className={f.required ? "launch__marker is-required" : "launch__marker"}>{f.required ? "REQUIS" : "FACULTATIF"}</span>
    </label>
  );

  return (
    <AppShell
      mobileTitle="Avant le lancement"
      header={
        <Link to={`/campagnes/${campaign.id}/cadrage`} className="back-link">
          <span aria-hidden="true">←</span> Retour à la conversation
        </Link>
      }
    >
      <main className="launch">
        <div className="launch__inner">
          <Link to={`/campagnes/${campaign.id}/cadrage`} className="back-link back-link--mobile">
            <span aria-hidden="true">←</span> Retour à la conversation
          </Link>
          <div className="launch__intro">
            <h1 className="t-title">Voici qui je vais chercher.</h1>
            <p className="muted" style={{ margin: 0 }}>
              {empty.length
                ? "Relisez le portrait. Vous pouvez lancer maintenant, ou compléter d’abord les éléments manquants."
                : "Relisez le portrait. Tout est renseigné : vous pouvez lancer."}
            </p>
          </div>

          <div className="launch__card">
            <PortraitPhrase campaign={campaign} />
          </div>

          {empty.length > 0 && (
            <fieldset className="launch__fieldset">
              <legend className="t-section">
                {empty.length === 1 ? "1 élément est encore vide" : `${empty.length} éléments sont encore vides`}
              </legend>
              <span className="t-note muted" style={{ padding: "0 16px 4px" }}>
                Cochez ceux que vous voulez compléter avec l’assistant. Aucun n’est bloquant.
              </span>
              {emptyRequired.map(row)}
              {emptyRequired.length > 0 && emptyOptional.length > 0 && <div aria-hidden="true" className="launch__sep" />}
              {emptyOptional.map(row)}
            </fieldset>
          )}

          <div className="launch__actions">
            <button className="btn btn--primary" onClick={launch}>
              {empty.length ? "Lancer la recherche telle quelle" : "Lancer la recherche"}
            </button>
            {empty.length > 0 && (
              <button className="btn btn--secondary" onClick={complete} disabled={selected.length === 0}>
                {selected.length === 0
                  ? "Cochez un élément à compléter"
                  : selected.length === 1
                    ? "Compléter l’élément coché"
                    : `Compléter les ${selected.length} éléments cochés`}
              </button>
            )}
          </div>
        </div>
      </main>
    </AppShell>
  );
}
