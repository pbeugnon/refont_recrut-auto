import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../../../packages/socle/web/composants/AppShell";
import { IconCheck } from "../../../packages/socle/web/composants/Icons";
import { SupportPanel } from "../../../packages/socle/web/composants/SupportPanel";
import { useToast } from "../../../packages/socle/web/composants/Toast";
import { Segments, Switch, readImage, useSavedFlash } from "../../../packages/socle/web/composants/transverse/controls";
import { ACCOUNT_EMAIL, useSettings, type AccountSettings, type NotifEvent } from "../../../packages/socle/web/data/settings";
import { CURRENT_USER } from "../../../packages/socle/domaine/data/user";

// 16 · Mon compte et préférences. Saved automatically (data/settings.tsx), no « Enregistrer ».
// Connections are simulated: « Déconnecter » / « Connecter » only change the stored state.

const SECTIONS = [
  { id: "ac-profil", label: "Profil" },
  { id: "ac-cx", label: "Connexions" },
  { id: "ac-ia", label: "Assistant et messages" },
  { id: "ac-notif", label: "Notifications" },
  { id: "ac-aff", label: "Affichage" },
] as const;

const NOTIFS: { key: NotifEvent; label: string; aria: string }[] = [
  { key: "reply", label: "Un candidat répond", aria: "un candidat répond" },
  { key: "decision", label: "Un intervieweur a décidé", aria: "un intervieweur a décidé" },
  { key: "offer", label: "Une offre est validée ou signée", aria: "offre validée ou signée" },
  { key: "asideBack", label: "Un candidat mis de côté revient", aria: "retour d’un candidat mis de côté" },
];

