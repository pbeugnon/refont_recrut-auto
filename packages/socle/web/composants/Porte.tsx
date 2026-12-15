import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { IconCheck, IconError } from "./Icons";
import { SpeedwayMark } from "./Logo";
import "../../styles/connexion.css";

// The sign-in page (mockups 45 and 46) in front of the POC (packages/socle/api/acces.ts): when the
// server asks for the POC's password, nothing of the app is shown nor called before it. The
// candidate's page of the video room (/visio/<salle>) stays open: the candidate has no password.
// Without a server (static preview) or without POC_MOT_DE_PASSE, the door is open.
//
// What is real in the POC: the shared password, checked by the server, and « Rester connecté »
// (30-day cookie, else until the browser closes). The e-mail is asked as on the mockup but is
// neither sent nor checked (no accounts yet). Microsoft 365, the forgotten password, the access
// request, two-step verification and the interviewer's invitation (mockup 46) are not wired:
// their buttons say so instead of pretending.

type Etat = "lecture" | "ouverte" | "fermee";

export function Porte({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const candidate = pathname.startsWith("/visio/");
  const [etat, setEtat] = useState<Etat>(candidate ? "ouverte" : "lecture");

  useEffect(() => {
    if (candidate) return;
    let live = true;
    fetch("/api/acces/etat", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ protege?: boolean; connecte?: boolean }>) : undefined))
      .then((d) => live && setEtat(d?.protege && !d.connecte ? "fermee" : "ouverte"))
      .catch(() => live && setEtat("ouverte"));
    return () => {
      live = false;
    };
  }, [candidate]);

  if (etat === "ouverte") return <>{children}</>;
  if (etat === "lecture") return null;
  return <Connexion onOpen={() => setEtat("ouverte")} />;
}

/** What a button without a destination in the POC says, in the message area of the form. */
type Note = "microsoft" | "oubli" | "acces" | "confidentialite" | "aide";

const NOTES: Record<Note, string> = {
  microsoft:
    "La connexion Microsoft 365 n’est pas encore branchée : elle arrive avec l’application déclarée chez Diametral. En attendant, entrez votre e-mail et le mot de passe du POC.",
  oubli: "Ce POC a un seul mot de passe, partagé. Demandez-le à la personne qui vous a donné l’accès.",
  acces: "Les accès au POC sont donnés par l’équipe Speedway de Diametral. Écrivez à la personne qui vous a présenté le projet.",
  confidentialite:
    "Ce POC ne contient que des données fictives. Pendant un entretien, l’audio n’est jamais conservé : seule la transcription l’est, et seulement après accord.",
  aide: "Une question sur le POC : écrivez à la personne qui vous a donné l’accès.",
};

const isDiametral = (email: string) => /@diametral\.(com|fr)\s*$/i.test(email.trim());

