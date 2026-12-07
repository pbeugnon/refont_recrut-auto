import { useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AppShell } from "../../../packages/socle/web/composants/AppShell";
import { IconBack, IconRemove } from "../../../packages/socle/web/composants/Icons";
import { useToast } from "../../../packages/socle/web/composants/Toast";
import { readImage, useSavedFlash } from "../../../packages/socle/web/composants/transverse/controls";
import { MenuButton } from "../../../packages/socle/web/composants/transverse/Menus";
import { A_PLAYER_THRESHOLD } from "../../../packages/socle/domaine/data/campaign";
import { useSession } from "../../../packages/socle/web/data/session";
import { MEMBER_ROLE_LABEL, useSettings, type CompanyMember, type CompanySettings, type MemberRole } from "../../../packages/socle/web/data/settings";
import { newId } from "../../../packages/socle/web/data/store";
import { initials } from "../../../modules/scoring/domaine/candidates";
import { joinFr } from "../../../packages/socle/domaine/transverse/text";

// 20 · Profil entreprise. Editable by the administrators, read-only for the others (the demo
// « Voir ce que voit Marc » shows it read-only). Saved automatically (data/settings.tsx).
// Values in [brackets] are to be provided by Diametral and stay as placeholders.
// TODO(Q24): who is administrator? Should the Speedway subscription billing appear here?

const TABS = [
  { id: "profil", label: "Profil" },
  { id: "membres", label: "Membres et rôles" },
  { id: "integrations", label: "Intégrations" },
  { id: "modeles", label: "Modèles" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const ROLE_OPTIONS: MemberRole[] = ["recruteur", "intervieweur", "validateur", "intervieweur_validateur", "sponsor", "lecteur"];

const isPlaceholder = (s: string) => /^\s*\[.*\]\s*$/.test(s);
const lowerFirst = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** What the assistant writes in an approach, from the texts given (never invented). */
function previewSentence(c: CompanySettings): string {
  const name = c.displayName.trim() || "[Nom affiché]";
  let pitch = "[présentation courte]";
  if (c.pitch.trim() && !isPlaceholder(c.pitch)) {
    const first = c.pitch.trim().split(/(?<=[.!?])\s+/)[0].replace(/[.!?…]+$/, "");
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    pitch = lowerFirst(first.replace(new RegExp(`^${escaped}\\s*(?:,\\s*c[’']est|est)\\s+`, "i"), ""));
  }
  const strengths = c.strengths.filter((s) => s.trim() && !isPlaceholder(s));
  const atouts = strengths.length ? joinFr(strengths.map(lowerFirst)) : "[atout 1] et [atout 2]";
  return `${name}, c’est ${pitch}. Ce qui plaît le plus à nos équipes : ${atouts}.`;
}

function Row({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  const inner = (
    <>
      <b>{label}</b>
      {hint && <span className="t-note muted">{hint}</span>}
    </>
  );
  return (
    <div className="en-row">
      {htmlFor ? (
        <label className="en-lab" htmlFor={htmlFor}>
          {inner}
        </label>
      ) : (
        <span className="en-lab">{inner}</span>
      )}
      <div className="en-ctl">{children}</div>
    </div>
  );
}

/** Removable chips with an inline « + Ajouter » field (sites, strengths). */
function ChipList({ items, onChange, addLabel, itemName }: { items: string[]; onChange: (next: string[]) => void; addLabel: string; itemName: string }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const addBtn = useRef<HTMLButtonElement>(null);
  const commit = () => {
    const v = value.trim();
    if (v && !items.includes(v)) onChange([...items, v]);
    setValue("");
    setAdding(false);
  };
  return (
    <ul className="en-chips">
      {items.map((it) => (
        <li key={it} className="en-tag">
          {it}
          <button type="button" aria-label={`Retirer ${itemName} ${it}`} onClick={() => onChange(items.filter((x) => x !== it))}>
            <IconRemove />
          </button>
        </li>
      ))}
      <li>
        {adding ? (
          <input
            autoFocus
            className="field-input en-chips__input"
            aria-label={addLabel}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
                setTimeout(() => addBtn.current?.focus());
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setValue("");
                setAdding(false);
                setTimeout(() => addBtn.current?.focus());
              }
            }}
          />
        ) : (
          <button ref={addBtn} type="button" className="en-add" onClick={() => setAdding(true)}>
            + {addLabel}
          </button>
        )}
      </li>
    </ul>
  );
}

