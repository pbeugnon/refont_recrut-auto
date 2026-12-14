import { useOutlook } from "../../lib/outlook/useOutlook";

// The state of the recruiter's Outlook calendar, in the bar of 07 (Créneaux): simulated, to
// connect, connecting, or connected (whose calendar). Every action is a real button (≥ 44 px).

const ERRORS = {
  annule: "Connexion à Outlook annulée.",
  popup: "La fenêtre de connexion a été bloquée : autorisez les fenêtres pour ce site.",
  refuse: "Accès à l’agenda refusé dans Microsoft.",
  echec: "La connexion à Outlook a échoué.",
} as const;

export function OutlookStatus() {
  const o = useOutlook();
  if (!o.configured) return <span className="t-note muted">Agenda Outlook simulé</span>;
  if (o.session)
    return (
      <span className="t-note muted ol-status">
        Agenda Outlook connecté · {o.session.email || o.session.name}
        <button className="link-btn link-btn--muted ol-status__btn" onClick={o.disconnect}>
          Déconnecter
        </button>
      </span>
    );
  if (o.connecting)
    return (
      <span className="t-note muted ol-status" role="status">
        Connexion à Outlook dans la fenêtre Microsoft…
        <button className="link-btn link-btn--muted ol-status__btn" onClick={o.cancel}>
          Annuler
        </button>
      </span>
    );
  return (
    <span className="ol-status">
      {o.error && (
        <span className="t-note" role="alert">
          {ERRORS[o.error]}
        </span>
      )}
      <button className="btn btn--secondary btn--small ol-status__connect" onClick={() => void o.connect()}>
        Connecter mon agenda Outlook
      </button>
    </span>
  );
}
