import { Navigate, useParams } from "react-router-dom";
import { CampaignLayout, useRefinePanel } from "../../../packages/socle/web/composants/campaign/CampaignLayout";
import { displayTitle } from "../../../packages/socle/web/composants/portrait/Portrait";
import { formatDate, formatDay } from "../../../packages/socle/domaine/data/campaign";
import { FIELD_BY_KEY, OPTIONAL_FIELDS, REQUIRED_FIELDS, type FieldDef } from "../../../packages/socle/domaine/data/fields";
import { CURRENT_USER } from "../../../packages/socle/domaine/data/user";
import { undoableVersion, useCampaign } from "../../../packages/socle/web/data/store";
import type { Campaign, PortraitVersion } from "../../../packages/socle/domaine/data/types";
import { useRefine } from "../../../modules/sourcing/web/lib/useRefine";

const TIME = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit" });

function FieldRow({ c, def }: { c: Campaign; def: FieldDef }) {
  const value = c.fields[def.key];
  const additions = c.additions.filter((a) => a.key === def.key);
  return (
    <div className="pm-f">
      <span className="pm-l">
        <span>{def.key === "seniority" ? "Séniorité sur la fonction" : def.label}</span>
        <span className={def.required ? "pm-l__marker is-required" : "pm-l__marker"}>{def.required ? "REQUIS" : "FACULTATIF"}</span>
      </span>
      {value || additions.length ? (
        <span className="pm-values">
          {value && <span className="pm-v">{value}</span>}
          {additions.map((a) => (
            <span key={a.at} className="pm-v">
              {a.value}{" "}
              <span className="t-note muted" style={{ fontWeight: 400 }}>
                · ajouté le {formatDay(a.at)}
              </span>
            </span>
          ))}
        </span>
      ) : (
        <span className="pm-e">{def.required ? "à préciser" : "peu importe"}</span>
      )}
    </div>
  );
}

function versionState(v: PortraitVersion, current: boolean): string {
  if (v.origin === "launch") return current ? "lancement, en cours" : "lancement";
  if (v.origin === "undo") return `retour à la version ${(v.undoes ?? 2) - 1}${current ? ", en cours" : ""}`;
  if (v.undoneAt) return "annulée";
  return current ? "en cours" : "remplacée";
}

function versionEffect(v: PortraitVersion): string {
  const s = (n: number) => (n > 1 ? "s" : "");
  if (v.origin === "launch") return `${v.filled} champs sur 11 · ${v.aPlayers} A Players sur ${v.eligible} profils éligibles`;
  if (v.origin === "undo") {
    const back = v.arrived ?? 0;
    const gone = v.left ?? 0;
    return `${back} profil${s(back)} revenu${s(back)} · ${gone} arrivée${s(gone)} retirée${s(gone)} · ${v.aPlayers} A Players`;
  }
  const left = v.left ?? 0;
  return `+${v.arrived ?? 0} A Players arrivés · ${left} sorti${s(left)} sous 95 %${v.undoneAt ? "" : ", de retour si la modification est annulée"}`;
}

function VersionItem({ v, current, last, onUndo }: { v: PortraitVersion; current: boolean; last: boolean; onUndo?: () => void }) {
  const when = `${formatDay(v.at)}, ${TIME.format(v.at).replace(":", " h ")}`;
  return (
    <li className="pm-version">
      <span className="pm-version__rail" aria-hidden="true">
        <span className={current ? "pm-version__dot is-current" : "pm-version__dot"} />
        {!last && <span className="pm-version__line" />}
      </span>
      <span className="pm-version__body">
        <b>
          Version {v.n} · {versionState(v, current)}
        </b>
        <span className="t-note muted">
          {when} · {CURRENT_USER.firstName}, {v.origin === "launch" ? "conversation de cadrage" : v.origin === "undo" ? "modification annulée" : "avec l’assistant"}
        </span>
        {v.changes.map((ch, i) => (
          <span key={i} className="pm-version__change">
            <span className="t-note pm-version__field">{FIELD_BY_KEY[ch.key].label.toLocaleUpperCase("fr")}</span>
            <br />
            {ch.kind === "add" ? "+ " : ch.kind === "remove" ? "− " : "→ "}
            {ch.value}
          </span>
        ))}
        <span className="t-note muted">{versionEffect(v)}</span>
        {onUndo && (
          <button className="row-btn row-btn--secondary" style={{ alignSelf: "flex-start", marginTop: 4 }} onClick={onUndo}>
            Annuler la modification
          </button>
        )}
      </span>
    </li>
  );
}

