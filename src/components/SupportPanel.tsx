import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { displayTitle } from "./portrait/Portrait";
import { IconClose, IconNext } from "./Icons";
import { ACCOUNT_EMAIL } from "../data/settings";
import { useStore } from "../data/store";

// 18 · Aide et support: side panel opened from « Aide et support » at the bottom of the
// sidebar, without leaving the current screen. Escape, the close button or a click on the
// dimmed page close it; the focus stays inside while it is open and goes back where it was.
// Sending is simulated (900 ms) and returns a request number.
// TODO(Q22): who receives the requests (team, mailbox, ticketing tool) and which delay to announce?

type Topic = "problem" | "question" | "suggestion" | "account";
const TOPICS: { value: Topic; label: string }[] = [
  { value: "problem", label: "Un problème" },
  { value: "question", label: "Une question" },
  { value: "suggestion", label: "Une suggestion" },
  { value: "account", label: "Mon compte ou mes accès" },
];

type Section = "guide" | "shortcuts" | "news";

const SHORTCUTS: { keys: string[]; text: string }[] = [
  { keys: ["⌘ K", "Ctrl K"], text: "Rechercher un profil, depuis n’importe quel écran" },
  { keys: ["↑", "↓"], text: "Se déplacer dans une liste de candidats ou de profils" },
  { keys: ["Entrée"], text: "Ouvrir le profil sélectionné" },
  { keys: ["R"], text: "Action principale du candidat sélectionné" },
  { keys: ["Suppr"], text: "Retirer le candidat sélectionné de la campagne" },
  { keys: ["Échap"], text: "Fermer un panneau ou un menu" },
  { keys: ["Maj", "Entrée"], text: "Aller à la ligne dans la conversation avec l’assistant" },
];

const MAX_BYTES = 10 * 1024 * 1024;

/** Path without any identifier: no candidate data leaves with the context. */
function screenOf(pathname: string): string {
  return pathname
    .replace(/\/(candidats|approche|messages|creneaux|profils|offres|offres-a-valider|entretiens|mes-entretiens|a-reprendre)\/(?!retires)[^/]+/g, "/$1/…")
    .replace(/\/+$/, "") || "/";
}

function browserOf(ua: string): string {
  const name = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navigateur inconnu";
  const version = ua.match(/(?:Edg|Firefox|Chrome|Version)\/(\d+)/)?.[1];
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "";
  return [name, version].filter(Boolean).join(" ") + (os ? ` sur ${os}` : "");
}

function requestNumber(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `RA-${ymd}-${String(Math.floor(1000 + Math.random() * 9000))}`;
}

function HelpLink({ id, open, onToggle, title, sub, children }: { id: string; open: boolean; onToggle: () => void; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="sp-q-wrap">
      <button type="button" className={`sp-q${open ? " is-open" : ""}`} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="sp-q__text">
          <b>{title}</b>
          <span className="t-note muted">{sub}</span>
        </span>
        <span aria-hidden="true" className="sp-q__chev">
          <IconNext />
        </span>
      </button>
      {open && (
        <div id={id} className="sp-q__body">
          {children}
        </div>
      )}
    </div>
  );
}