function Connexion({ onOpen }: { onOpen: () => void }) {
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [rester, setRester] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<"refuse" | "reseau">();
  const [note, setNote] = useState<Note>();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Connexion · Speedway";
  }, []);

  const tell = (n: Note) => {
    setNote(n);
    if (n === "microsoft") emailRef.current?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !motDePasse || envoi) return;
    setEnvoi(true);
    setErreur(undefined);
    setNote(undefined);
    try {
      const r = await fetch("/api/acces/connexion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motDePasse, rester }),
      });
      if (r.ok) return onOpen();
      setErreur(r.status === 401 ? "refuse" : "reseau");
    } catch {
      setErreur("reseau");
    }
    setEnvoi(false);
    passwordRef.current?.focus();
  };

  return (
    <div className="cx">
      <section className="cx-side" aria-label="Speedway">
        <span className="cx-logo">
          <SpeedwayMark size={36} />
          <span>speedway</span>
        </span>
        <p className="cx-pitch">
          Qualifiez le besoin.
          <span> Trouvez qui peut vraiment le tenir.</span>
        </p>
        <div className="cx-demo" aria-hidden="true">
          <div className="cx-need">
            <span className="cx-need__eyebrow">Le besoin, tel que je le comprends</span>
            <span className="cx-need__title">Piloter la migration d’un entrepôt de données vers Snowflake</span>
            <dl className="cx-need__rows">
              <div>
                <dt>Ce qui manque</dt>
                <dd>Le pilotage et les choix d’architecture</dd>
              </div>
              <div>
                <dt>Démarrage</dt>
                <dd>Début janvier · 9 mois</dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd>750 à 850 € par jour</dd>
              </div>
            </dl>
            <ul className="cx-need__profiles">
              <li>
                <span>PO Data</span>
                <span>22 en base</span>
              </li>
              <li>
                <span>Architecte cloud data</span>
                <span>17 en base</span>
              </li>
              <li className="is-out">
                <s>PO classique</s>
                <span>déconseillé</span>
              </li>
            </ul>
          </div>
          <p className="cx-bubble">
            <span className="cx-bubble__avatar">r</span>
            Un PO classique risque de ne pas suffire. Qui tranche les choix techniques chez le client ?
          </p>
        </div>
        <p className="cx-tagline">Un outil Diametral pour les équipes de recrutement</p>
      </section>

      <main className="cx-main">
        <p className="cx-top">
          Pas encore de compte ?{" "}
          <button type="button" className="cx-link" onClick={() => tell("acces")}>
            Demander un accès
          </button>
        </p>

        <form className="cx-form" onSubmit={submit}>
          <h1 className="cx-title">Bon retour.</h1>
          <p className="cx-sub">Connectez-vous avec votre compte professionnel.</p>

          <button type="button" className="btn btn--primary cx-wide" onClick={() => tell("microsoft")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
            </svg>
            Se connecter avec Microsoft 365
          </button>
          <p className="cx-hint">Recommandé : votre agenda Outlook et Teams sont reliés en une fois.</p>

          <div className="cx-live" role="status" aria-live="polite">
            {note && <p className="cx-note">{NOTES[note]}</p>}
          </div>

          <p className="cx-sep">
            <span>ou avec votre e-mail</span>
          </p>

          <label className="cx-label" htmlFor="cx-email">
            Adresse e-mail professionnelle
          </label>
          <input
            ref={emailRef}
            id="cx-email"
            className="field-input cx-input"
            type="email"
            autoComplete="username"
            placeholder="prenom.nom@entreprise.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {isDiametral(email) && (
            <p className="cx-known">
              <IconCheck />
              <span>
                <b>Diametral</b> se connectera avec Microsoft 365 dès que l’application sera déclarée. Pour ce POC, entrez le mot de passe qui vous a été
                communiqué.
              </span>
            </p>
          )}

          {erreur && (
            <p className="cx-error" role="alert" id="cx-erreur">
              <IconError />
              <span>
                {erreur === "refuse"
                  ? "Le mot de passe ne correspond pas. Vérifiez-le, ou demandez-le à la personne qui vous a donné l’accès."
                  : "La connexion n’a pas abouti. Réessayez dans un instant."}
              </span>
            </p>
          )}

          <span className="cx-label-row">
            <label className="cx-label" htmlFor="cx-mdp">
              Mot de passe
            </label>
            <button type="button" className="cx-link" onClick={() => tell("oubli")}>
              Mot de passe oublié ?
            </button>
          </span>
          <span className="cx-password">
            <input
              ref={passwordRef}
              id="cx-mdp"
              className={`field-input cx-input${erreur === "refuse" ? " is-wrong" : ""}`}
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              aria-invalid={erreur === "refuse"}
              aria-describedby={erreur ? "cx-erreur" : undefined}
              required
            />
            <button
              type="button"
              className="cx-eye"
              onClick={() => setVisible((v) => !v)}
              aria-pressed={visible}
              aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {visible && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </span>

          <label className="cx-check">
            <input type="checkbox" checked={rester} onChange={(e) => setRester(e.target.checked)} />
            <span>Rester connecté sur cet appareil</span>
          </label>

          <button type="submit" className="btn btn--secondary cx-wide" disabled={envoi}>
            {envoi ? "Vérification…" : "Se connecter avec mon e-mail"}
          </button>
        </form>

        <footer className="cx-foot">
          <button type="button" className="cx-link" onClick={() => tell("confidentialite")}>
            Confidentialité
          </button>
          <button type="button" className="cx-link" onClick={() => tell("aide")}>
            Aide
          </button>
          <span lang="fr">Français</span>
        </footer>
      </main>
    </div>
  );
}