export function Parametres() {
  const { id } = useParams();
  const campaign = useCampaign(id);
  const { setOpen } = useRefinePanel();
  const { undo } = useRefine(campaign);
  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status === "scoping") return <Navigate to={`/campagnes/${campaign.id}/cadrage`} replace />;

  const versions = [...campaign.versions].reverse();
  const currentN = campaign.versions.at(-1)?.n ?? 1;

  return (
    <CampaignLayout campaign={campaign} tab="parametres">
      <main className="pm">
        <section aria-label="Portrait du projet" className="pm__portrait">
          <div className="pm__portrait-head">
            <div style={{ display: "flex", flexDirection: "column" }}>
              <h2 className="pf-h">Portrait</h2>
              {/* REC-215: read-only; changes go through the assistant (03b). Q8: does it relaunch the search? */}
              <span className="t-note muted">Version {currentN} · lecture seule · se modifie avec l’assistant</span>
            </div>
            {(campaign.status === "active" || campaign.status === "searching") && (
              <button
                className="btn btn--primary btn--small"
                disabled={campaign.status === "searching"}
                title={campaign.status === "searching" ? "Disponible dès la fin de la recherche" : undefined}
                onClick={() => setOpen(true)}
              >
                Modifier avec l’assistant
              </button>
            )}
          </div>
          <div>
            <div className="pm-f" style={{ borderTop: 0, paddingTop: 0 }}>
              <span className="t-note muted">Poste</span>
              <span className="pm-v">
                {displayTitle(campaign.title) ?? "Sans titre"}{" "}
                <span className="t-note muted" style={{ fontWeight: 400 }}>
                  · saisi à la création
                </span>
              </span>
            </div>
            <div className="pm-group">
              L’essentiel <span>· 6 champs requis</span>
            </div>
            {REQUIRED_FIELDS.map((f) => (
              <FieldRow key={f.key} c={campaign} def={f} />
            ))}
            <div className="pm-group">
              Idéalement <span>· 5 champs facultatifs</span>
            </div>
            {OPTIONAL_FIELDS.map((f) => (
              <FieldRow key={f.key} c={campaign} def={f} />
            ))}
          </div>
        </section>

        <aside className="pm__aside">
          <section aria-label="Historique du portrait" className="pm__history">
            <h2 className="pf-h">Historique</h2>
            {versions.length === 0 ? (
              <p className="t-note muted" style={{ margin: 0 }}>
                La première version sera enregistrée à la fin de la recherche.
              </p>
            ) : (
              <ol className="pm-versions">
                {versions.map((v, i) => (
                  <VersionItem key={v.n} v={v} current={v.n === currentN} last={i === versions.length - 1} onUndo={undoableVersion(campaign) === v ? undo : undefined} />
                ))}
              </ol>
            )}
          </section>
          <section aria-label="Informations" className="pm__info">
            <h2 className="pf-h">Informations</h2>
            <dl className="pm-dl">
              <dt className="t-note muted">Responsable</dt>
              <dd>
                {CURRENT_USER.firstName} {CURRENT_USER.lastName}
              </dd>
              <dt className="t-note muted">Lancé le</dt>
              <dd>{campaign.launchedAt ? formatDate(campaign.launchedAt) : "—"}</dd>
              <dt className="t-note muted">Vivier</dt>
              <dd>[Source du vivier]</dd>
              <dt className="t-note muted">Seuil</dt>
              <dd>A Players uniquement, 95 % et plus</dd>
            </dl>
          </section>
        </aside>
      </main>
    </CampaignLayout>
  );
}