function TemplateRow({ label, hint, empty, file, onChange }: { label: string; hint: string; empty: string; file?: string; onChange: (name: string | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <Row label={label} hint={hint}>
      <span className="en-inline">
        {file ? <span className="pill pill--outline">Modèle importé · {file}</span> : <span className="en-todo">{empty}</span>}
        <button type="button" className="row-btn" onClick={() => input.current?.click()}>
          {file ? "Remplacer" : "Importer un modèle"}
        </button>
        {file && (
          <button type="button" className="link-btn link-btn--muted" onClick={() => onChange(undefined)}>
            Retirer
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept=".docx,.doc,.odt,.pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            // Simulated: only the file name is kept in the POC.
            if (f) onChange(f.name);
          }}
        />
      </span>
    </Row>
  );
}

function Members({ company, update }: { company: CompanySettings; update: (patch: Partial<CompanySettings>) => void }) {
  const toast = useToast();
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("recruteur");
  const [error, setError] = useState<string>();
  const members = company.members;

  const invite = (e: FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      setError("Saisissez une adresse e-mail valide.");
      return;
    }
    if (members.some((m) => m.email.toLowerCase() === v.toLowerCase())) {
      setError("Cette personne est déjà membre.");
      return;
    }
    // Simulated: the invitation e-mail is not sent in the POC.
    update({ members: [...members, { id: newId("m"), name: v, email: v, role, lastSeen: "Invitation envoyée", invited: true }] });
    toast({ text: `Invitation envoyée à ${v}.` });
    setEmail("");
    setRole("recruteur");
    setError(undefined);
    setInviting(false);
  };

  const remove = (m: CompanyMember) => {
    const before = members;
    update({ members: members.filter((x) => x.id !== m.id) });
    toast({
      text: m.invited ? `Invitation de ${m.name} annulée.` : `${m.name} n’a plus accès à Speedway.`,
      action: { label: "Annuler", onClick: () => update({ members: before }) },
    });
  };

  return (
    <section className="en-sec en-sec--first" aria-labelledby="en-members-h">
      <div className="en-sec__head">
        <h2 id="en-members-h" className="t-section">
          Membres et rôles
        </h2>
        <button type="button" className="btn btn--primary btn--small" aria-expanded={inviting} onClick={() => setInviting((v) => !v)}>
          Inviter un membre
        </button>
      </div>

      {inviting && (
        <form className="en-invite" onSubmit={invite} noValidate>
          <label className="en-invite__field">
            <span>E-mail</span>
            <input
              type="email"
              autoFocus
              className="field-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "en-invite-err" : undefined}
            />
          </label>
          <label className="en-invite__field">
            <span>Rôle</span>
            <select className="field-input" value={role} onChange={(e) => setRole(e.target.value as MemberRole)}>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {MEMBER_ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </label>
          <div className="en-invite__actions">
            <button type="submit" className="btn btn--primary btn--small">
              Envoyer l’invitation
            </button>
            <button type="button" className="link-btn link-btn--muted" onClick={() => setInviting(false)}>
              Annuler
            </button>
          </div>
          {error && (
            <span id="en-invite-err" className="en-error">
              {error}
            </span>
          )}
        </form>
      )}

      <table className="en-members">
        <caption className="sr-only">Membres de l’entreprise et leur rôle</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Photo</span>
            </th>
            <th scope="col">Membre</th>
            <th scope="col">Rôle</th>
            <th scope="col">Dernière visite</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((m, i) => (
            <tr key={m.id}>
              <td>
                <span aria-hidden="true" className={`en-av en-av--${m.admin ? "ink" : i % 2 ? "ink-2" : "ink-3"}`}>
                  {isPlaceholder(m.name) ? "[ ]" : m.invited ? "@" : initials(m.name)}
                </span>
              </td>
              <td>
                <span className="en-member">
                  <b>{m.name}</b>
                  {m.email !== m.name && <span className="t-note muted">{m.email}</span>}
                </span>
              </td>
              <td>
                {m.admin ? (
                  <span className="en-role">Administrateur · {MEMBER_ROLE_LABEL[m.role].toLowerCase()}</span>
                ) : (
                  <select
                    className="field-input en-role-select"
                    aria-label={`Rôle de ${m.name}`}
                    value={m.role}
                    onChange={(e) => update({ members: members.map((x) => (x.id === m.id ? { ...x, role: e.target.value as MemberRole } : x)) })}
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {MEMBER_ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                )}
              </td>
              <td className="t-note muted">{m.lastSeen}</td>
              <td>
                {!m.admin && (
                  <MenuButton
                    className="icon-btn icon-btn--44 en-more"
                    menuLabel={`Options pour ${m.name}`}
                    align="end"
                    label={
                      <>
                        <span aria-hidden="true">⋯</span>
                        <span className="sr-only">Options pour {m.name}</span>
                      </>
                    }
                    items={[{ key: "remove", label: m.invited ? "Annuler l’invitation" : "Retirer l’accès", onSelect: () => remove(m) }]}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-note muted en-roles-note">
        Recruteur : mène les projets · Intervieweur : ses entretiens · Validateur d’offres : valide les offres avant envoi · Sponsor : lecture et
        monitoring · Lecteur : lecture seule.
        {/* TODO(Q11): what a reader and an interviewer can see and do exactly. */}
      </p>
    </section>
  );
}

export function Entreprise() {
  const { company, updateCompany, savedAt } = useSettings();
  const { me } = useSession();
  const toast = useToast();
  const saved = useSavedFlash(savedAt);
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("onglet");
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : "profil";
  const logoInput = useRef<HTMLInputElement>(null);

  const readOnly = !company.members.find((m) => m.id === me.id)?.admin;
  const userCount = company.members.filter((m) => !m.invited).length;
  const recruiters = company.members.filter((m) => !m.invited && m.role === "recruteur").length;

  const select = (id: TabId, focus = false) => {
    setParams(id === "profil" ? {} : { onglet: id }, { replace: true });
    if (focus) setTimeout(() => document.getElementById(`en-tab-${id}`)?.focus());
  };
  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    select(TABS[(next + TABS.length) % TABS.length].id, true);
  };

  const text = (k: "displayName" | "legalName" | "website" | "sector" | "size" | "pitch" | "benefits" | "docusignSigner") => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    updateCompany({ [k]: e.target.value });

  const changeLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      updateCompany({ logo: await readImage(f) });
    } catch {
      toast({ text: "Choisissez une image de moins de 1,5 Mo." });
    }
  };

  const logo = (size: "big" | "small") => (
    <span aria-hidden="true" className={`en-logo en-logo--${size}`}>
      {company.logo ? <img src={company.logo} alt="" /> : (company.displayName.trim()[0] ?? "?").toUpperCase()}
    </span>
  );

  return (
    <AppShell mobileTitle="Profil entreprise">
      <main className="page">
        <div className="en">
          <Link to="/compte" className="back-link en-back">
            <IconBack /> Mon compte
          </Link>
          <div className="en-head">
            {logo("big")}
            <div className="en-head__text">
              <h1 className="t-title">{company.displayName || "[Nom affiché]"}</h1>
              <span className="t-note muted">
                Compte entreprise Speedway · {userCount} utilisateurs · modifiable par les administrateurs
              </span>
            </div>
            <span className="t-note muted" role="status">
              {saved ? "Enregistré" : "Enregistré automatiquement"}
            </span>
          </div>

          {readOnly && (
            <p className="en-readonly" role="note">
              Vous consultez ce profil en lecture : seuls les administrateurs peuvent le modifier.
            </p>
          )}

          <div role="tablist" aria-label="Entreprise" className="en-tabs" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`en-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                aria-controls={`en-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                className="en-tab"
                onClick={() => select(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" id={`en-panel-${tab}`} aria-labelledby={`en-tab-${tab}`} className="en-panel">
            <fieldset disabled={readOnly} className="en-fieldset">
              <legend className="sr-only">{TABS.find((t) => t.id === tab)?.label}</legend>

              {tab === "profil" && (
                <>
                  <section className="en-sec en-sec--first" aria-labelledby="en-id-h">
                    <h2 id="en-id-h" className="t-section">
                      Identité
                    </h2>
                    <Row label="Logo" hint="Affiché dans les e-mails d’offre et l’en-tête du contrat">
                      <span className="en-inline">
                        {logo("small")}
                        <button type="button" className="row-btn" onClick={() => logoInput.current?.click()}>
                          Remplacer
                        </button>
                        <input ref={logoInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={changeLogo} />
                      </span>
                    </Row>
                    <Row label="Nom affiché" htmlFor="en-nom">
                      <input id="en-nom" className="field-input" value={company.displayName} onChange={text("displayName")} />
                    </Row>
                    <Row label="Raison sociale" hint="Reprise dans les offres et les contrats" htmlFor="en-raison">
                      <input id="en-raison" className="field-input" value={company.legalName} onChange={text("legalName")} />
                    </Row>
                    <Row label="Site web" htmlFor="en-site">
                      <input id="en-site" className="field-input" value={company.website} onChange={text("website")} inputMode="url" />
                    </Row>
                    <Row label="Secteur et taille">
                      <span className="en-two">
                        <input aria-label="Secteur" className="field-input" value={company.sector} onChange={text("sector")} />
                        <input aria-label="Taille" className="field-input" value={company.size} onChange={text("size")} />
                      </span>
                    </Row>
                    <Row label="Sites" hint="Proposés comme lieu de travail dans les offres">
                      <ChipList items={company.sites} onChange={(sites) => updateCompany({ sites })} addLabel="Ajouter un site" itemName="le site" />
                    </Row>
                  </section>

                  <section className="en-sec" aria-labelledby="en-ai-h">
                    <h2 id="en-ai-h" className="t-section">
                      Ce que l’assistant dit de vous
                    </h2>
                    <span className="t-note muted en-sec__sub">L’assistant s’appuie sur ces textes pour rédiger les approches et les offres. Il ne les invente jamais.</span>
                    <Row label="Présentation courte" hint="Deux ou trois phrases, reprises dans les messages d’approche" htmlFor="en-pitch">
                      <textarea id="en-pitch" rows={4} className="field-input" value={company.pitch} onChange={text("pitch")} />
                    </Row>
                    <Row label="Ce qui fait venir les candidats" hint="Points forts mis en avant par l’assistant">
                      <ChipList items={company.strengths} onChange={(strengths) => updateCompany({ strengths })} addLabel="Ajouter" itemName="l’atout" />
                    </Row>
                    <Row label="Avantages" hint="Repris dans les offres" htmlFor="en-avant">
                      <textarea id="en-avant" rows={3} className="field-input" value={company.benefits} onChange={text("benefits")} />
                    </Row>
                    <Row label="Aperçu" hint="Ce que l’assistant en fait dans une approche">
                      <p className="en-preview" aria-live="polite">
                        <span className="hl-ai">{previewSentence(company)}</span>
                      </p>
                    </Row>
                  </section>
                </>
              )}

              {tab === "membres" && <Members company={company} update={updateCompany} />}

              {tab === "integrations" && (
                <section className="en-sec en-sec--first" aria-labelledby="en-int-h">
                  <h2 id="en-int-h" className="t-section">
                    Intégrations de l’entreprise
                  </h2>
                  <span className="t-note muted en-sec__sub">
                    Branchées une fois pour toute l’équipe. Chaque membre connecte ensuite son propre compte dans « <Link to="/compte">Mon compte</Link> ».
                  </span>
                  <Row label="Microsoft 365" hint="Outlook, e-mails d’offre, Teams">
                    <span className="en-status">
                      Autorisé pour {company.domain} · {userCount} comptes reliés
                    </span>
                  </Row>
                  <Row label="LinkedIn" hint="Approches et réponses">
                    <span className="en-status">
                      {recruiters} compte{recruiters > 1 ? "s" : ""} relié{recruiters > 1 ? "s" : ""}
                    </span>
                  </Row>
                  <Row label="DocuSign" hint="Signature des contrats">
                    <span className="en-stack">
                      <span className="en-status">Connecté</span>
                      {/* TODO(Q19): who signs for Diametral? */}
                      <label className="en-stack">
                        <span className="t-note muted">Signataire Diametral par défaut</span>
                        <input className="field-input" value={company.docusignSigner} onChange={text("docusignSigner")} />
                      </label>
                    </span>
                  </Row>
                </section>
              )}

              {tab === "modeles" && (
                <section className="en-sec en-sec--first" aria-labelledby="en-mod-h">
                  <h2 id="en-mod-h" className="t-section">
                    Modèles
                  </h2>
                  {/* TODO(Q17): Diametral's offer template; generic structure until then. */}
                  <TemplateRow
                    label="Lettre d’offre"
                    hint="Structure suivie par l’assistant"
                    empty="Aucun modèle · structure générique"
                    file={company.offerTemplate}
                    onChange={(offerTemplate) => updateCompany({ offerTemplate })}
                  />
                  <TemplateRow
                    label="Contrat de travail"
                    hint="Généré pour la signature DocuSign"
                    empty="Aucun modèle"
                    file={company.contractTemplate}
                    onChange={(contractTemplate) => updateCompany({ contractTemplate })}
                  />
                  <Row label="Seuil A Player" hint="Défini par l’entreprise pour tous les projets">
                    <span className="en-threshold">{A_PLAYER_THRESHOLD} % d’adéquation</span>
                  </Row>
                </section>
              )}
            </fieldset>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