export function SupportPanel({ onClose, initialSection }: { onClose: () => void; /** Opens a help section directly (« Voir la liste des raccourcis »). */ initialSection?: Section }) {
  const location = useLocation();
  const { campaigns } = useStore();
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const uid = useId();

  const [section, setSection] = useState<Section | undefined>(initialSection);
  const [topic, setTopic] = useState<Topic>("problem");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState<string>();
  const [withContext, setWithContext] = useState(true);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string>();
  const [dragging, setDragging] = useState(false);

  // Focus: into the panel on open, back to the opener on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const trap = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || !panel.current) return;
    const els = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (!els.length) return;
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const campaignId = location.pathname.match(/^\/campagnes\/([^/]+)/)?.[1];
  const campaign = campaigns.find((c) => c.id === campaignId);
  const context = [
    { label: "Écran", value: screenOf(location.pathname) },
    { label: "Campagne", value: campaign ? displayTitle(campaign.title) ?? "Sans titre" : "aucune" },
    { label: "Navigateur", value: browserOf(navigator.userAgent) },
  ];

  const pickFile = (f: File | undefined) => {
    setFileError(undefined);
    if (!f) return setFile(undefined);
    if (!/^image\/(png|jpeg)$/.test(f.type)) return setFileError("Choisissez une image PNG ou JPG.");
    if (f.size > MAX_BYTES) return setFileError("Cette image dépasse 10 Mo.");
    setFile(f);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError("Décrivez ce qui se passe pour que le support puisse vous aider.");
      descRef.current?.focus();
      return;
    }
    setError(undefined);
    setSending(true);
    // Simulated: in the target product, POST to the support endpoint (Q22). The context holds
    // the screen, the campaign title and the browser only, never a candidate's content.
    setTimeout(() => {
      setSending(false);
      setSent(requestNumber());
    }, 900);
  };

  const reset = () => {
    setSent(undefined);
    setSubject("");
    setDescription("");
    setFile(undefined);
    setTopic("problem");
    setWithContext(true);
  };

  const toggle = (s: Section) => setSection((cur) => (cur === s ? undefined : s));

  return (
    <div className="sp-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`} className="sp-panel" onKeyDown={trap}>
        <div className="sp-head">
          <h1 id={`${uid}-t`} className="t-section">
            Aide et support
          </h1>
          <button ref={closeBtn} type="button" className="icon-btn icon-btn--44 sp-close" aria-label="Fermer" onClick={onClose}>
            <IconClose size={16} />
          </button>
        </div>

        <div className="sp-body">
          <div className="sp-links">
            <HelpLink id={`${uid}-guide`} open={section === "guide"} onToggle={() => toggle("guide")} title="Guide de démarrage" sub="Créer une campagne, approcher, suivre">
              <ol className="sp-steps">
                <li>Décrivez votre besoin à l’assistant : la fiche se remplit pendant que vous parlez.</li>
                <li>Lancez la recherche : seuls les A Players, à 95 % et plus, apparaissent dans la campagne.</li>
                <li>Relisez les brouillons d’approche, retouchez-les si besoin, puis envoyez-les.</li>
                <li>Suivez les réponses dans Messages : l’assistant les lit, vous pouvez toujours corriger sa lecture.</li>
              </ol>
            </HelpLink>
            <HelpLink id={`${uid}-keys`} open={section === "shortcuts"} onToggle={() => toggle("shortcuts")} title="Raccourcis clavier" sub="⌘K, navigation dans les listes…">
              <dl className="sp-keys">
                {SHORTCUTS.map((s) => (
                  <div key={s.text} className="sp-keys__row">
                    <dt>
                      {s.keys.map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="t-note muted">{s.keys[0] === "⌘ K" ? " ou " : " + "}</span>}
                          <kbd>{k}</kbd>
                        </span>
                      ))}
                    </dt>
                    <dd>{s.text}</dd>
                  </div>
                ))}
              </dl>
            </HelpLink>
            <HelpLink id={`${uid}-news`} open={section === "news"} onToggle={() => toggle("news")} title="Nouveautés" sub="Ce qui a changé récemment">
              <ul className="sp-news">
                <li>
                  <b>Base de profils</b> : retrouvez n’importe quel profil connu de Recrut’Auto, depuis n’importe quel écran avec ⌘K.
                </li>
                <li>
                  <b>Rendez-vous</b> : tous les entretiens à venir, les vôtres ou ceux de l’équipe.
                </li>
                <li>
                  <b>Monitoring</b> : l’activité de l’équipe et la composition de la base.
                </li>
              </ul>
            </HelpLink>
          </div>

          {sent ? (
            <div className="sp-sent" role="status">
              <h2 className="h-sub">Message envoyé</h2>
              <p style={{ margin: 0 }}>
                Demande n° <b>{sent}</b>. Réponse par e-mail à {ACCOUNT_EMAIL}, en général sous un jour ouvré.
              </p>
              <span className="t-note muted">Vous recevrez une copie de votre message.</span>
              <div className="sp-sent__actions">
                <button type="button" className="btn btn--primary btn--small" onClick={onClose}>
                  Fermer
                </button>
                <button type="button" className="link-btn link-btn--muted" onClick={reset}>
                  Nouvelle demande
                </button>
              </div>
            </div>
          ) : (
            <form id={`${uid}-form`} className="sp-form" onSubmit={submit} noValidate>
              <div className="sp-form__intro">
                <h2 className="h-sub">Contacter le support</h2>
                <span className="t-note muted">Réponse par e-mail à {ACCOUNT_EMAIL}, en général sous un jour ouvré.</span>
              </div>

              <fieldset className="sp-topics">
                <legend>Votre demande concerne</legend>
                <div className="sp-topics__list">
                  {TOPICS.map((t) => (
                    <label key={t.value} className={`sp-chip${topic === t.value ? " is-on" : ""}`}>
                      <input type="radio" name={`${uid}-topic`} value={t.value} checked={topic === t.value} onChange={() => setTopic(t.value)} />
                      <span>{t.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className="sp-field">
                <span>Objet</span>
                <input className="field-input" value={subject} onChange={(e) => setSubject(e.target.value)} />
              </label>

              <label className="sp-field">
                <span>Décrivez ce qui se passe</span>
                <textarea
                  ref={descRef}
                  rows={5}
                  className="field-input"
                  value={description}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${uid}-err` : undefined}
                  onChange={(e) => setDescription(e.target.value)}
                />
                {error && (
                  <span id={`${uid}-err`} className="sp-error">
                    {error}
                  </span>
                )}
              </label>

              <div className="sp-field">
                <span id={`${uid}-shot`}>
                  Capture d’écran <span className="t-note muted sp-optional">· facultatif</span>
                </span>
                {file ? (
                  <div className="sp-file">
                    <span className="sp-file__name">{file.name}</span>
                    <span className="t-note muted">{(file.size / 1024 / 1024).toFixed(1).replace(".", ",")} Mo</span>
                    <button type="button" className="link-btn link-btn--muted" onClick={() => pickFile(undefined)}>
                      Retirer
                    </button>
                  </div>
                ) : (
                  <label
                    className={`sp-drop${dragging ? " is-over" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      pickFile(e.dataTransfer.files[0]);
                    }}
                  >
                    <span className="sp-drop__main">Glissez une image ici, ou cliquez pour choisir</span>
                    <span className="t-note muted">PNG ou JPG, 10 Mo maximum</span>
                    <input type="file" accept="image/png,image/jpeg" aria-labelledby={`${uid}-shot`} onChange={(e) => pickFile(e.target.files?.[0])} />
                  </label>
                )}
                {fileError && <span className="sp-error">{fileError}</span>}
              </div>

              <label className="sp-context">
                <input type="checkbox" checked={withContext} onChange={(e) => setWithContext(e.target.checked)} />
                <span className="sp-context__text">
                  <b>Joindre le contexte</b>
                  <span className="t-note muted">Écran ouvert, campagne en cours, navigateur. Aucun contenu de candidat n’est envoyé.</span>
                  {withContext && (
                    <span className="t-note muted sp-context__values">{context.map((c) => `${c.label} : ${c.value}`).join(" · ")}</span>
                  )}
                </span>
              </label>
            </form>
          )}
        </div>

        {!sent && (
          <div className="sp-foot">
            <button type="submit" form={`${uid}-form`} className="btn btn--primary" disabled={sending} aria-disabled={sending}>
              {sending ? "Envoi…" : "Envoyer au support"}
            </button>
            <span className="t-note muted">Vous recevrez une copie de votre message.</span>
          </div>
        )}
      </div>
    </div>
  );
}
