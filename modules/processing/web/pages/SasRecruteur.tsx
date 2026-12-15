import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { SpeedwayLogo } from "../../../../packages/socle/web/composants/Logo";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { firstName } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { Interview } from "../../../../packages/socle/domaine/data/pipeline/types";
import { fullName, member, memberInitials } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/web/data/user";
import { formatTime } from "../../../../packages/socle/domaine/dates";
import { initials } from "../../../scoring/contrat";
import { useInterviewContext } from "../lib/beta/interviews";
import { MissingInterview } from "./EntretienPrep";
import { jouerSonTest, useApercu, useAppareils, useConnexion } from "../lib/visio/appareils";
import { autoAdmit, setAutoAdmit } from "../lib/visio/admission";
import { saveDevices, savedDevices, useSalle, visioAvailable } from "../lib/visio/useSalle";
import { newRoomName, type VisioMessage } from "../../domaine/visio/salle";
import { CamButton, LevelMeter, MicButton, Preview, startLabel } from "../composants/visio/Sas";
import "../styles/sas.css";

// 08a · Sas du recruteur (maquette 47), before « Entrer dans l'entretien »: the recruiter checks
// camera, micro, speaker and connection, sees who is already in the waiting room, rereads what to
// keep in mind, and chooses whether the candidate comes in as soon as they arrive. With LiveKit,
// the page joins the room without camera nor micro (presence only): that opens the room, so the
// candidate's waiting room connects. The chosen devices are used by the interview screen.

type SonTest = "a-faire" | "joue" | "entendu" | "pas-entendu";

