import { useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { VideoTile } from "../composants/visio/VideoTile";
import { useSalle, visioAvailable } from "../lib/visio/useSalle";
import { isRoomName, type VisioMessage } from "../../domaine/visio/salle";

// The candidate's page of the Speedway video room (/visio/<salle>), opened from the link the
// recruiter sends. No account, no installation: the browser asks for the camera and microphone.
// The recording request of 08b is answered here; nothing is recorded before « J’accepte ».

type Step = "nom" | "salle" | "fin";

export function VisioCandidat() {
  const { salle: room = "" } = useParams();
  const valid = isRoomName(room);
  const [ready, setReady] = useState<boolean>();
  const [step, setStep] = useState<Step>("nom");
  const [name, setName] = useState("");
  const [request, setRequest] = useState<string>();
  const [answer, setAnswer] = useState<boolean>();
  const onMessage = useRef<(m: VisioMessage) => void>(() => undefined);
  const salle = useSalle({ room: valid && step !== "nom" ? room : undefined, name: name.trim(), role: "candidat", onMessage: (m) => onMessage.current(m) });

  useEffect(() => {
    void visioAvailable().then(setReady);
  }, []);
  useEffect(() => {
    document.title = "Entretien · Speedway";
  }, []);
  const joinRoom = salle.join;
  useEffect(() => {
    if (step === "salle") void joinRoom();
  }, [step, joinRoom]);

  // Arrived before the recruiter: the room opens with them; try again every 10 s.
  const closed = salle.error === "fermee";
  useEffect(() => {
    if (!closed) return;
    const t = window.setTimeout(() => void joinRoom(), 10_000);
    return () => window.clearTimeout(t);
  }, [closed, joinRoom]);

  onMessage.current = (m) => {
    if (m.type === "accord?") {
      setRequest(m.recruteur);
      setAnswer(undefined);
    }
    if (m.type === "fin") {
      salle.leave();
      setStep("fin");
    }
  };
  const reply = (ok: boolean) => {
    salle.send({ type: "accord", ok });
    setAnswer(ok);
    setRequest(undefined);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) setStep("salle");
  };
  const quit = () => {
    salle.leave();
    setStep("fin");
  };

  if (!valid || ready === false) {
    return (
      <main className="vc-page">
        <div className="vc-card" role="alert">
          <h1 className="h-sub">{valid ? "La visio n’est pas disponible pour le moment." : "Ce lien de visio n’est pas valide."}</h1>
          <p className="muted">Demandez un nouveau lien à la personne qui vous l’a envoyé.</p>
        </div>
      </main>
    );
  }

  if (step === "fin") {
    return (
      <main className="vc-page">
        <div className="vc-card" role="status">
          <h1 className="h-sub">L’entretien est terminé.</h1>
          <p className="muted">Merci pour cet échange. Vous pouvez fermer cette page.</p>
        </div>
      </main>
    );
  }

  if (step === "nom") {
    return (
      <main className="vc-page">
        <form className="vc-card" onSubmit={submit}>
          <h1 className="h-sub">Rejoindre votre entretien</h1>
          <p className="muted">Votre navigateur va demander l’accès à votre caméra et à votre micro. Rien n’est enregistré sans votre accord.</p>
          <label htmlFor="vc-name" className="vc-label">
            Votre prénom et votre nom
          </label>
          <input id="vc-name" className="field-input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          <button className="btn btn--primary" type="submit" disabled={!name.trim() || ready === undefined}>
            Rejoindre l’entretien
          </button>
        </form>
      </main>
    );
  }

  const local = salle.participants.find((p) => p.local);
  const others = salle.participants.filter((p) => !p.local);
  const down = !closed && (salle.state === "reconnecting" || salle.state === "disconnected" || salle.state === "error");
  return (
    <div className="bt-live">
      <header className="bt-live__bar">
        <span className="bt-live__state">{answer ? "Enregistrement accepté" : "Entretien · Speedway"}</span>
        <span style={{ flex: 1 }} />
        <button className="btn btn--small bt-btn-light" onClick={quit}>
          Quitter
        </button>
      </header>
      <main className="bt-live__main">
        <section className="bt-live__left" aria-label="Visio">
          <div className="bt-video">
            {down ? (
              <div className="bt-cut" role="alert">
                <span className="bt-state__title">La visio ne répond plus.</span>
                <div className="bt-actions">
                  <button
                    className="btn btn--small bt-btn-light"
                    onClick={() => {
                      salle.leave();
                      void salle.join();
                    }}
                  >
                    Réessayer
                  </button>
                </div>
              </div>
            ) : (
              <div className="bt-tiles bt-tiles--two">
                {others[0] ? (
                  <VideoTile p={others[0]} label={others[0].name} big tone="other" />
                ) : (
                  <div className="bt-tile bt-tile--big bt-tile--waiting" role="status">
                    <span className="bt-state__title">{closed
                        ? "La salle s’ouvre quand la personne qui mène l’entretien arrive. Cette page se met à jour toute seule."
                        : salle.state === "connected"
                          ? "L’entretien commence dès que la personne qui le mène arrive."
                          : "Connexion…"}</span>
                  </div>
                )}
                <div className="bt-tiles__side">
                  {others.slice(1).map((p) => (
                    <VideoTile key={p.id} p={p} label={p.name} tone="other" />
                  ))}
                  {local && <VideoTile p={local} label="Vous" tone="me" />}
                </div>
              </div>
            )}
            <div className="bt-controls">
              <button className="bt-round" aria-pressed={!local?.micOn} aria-label={local?.micOn ? "Couper le micro" : "Rétablir le micro"} onClick={() => void salle.setMic(!local?.micOn)}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  {!local?.micOn && <path d="m2 2 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
                </svg>
              </button>
              <button className="bt-round" aria-pressed={!local?.camOn} aria-label={local?.camOn ? "Couper la caméra" : "Rétablir la caméra"} onClick={() => void salle.setCam(!local?.camOn)}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="1.5" y="4" width="9" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="m10.5 7 4-2.2v6.4l-4-2.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  {!local?.camOn && <path d="m2 2 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
                </svg>
              </button>
              {salle.error === "micro" && <span className="t-note">Micro inaccessible : autorisez-le dans votre navigateur.</span>}
            </div>
          </div>
        </section>
        <aside className="bt-live__side" aria-label="Enregistrement">
          {request ? (
            <div className="bt-consent" role="alertdialog" aria-labelledby="vc-consent" aria-describedby="vc-consent-text">
              <h1 className="h-sub" id="vc-consent">
                {request} demande votre accord pour enregistrer l’entretien
              </h1>
              <p className="muted" id="vc-consent-text" style={{ margin: 0 }}>
                L’entretien est transcrit par Speedway. La transcription sert uniquement au compte rendu de cet entretien ; le son n’est pas conservé. Si vous
                refusez, l’entretien a lieu normalement, sans enregistrement.
              </p>
              <div className="bt-actions">
                <button className="btn btn--primary" onClick={() => reply(true)}>
                  J’accepte
                </button>
                <button className="btn btn--secondary" onClick={() => reply(false)}>
                  Je refuse
                </button>
              </div>
            </div>
          ) : (
            <div className="bt-consent" role="status">
              <h1 className="h-sub">Enregistrement</h1>
              <p className="muted" style={{ margin: 0 }}>
                {answer === undefined
                  ? "Rien n’est enregistré. Si l’entretien doit être transcrit, la demande s’affichera ici."
                  : answer
                    ? "Vous avez accepté : l’entretien est transcrit pour son compte rendu. Le son n’est pas conservé."
                    : "Vous avez refusé : l’entretien a lieu sans enregistrement."}
              </p>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
