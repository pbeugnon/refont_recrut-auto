import { Navigate, useParams } from "react-router-dom";
import { CampaignLayout, useRefinePanel } from "../../components/campaign/CampaignLayout";
import { displayTitle } from "../../components/portrait/Portrait";
import { formatDate, formatDay } from "../../data/campaign";
import { FIELD_BY_KEY, OPTIONAL_FIELDS, REQUIRED_FIELDS, type FieldDef } from "../../data/fields";
import { CURRENT_USER } from "../../data/user";
import { useCampaign } from "../../data/store";
import type { Campaign, PortraitVersion } from "../../data/types";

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

function VersionItem({ v, current, last }: { v: PortraitVersion; current: boolean; last: boolean }) {
  const when = `${formatDay(v.at)}, ${TIME.format(v.at).replace(":", " h ")}`;
  return (
    <li className="pm-version">
      <span className="pm-version__rail" aria-hidden="true">
        <span className={current ? "pm-version__dot is-current" : "pm-version__dot"} />
        {!last && <span className="pm-version__line" />}
      </span>
      <span className="pm-version__body">
        <b>
          Version {v.n} · {current ? (v.origin === "launch" ? "lancement, en cours" : "en cours") : v.origin === "launch" ? "lancement" : "remplacée"}
        </b>
        <span className="t-note muted">
          {when} · {CURRENT_USER.firstName}, {v.origin === "launch" ? "conversation de cadrage" : "avec l’assistant"}
        </span>
        {v.changes.map((ch, i) => (
          <span key={i} className="pm-version__change">
            <span className="t-note pm-version__field">{FIELD_BY_KEY[ch.key].label.toLocaleUpperCase("fr")}</span>
            <br />
            {ch.kind === "add" ? "+ " : ch.kind === "remove" ? "− " : "→ "}
            {ch.value}
          </span>
        ))}
        <span className="t-note muted">
          {v.origin === "launch"
            ? `${v.filled} champs sur 11 · ${v.aPlayers} A Players sur ${v.eligible} profils éligibles`
            : `+${v.arrived ?? 0} A Players arrivés · ${v.left ?? 0} sorti${(v.left ?? 0) > 1 ? "s" : ""} sous 95 %, de retour si la modification est annulée`}
        </span>
      </span>
    </li>
  );
}

export function Parametres() {
  const { id } = useParams();
  const campaign = useCampaign(id);
  const { setOpen } = useRefinePanel();
  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status === "scoping") return <Navigate to={`/campagnes/${campaign.id}/cadrage`} replace />;

  const versions = [...campaign.versions].reverse();
  const currentN = campaign.versions.at(-1)?.n ?? 1;

  return (
    <CampaignLayout campaign={campaign} tab="parametres">
      <main className="pm">
        <section aria-label="Portrait de la campagne" className="pm__portrait">
          <div className="pm__portrait-head">
            <div style={{ display: "flex", flexDirection: "column" }}>
              <h2 className="pf-h">Portrait</h2>
              {/* REC-215: read-only; changes go through the assistant (03b). Q8: does it relaunch the search? */}
              <span className="t-note muted">Version {currentN} · lecture seule · se modifie avec l’assistant</span>
            </div>
            {campaign.status === "active" && (
              <button className="btn btn--primary btn--small" onClick={() => setOpen(true)}>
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
                  <VersionItem key={v.n} v={v} current={v.n === currentN} last={i === versions.length - 1} />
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
              <dt className="t-note muted">Lancée le</dt>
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
