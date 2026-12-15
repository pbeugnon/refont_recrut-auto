import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation, useParams } from "react-router-dom";
import { SpeedwayLogo } from "../../../../packages/socle/web/composants/Logo";
import { formatTime } from "../../../../packages/socle/domaine/dates";
import { VideoTile } from "../composants/visio/VideoTile";
import { CamButton, LevelMeter, MicButton, Preview } from "../composants/visio/Sas";
import { useApercu } from "../lib/visio/appareils";
import { useSalle, visioAvailable } from "../lib/visio/useSalle";
import { isRoomName, readSalleInfo, type SalleInfo, type VisioMessage } from "../../domaine/visio/salle";
import "../styles/sas.css";

// The candidate's page of the Speedway video room (/visio/<salle>), opened from the link the
// recruiter sends. No account, no installation. First the waiting room (maquette 48): the
// company and the job, the candidate's own image and sound, who they will meet; the page joins
// the room without camera nor micro and tells the recruiter the test went well (« pret »). When
// the recruiter lets them in (« entrer »), camera and micro go live. The recording request of
// 08b is answered here; nothing is recorded before « J'accepte ».
// The link carries the waiting room's content after « # » (never sent to a server); an older
// link without it shows a plain waiting room after asking the name.

type Step = "nom" | "attente" | "entretien" | "fin";

const initialsOf = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
const firstOf = (name: string) => name.trim().split(/\s+/)[0] ?? "";