function useNow(every = 20_000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

function Check({ ok, label, value }: { ok: boolean; label: string; value: string }) {
  return (
    <li className="sas-check">
      <span aria-hidden="true" className={`sas-check__icon${ok ? " is-ok" : ""}`}>
        {ok ? (
          <svg width="12" height="12" viewBox="0 0 14 14">
            <path d="m3 7.3 2.6 2.5L11 4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          "·"
        )}
      </span>
      <span className="sas-check__label">{label}</span>
      <span className="sas-check__value">{value}</span>
    </li>
  );
}

function Sas({ i, c, x, previous }: { i: Interview; c: Campaign; x: Candidate; previous: Interview[] }) {
  const navigate = useNavigate();
  const { dispatchPipeline } = usePipeline();
  const first = firstName(x.name);
  const interviewer = member(i.interviewerId);
  const title = displayTitle(c.title) ?? "Entretien";
  const now = useNow();

  // ---------- Devices and preview ----------
  const saved = useMemo(() => savedDevices(), []);
  const [video, setVideo] = useState(saved.video);
  const [audio, setAudio] = useState(saved.audio);
  const [speaker, setSpeaker] = useState(saved.speaker);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const a = useApercu({ video, audio, camOn, micOn });
  const devices = useAppareils(a.ready);
  const link = useConnexion();
  const [son, setSon] = useState<SonTest>("a-faire");
  const playTest = () => {
    setSon("joue");
    void jouerSonTest(speaker).then(() => setSon((s) => (s === "joue" ? "joue" : s)));
  };

  // ---------- The room: presence only ----------
  const [real, setReal] = useState<boolean>();
  useEffect(() => {
    let live = true;
    void visioAvailable().then((ok) => live && setReal(ok));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (real && !i.salle) dispatchPipeline({ type: "interviewUpdate", id: i.id, patch: { salle: newRoomName(i.id) } });
  }, [real, i.salle, i.id, dispatchPipeline]);
  const onMessage = useRef<(m: VisioMessage) => void>(() => undefined);
  const [ready, setReady] = useState<{ micro: boolean; camera: boolean }>();
  onMessage.current = (m) => {
    if (m.type === "pret") setReady({ micro: m.micro, camera: m.camera });
  };
  const salle = useSalle({ room: real ? i.salle : undefined, name: CURRENT_USER.firstName, role: "recruteur", publish: false, onMessage: (m) => onMessage.current(m) });
  const joinRoom = salle.join;
  useEffect(() => {
    if (real && i.salle) void joinRoom();
  }, [real, i.salle, joinRoom]);
  const candidate = salle.participants.find((p) => !p.local && p.role === "candidat");
  const colleague = salle.participants.find((p) => !p.local && p.role === "recruteur");
  const arrivedAt = useRef<number>();
  if (candidate && arrivedAt.current === undefined) arrivedAt.current = Date.now();
  if (!candidate) arrivedAt.current = undefined;
  const waitedMin = arrivedAt.current ? Math.max(1, Math.round((now - arrivedAt.current) / 60_000)) : 0;

  const [auto, setAuto] = useState(() => autoAdmit(i.id));

  // ---------- What to keep in mind ----------
  const reminders = useMemo(() => {
    const open = previous
      .flatMap((p) => (p.report?.status === "ready" ? p.report.items : []))
      .filter((it) => it.verdict && it.verdict !== "Correspond")
      .slice(0, 2)
      .map((it) => `${it.label} : ${it.text.replace(/\.$/, "")}.`);
    if (open.length) return open;
    return i.questions
      .filter((q) => q.text.trim())
      .slice(0, 2)
      .map((q) => `Question prévue : ${q.text}`);
  }, [previous, i.questions]);

  // ---------- Checks ----------
  const camValue = !camOn ? "coupée" : a.erreur === "refuse" ? "accès refusé" : a.camera ? "image reçue" : a.ready ? "aucune caméra" : "ouverture…";
  const micValue = !micOn ? "coupé" : a.erreur === "refuse" ? "accès refusé" : !a.micro ? (a.ready ? "aucun micro" : "ouverture…") : a.heard ? "niveau correct" : "parlez pour tester";
  const sonValue = son === "entendu" ? "test entendu" : son === "pas-entendu" ? "pas entendu" : son === "joue" ? "l’avez-vous entendu ?" : "à tester";
  const linkValue =
    link.qualite === undefined ? "mesure…" : link.qualite === "coupee" ? "coupée" : `${link.qualite} · ${link.ms} ms`;
  const allOk = a.camera && camOn && a.micro && micOn && a.heard && son === "entendu" && (link.qualite === "bonne" || link.qualite === "moyenne");

  const enter = () => {
    saveDevices({ video, audio, speaker });
    setAutoAdmit(i.id, auto);
    salle.leave();
    navigate(`/entretiens/${i.id}/en-cours`);
  };

  return (
    <div className="sas">
      <header className="sas-bar">
        <span className="sas-bar__logo">
          <SpeedwayLogo />
        </span>
        <span className="sas-bar__ctx">
          Entretien {i.n} · {x.name} · {title}
        </span>
        <span className="sas-chip">{startLabel(i.start, now, formatTime)}</span>
        <span style={{ flex: 1 }} />
        <Link to={`/entretiens/${i.id}`} className="sas-bar__link">
          Revoir la préparation
        </Link>
      </header>
      <main className="sas-main">
        <section className="sas-left" aria-labelledby="sas-title">
          <h1 id="sas-title" className="sas-title">
            Vérifiez votre image et votre son
          </h1>
          <Preview a={a} camOn={camOn} initials={memberInitials(member("pierre"))} badge="Aperçu · vous seul le voyez">
            <LevelMeter a={a} micOn={micOn} />
          </Preview>
          {a.erreur === "refuse" && (
            <p className="sas-alert" role="alert">
              Le navigateur bloque la caméra et le micro. Autorisez-les avec l’icône à gauche de l’adresse, puis rechargez la page.
            </p>
          )}
          <div className="sas-controls">
            <MicButton on={micOn} onClick={() => setMicOn((v) => !v)} />
            <CamButton on={camOn} onClick={() => setCamOn((v) => !v)} />
          </div>
          <div className="sas-devices">
            <label className="sas-field">
              <span>Caméra</span>
              <select className="field-input" value={video ?? ""} onChange={(e) => setVideo(e.target.value || undefined)} disabled={!devices.cameras.length}>
                {!devices.cameras.length && <option value="">Aucune caméra</option>}
                {devices.cameras.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="sas-field">
              <span>Micro</span>
              <select className="field-input" value={audio ?? ""} onChange={(e) => setAudio(e.target.value || undefined)} disabled={!devices.micros.length}>
                {!devices.micros.length && <option value="">Aucun micro</option>}
                {devices.micros.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="sas-field">
              <span>Haut-parleur</span>
              <select className="field-input" value={speaker ?? ""} onChange={(e) => setSpeaker(e.target.value || undefined)} disabled={!devices.hautParleurs.length}>
                {!devices.hautParleurs.length && <option value="">Celui du système</option>}
                {devices.hautParleurs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="sas-sound">
            <button className="btn btn--secondary" onClick={playTest}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.5 6h2.5l3.5-3v10l-3.5-3H2.5z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.8a6 6 0 0 1 0 8.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              Jouer un son de test
            </button>
            {son === "joue" && (
              <span className="sas-sound__ask" role="group" aria-label="Avez-vous entendu le son ?">
                Entendu ?
                <button className="btn btn--small btn--secondary" onClick={() => setSon("entendu")}>
                  Oui
                </button>
                <button className="btn btn--small btn--secondary" onClick={() => setSon("pas-entendu")}>
                  Non
                </button>
              </span>
            )}
            {son === "pas-entendu" && <span className="t-note">Vérifiez le volume, ou choisissez un autre haut-parleur, puis rejouez le son.</span>}
          </div>
        </section>

        <aside className="sas-side">
          <section className="sas-card" aria-labelledby="sas-checks">
            <h2 id="sas-checks" className="sas-card__title">
              {allOk ? "Tout est prêt" : "Avant d’entrer"}
            </h2>
            <ul className="sas-checks">
              <Check ok={camOn && a.camera} label="Caméra" value={camValue} />
              <Check ok={micOn && a.micro && a.heard} label="Micro" value={micValue} />
              <Check ok={son === "entendu"} label="Son" value={sonValue} />
              <Check ok={link.qualite === "bonne" || link.qualite === "moyenne"} label="Connexion" value={linkValue} />
            </ul>
          </section>

          <section aria-labelledby="sas-room">
            <h2 id="sas-room" className="sas-h2">
              Dans la salle
            </h2>
            <ul className="sas-people">
              <li className="sas-person">
                <span aria-hidden="true" className="sas-av sas-av--candidate">
                  {initials(x.name)}
                </span>
                <span className="sas-person__who">
                  <b>{x.name}</b>
                  <span className="t-note muted">
                    {real === false
                      ? "Visio de démonstration"
                      : candidate
                        ? ready
                          ? ready.micro && ready.camera
                            ? "Micro et caméra testés"
                            : ready.micro
                              ? "Micro testé, caméra coupée"
                              : "Micro pas encore testé"
                          : "Teste son micro et sa caméra"
                        : "Lien envoyé avec l’invitation"}
                  </span>
                </span>
                <span className={`sas-pill${candidate ? " is-here" : ""}`}>{candidate ? `En salle d’attente · ${waitedMin} min` : "Pas encore là"}</span>
              </li>
              {i.interviewerId !== "pierre" && (
                <li className="sas-person">
                  <span aria-hidden="true" className="sas-av">
                    {memberInitials(interviewer)}
                  </span>
                  <span className="sas-person__who">
                    <b>{fullName(interviewer)}</b>
                    <span className="t-note muted">{interviewer.title}</span>
                  </span>
                  <span className={`sas-pill${colleague ? " is-here" : ""}`}>{colleague ? "Dans la salle" : "Pas encore là"}</span>
                </li>
              )}
            </ul>
          </section>

          {reminders.length > 0 && (
            <section aria-labelledby="sas-mind">
              <h2 id="sas-mind" className="sas-h2">
                À garder en tête
              </h2>
              <ul className="sas-mind">
                {reminders.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p className="t-note muted">L’entretien est enregistré seulement si {first} l’accepte en entrant.</p>
            </section>
          )}

          <div className="sas-enter">
            <label className="sas-switch">
              <input
                type="checkbox"
                role="switch"
                checked={auto}
                onChange={(e) => {
                  setAuto(e.target.checked);
                  setAutoAdmit(i.id, e.target.checked);
                }}
              />
              <span aria-hidden="true" className="sas-switch__track" />
              <span>Faire entrer {first} dès mon arrivée</span>
            </label>
            <button className="btn btn--primary sas-enter__btn" onClick={enter}>
              Entrer dans l’entretien
            </button>
          </div>
        </aside>
      </main>
    </div>
  );
}

export function SasRecruteur() {
  const { interviewId } = useParams();
  const { interview, campaign, candidate, previous } = useInterviewContext(interviewId);
  useEffect(() => {
    document.title = "Avant l’entretien · Speedway";
  }, []);
  if (!interview || !campaign || !candidate) return <MissingInterview />;
  return <Sas key={interview.id} i={interview} c={campaign} x={candidate} previous={previous} />;
}