function Row({ id, label, hint, children, htmlFor }: { id: string; label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  const inner = (
    <>
      <b id={id}>{label}</b>
      {hint && (
        <span id={`${id}-hint`} className="t-note muted">
          {hint}
        </span>
      )}
    </>
  );
  return (
    <div className="ac-row">
      {htmlFor ? (
        <label className="ac-lab" htmlFor={htmlFor}>
          {inner}
        </label>
      ) : (
        <span className="ac-lab">{inner}</span>
      )}
      <div className="ac-ctl">{children}</div>
    </div>
  );
}

function Connection({ logo, name, sub, connected, onToggle }: { logo: string; name: string; sub: string; connected: boolean; onToggle: () => void }) {
  const [busy, setBusy] = useState(false);
  const connect = () => {
    setBusy(true);
    // Simulated authorisation (OAuth with Microsoft or LinkedIn in the target product).
    setTimeout(() => {
      setBusy(false);
      onToggle();
    }, 900);
  };
  return (
    <div className="ac-cx">
      <span className="ac-cx__logo" aria-hidden="true">
        {logo}
      </span>
      <span className="ac-lab">
        <b>{name}</b>
        <span className="t-note muted">{sub}</span>
      </span>
      <span className="ac-cx__state">
        {connected ? (
          <>
            <span className="ac-ok">
              <IconCheck />
              Connecté
            </span>
            <button type="button" className="link-btn link-btn--muted" onClick={onToggle} aria-label={`Déconnecter ${name}`}>
              Déconnecter
            </button>
          </>
        ) : (
          <>
            <span className="t-note muted">Non connecté</span>
            <button type="button" className="row-btn" onClick={connect} disabled={busy} aria-label={`Connecter ${name}`}>
              {busy ? "Connexion…" : "Connecter"}
            </button>
          </>
        )}
      </span>
    </div>
  );
}

export function Compte() {
  const { account, company, updateAccount, savedAt } = useSettings();
  const toast = useToast();
  const saved = useSavedFlash(savedAt);
  const [current, setCurrent] = useState<string>(SECTIONS[0].id);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  // The anchor of the section being read is highlighted in the left summary.
  useEffect(() => {
    const root = scroller.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (items) => {
        for (const it of items) visible.set(it.target.id, it.isIntersecting);
        const first = SECTIONS.find((s) => visible.get(s.id));
        if (first) setCurrent(first.id);
      },
      { root, rootMargin: "0px 0px -60% 0px" },
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  const goTo = (e: MouseEvent, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || account.reduceMotion;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    el.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    setCurrent(id);
  };

  const set = <K extends keyof AccountSettings>(k: K) => (v: AccountSettings[K]) => updateAccount({ [k]: v } as Partial<AccountSettings>);
  const text = (k: "firstName" | "lastName" | "jobTitle" | "signature" | "followUpTime") => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    updateAccount({ [k]: e.target.value });

  const toggleConnection = (k: "linkedin" | "microsoft", name: string) => {
    const was = account.connections[k];
    updateAccount({ connections: { ...account.connections, [k]: !was } });
    if (was) {
      toast({
        text: `${name} déconnecté.`,
        action: { label: "Annuler", onClick: () => updateAccount({ connections: { ...account.connections, [k]: true } }) },
      });
    }
  };

  const setNotif = (key: NotifEvent, channel: "email" | "teams", value: boolean) =>
    updateAccount({ notifications: { ...account.notifications, [key]: { ...account.notifications[key], [channel]: value } } });

  const changePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      updateAccount({ photo: await readImage(f) });
    } catch {
      toast({ text: "Choisissez une image de moins de 1,5 Mo." });
    }
  };

  const initials = `${account.firstName.trim()[0] ?? ""}${account.lastName.trim()[0] ?? ""}`.toUpperCase() || "?";

  return (
    <AppShell mobileTitle="Mon compte">
      <main className="page" ref={scroller}>
        <div className="ac">
          <nav aria-label="Sections du compte" className="ac-nav">
            <div className="ac-nav__list">
              {SECTIONS.map((s) => (
                <a key={s.id} href={`#${s.id}`} aria-current={current === s.id ? "true" : undefined} onClick={(e) => goTo(e, s.id)}>
                  {s.label}
                </a>
              ))}
              <Link to="/entreprise" className="ac-nav__org">
                Entreprise · {company.displayName} <span aria-hidden="true">›</span>
              </Link>
            </div>
          </nav>

          <form className="ac-form" onSubmit={(e) => e.preventDefault()}>
            <div className="ac-intro">
              <h1 className="t-title">Mon compte</h1>
              <span className="t-note muted">
                Les changements sont enregistrés automatiquement.
                <span role="status" className="ac-saved">
                  {saved ? " Enregistré." : ""}
                </span>
              </span>
            </div>

            <section id="ac-profil" className="ac-sec ac-sec--first" aria-labelledby="ac-profil-h">
              <h2 id="ac-profil-h" className="t-section" tabIndex={-1}>
                Profil
              </h2>
              <div className="ac-photo">
                <span className="ac-photo__img" aria-hidden="true">
                  {account.photo ? <img src={account.photo} alt="" /> : initials}
                </span>
                <button type="button" className="row-btn" onClick={() => photoInput.current?.click()}>
                  Changer la photo
                </button>
                <input ref={photoInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={changePhoto} />
              </div>
              <Row id="ac-l-prenom" label="Prénom" hint="Utilisé par l’assistant pour vous saluer" htmlFor="ac-prenom">
                <input id="ac-prenom" className="field-input" value={account.firstName} onChange={text("firstName")} autoComplete="given-name" />
              </Row>
              <Row id="ac-l-nom" label="Nom" htmlFor="ac-nom">
                <input id="ac-nom" className="field-input" value={account.lastName} onChange={text("lastName")} autoComplete="family-name" />
              </Row>
              <Row id="ac-l-fonction" label="Fonction affichée" hint="Visible des candidats dans vos messages" htmlFor="ac-fonction">
                <input id="ac-fonction" className="field-input" value={account.jobTitle} onChange={text("jobTitle")} />
              </Row>
              <Row id="ac-l-mail" label="E-mail" hint="Géré par votre organisation">
                <span className="muted">{ACCOUNT_EMAIL}</span>
              </Row>
              <Row id="ac-l-role" label="Rôle" hint="Défini par un administrateur">
                <span className="pill pill--outline">{CURRENT_USER.role}</span>
              </Row>
            </section>

            <section id="ac-cx" className="ac-sec" aria-labelledby="ac-cx-h">
              <h2 id="ac-cx-h" className="t-section" tabIndex={-1}>
                Connexions
              </h2>
              <span className="t-note muted ac-sec__sub">Les services que Speedway utilise en votre nom.</span>
              <Connection
                logo="in"
                name="LinkedIn"
                sub="Approches et réponses des candidats"
                connected={account.connections.linkedin}
                onToggle={() => toggleConnection("linkedin", "LinkedIn")}
              />
              <Connection
                logo="O"
                name="Microsoft 365"
                sub="Agenda Outlook, e-mails d’offre, visio Teams"
                connected={account.connections.microsoft}
                onToggle={() => toggleConnection("microsoft", "Microsoft 365")}
              />
              <div className="ac-cx">
                <span className="ac-cx__logo" aria-hidden="true">
                  D
                </span>
                <span className="ac-lab">
                  <b>DocuSign</b>
                  <span className="t-note muted">Signature des contrats</span>
                </span>
                <span className="t-note muted">Géré par votre organisation</span>
              </div>
            </section>

            <section id="ac-ia" className="ac-sec" aria-labelledby="ac-ia-h">
              <h2 id="ac-ia-h" className="t-section" tabIndex={-1}>
                Assistant et messages
              </h2>
              <Row id="ac-l-ton" label="Ton des messages d’approche" hint="Le style des brouillons rédigés pour vous">
                <Segments
                  name="ac-ton"
                  labelledBy="ac-l-ton"
                  describedBy="ac-l-ton-hint"
                  value={account.tone}
                  onChange={set("tone")}
                  options={[
                    { value: "warm", label: "Chaleureux" },
                    { value: "direct", label: "Direct" },
                    { value: "formal", label: "Formel" },
                  ]}
                />
              </Row>
              <Row id="ac-l-vous" label="Vouvoiement" hint="Dans les messages aux candidats">
                <Segments
                  name="ac-vous"
                  labelledBy="ac-l-vous"
                  describedBy="ac-l-vous-hint"
                  value={account.address}
                  onChange={set("address")}
                  options={[
                    { value: "vous", label: "Vous" },
                    { value: "tu", label: "Tu" },
                  ]}
                />
              </Row>
              <Row id="ac-l-sign" label="Signature des messages" htmlFor="ac-sign">
                <textarea id="ac-sign" rows={2} className="field-input ac-sign" value={account.signature} onChange={text("signature")} />
              </Row>
              <Row id="ac-l-heure" label="Heure d’envoi des relances automatiques" hint="Jours ouvrés uniquement" htmlFor="ac-heure">
                <input id="ac-heure" type="time" className="field-input ac-time" value={account.followUpTime} onChange={text("followUpTime")} aria-describedby="ac-l-heure-hint" />
              </Row>
              <Row id="ac-l-bloc" label="Bloquer les créneaux proposés" hint="Jusqu’à la réponse du candidat, dans votre agenda">
                <Switch checked={account.blockSlots} onChange={set("blockSlots")} labelledBy="ac-l-bloc" describedBy="ac-l-bloc-hint" />
              </Row>
            </section>

            <section id="ac-notif" className="ac-sec" aria-labelledby="ac-notif-h">
              <h2 id="ac-notif-h" className="t-section" tabIndex={-1}>
                Notifications
              </h2>
              <table className="ac-notif">
                <caption className="sr-only">Notifications par événement, par e-mail et dans Teams</caption>
                <thead>
                  <tr>
                    <th scope="col">Quand</th>
                    <th scope="col">E-mail</th>
                    <th scope="col">Teams</th>
                  </tr>
                </thead>
                <tbody>
                  {NOTIFS.map((n) => (
                    <tr key={n.key}>
                      <th scope="row">{n.label}</th>
                      <td>
                        <input
                          type="checkbox"
                          checked={account.notifications[n.key].email}
                          onChange={(e) => setNotif(n.key, "email", e.target.checked)}
                          aria-label={`E-mail : ${n.aria}`}
                        />
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          checked={account.notifications[n.key].teams}
                          onChange={(e) => setNotif(n.key, "teams", e.target.checked)}
                          aria-label={`Teams : ${n.aria}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Row id="ac-l-matin" label="Résumé du matin" hint="Ce qui vous attend aujourd’hui, par e-mail à 8 h 30">
                <Switch checked={account.morningDigest} onChange={set("morningDigest")} labelledBy="ac-l-matin" describedBy="ac-l-matin-hint" />
              </Row>
            </section>

            <section id="ac-aff" className="ac-sec" aria-labelledby="ac-aff-h">
              <h2 id="ac-aff-h" className="t-section" tabIndex={-1}>
                Affichage
              </h2>
              <Row id="ac-l-theme" label="Thème" hint="Le mode sombre est à l’étude">
                {/* TODO(Q9): dark mode, once the screens are validated. */}
                <Segments
                  name="ac-theme"
                  labelledBy="ac-l-theme"
                  describedBy="ac-l-theme-hint"
                  value={account.theme}
                  onChange={set("theme")}
                  options={[
                    { value: "light", label: "Clair" },
                    { value: "dark", label: "Sombre", disabled: true, title: "Le mode sombre est à l’étude" },
                    { value: "system", label: "Comme le système", disabled: true, title: "Le mode sombre est à l’étude" },
                  ]}
                />
              </Row>
              <Row id="ac-l-dens" label="Densité des listes" hint="Candidats, base de profils, messages">
                {/* Q3: answer while waiting for the real volumes. Applied as `data-density` on <html>. */}
                <Segments
                  name="ac-dens"
                  labelledBy="ac-l-dens"
                  describedBy="ac-l-dens-hint"
                  value={account.density}
                  onChange={set("density")}
                  options={[
                    { value: "comfortable", label: "Confortable" },
                    { value: "compact", label: "Compacte" },
                  ]}
                />
              </Row>
              <Row id="ac-l-anim" label="Réduire les animations" hint="Suit aussi le réglage de votre système">
                <Switch checked={account.reduceMotion} onChange={set("reduceMotion")} labelledBy="ac-l-anim" describedBy="ac-l-anim-hint" />
              </Row>
              <Row id="ac-l-keys" label="Raccourcis clavier">
                <button type="button" className="link-btn ac-keys" onClick={() => setShortcutsOpen(true)}>
                  Voir la liste des raccourcis
                </button>
              </Row>
            </section>

            <div className="ac-out">
              <button
                type="button"
                className="btn btn--secondary btn--small ac-out__btn"
                onClick={() => toast({ text: "Démo : la déconnexion n’est pas simulée, la session reste ouverte." })}
              >
                Se déconnecter
              </button>
            </div>
          </form>
        </div>
      </main>
      {shortcutsOpen && <SupportPanel initialSection="shortcuts" onClose={() => setShortcutsOpen(false)} />}
    </AppShell>
  );
}