function useNow(every = 20_000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

export function VisioCandidat() {
  const { salle: room = "" } = useParams();
  const { hash } = useLocation();
  const info = useMemo(() => readSalleInfo(hash), [hash]);
  const valid = isRoomName(room);
  const [available, setAvailable] = useState<boolean>();
  const [step, setStep] = useState<Step>(info ? "attente" : "nom");
  const [name, setName] = useState(info?.prenom ?? "");
  const [request, setRequest] = useState<string>();
  const [answer, setAnswer] = useState<boolean>();
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const inRoom = step === "attente" || step === "entretien";
  const salle = useSalle({ room: valid && inRoom ? room : undefined, name: name.trim(), role: "candidat", publish: false, onMessage: (m) => onMessage.current(m) });
  // The preview stops when the interview opens: LiveKit takes the camera and micro over.
  const a = useApercu({ camOn: step === "attente" && camOn, micOn: step === "attente" && micOn });

  useEffect(() => {
    void visioAvailable().then(setAvailable);
  }, []);
  useEffect(() => {
    document.title = info ? `Entretien · ${info.entreprise}` : "Entretien · Speedway";
  }, [info]);
  const joinRoom = salle.join;
  useEffect(() => {
    if (step === "attente") void joinRoom();
  }, [step, joinRoom]);

  // Arrived before the recruiter: the room opens with them; try again every 10 s.
  const closed = salle.error === "fermee";
  useEffect(() => {
    if (!closed) return;
    const t = window.setTimeout(() => void joinRoom(), 10_000);
    return () => window.clearTimeout(t);
  }, [closed, joinRoom]);

  // Tell the recruiter how the test goes (again when they arrive, and on each change).
  const testOk = { micro: micOn && a.micro && a.heard, camera: camOn && a.camera };
  const recruiterHere = salle.participants.some((p) => !p.local && p.role === "recruteur");
  const send = salle.send;
  useEffect(() => {
    if (step === "attente" && salle.state === "connected") send({ type: "pret", ...testOk });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, salle.state, recruiterHere, testOk.micro, testOk.camera, send]);

  const onMessage = useRef<(m: VisioMessage) => void>(() => undefined);
  const goLive = salle.goLive;
  const setMic = salle.setMic;
  const setCam = salle.setCam;
  onMessage.current = (m) => {
    if (m.type === "entrer" && step === "attente") {
      setStep("entretien");
      // The choices of the waiting room are kept: a micro or camera turned off stays off.
      void goLive().then(async () => {
        if (!micOn) await setMic(false);
        if (!camOn) await setCam(false);
      });
    }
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
    if (name.trim()) setStep("attente");
  };
  const quit = () => {
    salle.leave();
    setStep("fin");
  };

  if (!valid || available === false) {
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
          <button className="btn btn--primary" type="submit" disabled={!name.trim() || available === undefined}>
            Rejoindre l’entretien
          </button>
        </form>
      </main>
    );
  }

  if (step === "attente") {
    return (
      <WaitingRoom
        info={info}
        name={name.trim()}
        closed={closed}
        lost={salle.state === "error" && !closed}
        retry={() => {
          salle.leave();
          void salle.join();
        }}
        preview={
          <>
            <Preview a={a} camOn={camOn} initials={initialsOf(name)} tone="candidate" />
            {a.erreur === "refuse" && (
              <p className="sas-alert" role="alert">
                Le navigateur bloque la caméra et le micro. Autorisez-les avec l’icône à gauche de l’adresse : l’entretien en a besoin.
              </p>
            )}
            <div className="vw-card__row">
              <MicButton on={micOn} onClick={() => setMicOn((v) => !v)} />
              <CamButton on={camOn} onClick={() => setCamOn((v) => !v)} />
              <LevelMeter a={a} micOn={micOn} compact />
            </div>
          </>
        }
      />
    );
  }

  // ---------- In the interview ----------
  const local = salle.participants.find((p) => p.local);
  const others = salle.participants.filter((p) => !p.local);
  const down = salle.state === "reconnecting" || salle.state === "disconnected" || salle.state === "error";
  return (
    <div className="bt-live">
      <header className="bt-live__bar">
        <span className="bt-live__state">{answer ? "Enregistrement accepté" : info ? `Entretien · ${info.entreprise}` : "Entretien · Speedway"}</span>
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
                      setStep("attente");
                    }}
                  >
                    Revenir en salle d’attente
                  </button>
                </div>
              </div>
            ) : (
              <div className="bt-tiles bt-tiles--two">
                {others[0] ? (
                  <VideoTile p={others[0]} label={others[0].name} big tone="other" />
                ) : (
                  <div className="bt-tile bt-tile--big bt-tile--waiting" role="status">
                    <span className="bt-state__title">{salle.state === "connected" ? "L’entretien commence dès que la personne qui le mène arrive." : "Connexion…"}</span>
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
              <MicButton on={!!local?.micOn} onClick={() => void salle.setMic(!local?.micOn)} />
              <CamButton on={!!local?.camOn} onClick={() => void salle.setCam(!local?.camOn)} />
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

/** Maquette 48. Without `info` (an older link), the same room without the company's content. */
function WaitingRoom({ info, name, closed, lost, retry, preview }: { info?: SalleInfo; name: string; closed: boolean; lost: boolean; retry: () => void; preview: JSX.Element }) {
  const now = useNow();
  const lead = info?.equipe[0];
  const leadFirst = lead ? firstOf(lead.nom) : undefined;
  const min = info?.debut ? Math.round((info.debut - now) / 60_000) : undefined;
  const when =
    min === undefined || min < 1 || min > 90
      ? "Vous n’avez rien à faire : l’entretien s’ouvrira tout seul."
      : `Dans ${min} minute${min > 1 ? "s" : ""} · vous n’avez rien à faire, l’entretien s’ouvrira tout seul.`;
  const facts = info
    ? [
        info.secteur && { title: info.secteur, text: `le métier de ${info.entreprise}` },
        info.lieu && { title: info.lieu, text: "le lieu du poste" },
        info.contrat && { title: info.contrat, text: "le contrat proposé" },
        { title: `Entretien ${info.n} sur 3`, text: `${info.minutes} minutes avec ${info.equipe.map((p) => firstOf(p.nom)).join(" et ")}` },
      ].filter((f): f is { title: string; text: string } => !!f)
    : [];

  return (
    <div className="vw">
      <header className="vw-bar">
        <span aria-hidden="true" className="vw-bar__mark">
          {(info?.entreprise ?? "S")[0]?.toUpperCase()}
        </span>
        <span className="vw-bar__who">
          <b>{info?.entreprise ?? "Votre entretien"}</b>
          {info && <span className="t-note muted">Entretien pour le poste de {info.poste}</span>}
        </span>
        <span className="vw-bar__secure">
          <span>Salle d’attente sécurisée par</span>
          <span>
            <SpeedwayLogo />
          </span>
        </span>
      </header>
      <main className="vw-main">
        <section className="vw-left" aria-labelledby="vw-hello">
          <h1 id="vw-hello" className="vw-hello">
            Bonjour {info?.prenom ?? firstOf(name)}, merci d’être là.
          </h1>
          <p className="vw-intro">
            {leadFirst ? `${leadFirst} vous fait entrer dans un instant.` : "La personne qui mène l’entretien vous fait entrer dans un instant."}
            {info ? " En attendant, voici le poste et l’équipe que vous pourriez rejoindre." : ""}
          </p>
          {info && (
            <>
              <div className="vw-hero">
                <span className="vw-hero__kicker">{info.entreprise}</span>
                <h2>{info.poste}</h2>
                {info.presentation && <p>{info.presentation}</p>}
              </div>
              <div className="vw-facts">
                {facts.map((f) => (
                  <div key={f.title} className="vw-fact">
                    <b>{f.title}</b>
                    <span>{f.text}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
        <aside className="vw-right">
          <div className="vw-status" role="status">
            {lost ? (
              <>
                <h2>La connexion ne répond pas.</h2>
                <p>Vérifiez votre réseau, puis réessayez.</p>
                <button className="btn btn--small bt-btn-light" style={{ marginTop: 12 }} onClick={retry}>
                  Réessayer
                </button>
              </>
            ) : (
              <>
                <span className="vw-status__who">{leadFirst ? `${leadFirst} va vous faire entrer` : "On va vous faire entrer"}</span>
                <h2>{info?.debut ? `Début prévu à ${formatTime(info.debut)}` : "Vous êtes en salle d’attente"}</h2>
                <p>{closed ? `${when.replace(/\.$/, "")}, dès l’ouverture de la salle.` : when}</p>
              </>
            )}
          </div>
          <section className="vw-card" aria-labelledby="vw-me">
            <h2 id="vw-me">Votre image et votre son</h2>
            {preview}
          </section>
          <section className="vw-card" aria-labelledby="vw-itw">
            <h2 id="vw-itw">Votre entretien</h2>
            {info && (
              <ul className="sas-people">
                {info.equipe.map((p, k) => (
                  <li key={p.nom} className="sas-person">
                    <span aria-hidden="true" className={`sas-av${k === 0 ? " sas-av--ink" : ""}`}>
                      {initialsOf(p.nom)}
                    </span>
                    <span className="sas-person__who">
                      <b>{p.nom}</b>
                      <span className="t-note muted">{p.titre}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {info && <p>{info.minutes} minutes · votre parcours, vos expériences, vos questions sur le poste.</p>}
            <p className="t-note muted">
              À l’entrée, on vous demandera si l’entretien peut être enregistré pour en faire le compte rendu. Vous pouvez refuser, cela ne change rien à la suite.
            </p>
          </section>
        </aside>
      </main>
    </div>
  );
}
