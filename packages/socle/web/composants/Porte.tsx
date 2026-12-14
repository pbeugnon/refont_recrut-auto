import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { SpeedwayLogo } from "./Logo";

// The door of the POC (packages/socle/api/acces.ts): when the server asks for the POC's password,
// nothing of the app is shown nor called before it. The candidate's page of the video room
// (/visio/<salle>) stays open: the candidate has no password. Without a server (static preview)
// or without POC_MOT_DE_PASSE, the door is open.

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

function Connexion({ onOpen }: { onOpen: () => void }) {
  const [motDePasse, setMotDePasse] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string>();

  useEffect(() => {
    document.title = "Connexion · Speedway";
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!motDePasse || envoi) return;
    setEnvoi(true);
    setErreur(undefined);
    try {
      const r = await fetch("/api/acces/connexion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motDePasse }),
      });
      if (r.ok) return onOpen();
      setErreur(r.status === 401 ? "Mot de passe incorrect." : "La connexion n’a pas abouti. Réessayez dans un instant.");
    } catch {
      setErreur("La connexion n’a pas abouti. Réessayez dans un instant.");
    }
    setEnvoi(false);
  };

  return (
    <main className="porte">
      <form className="porte__carte" onSubmit={submit}>
        <span className="porte__logo">
          <SpeedwayLogo />
        </span>
        <h1 className="h-sub">Accès au POC</h1>
        <p className="muted">Ce prototype contient uniquement des données fictives. Entrez le mot de passe qui vous a été communiqué.</p>
        <label htmlFor="porte-mdp" className="porte__label">
          Mot de passe
        </label>
        <input
          id="porte-mdp"
          className="field-input"
          type="password"
          autoComplete="current-password"
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          aria-invalid={!!erreur}
          aria-describedby={erreur ? "porte-erreur" : undefined}
          autoFocus
          required
        />
        {erreur && (
          <p id="porte-erreur" className="porte__erreur" role="alert">
            {erreur}
          </p>
        )}
        <button className="btn btn--primary" type="submit" disabled={!motDePasse || envoi}>
          {envoi ? "Vérification…" : "Entrer"}
        </button>
      </form>
    </main>
  );
}
