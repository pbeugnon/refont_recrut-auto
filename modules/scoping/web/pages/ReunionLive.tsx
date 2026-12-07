import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { SpeedwayMark } from "../../../../packages/socle/web/composants/Logo";
import { campaignPath } from "../../../../packages/socle/web/composants/Sidebar";
import { IconPause, IconPlay, IconWarning } from "../composants/reunion/icons";
import { Facts, GuideList, Transcript, reducedMotion, revealLine } from "../composants/reunion/parts";
import { GUIDE_TOPICS, agendaMeeting, clock, initialsOf, type AgendaMeeting, type MeetingPerson, type MeetingRun } from "../../domaine/data/meeting";
import { useCampaign } from "../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/domaine/data/user";
import { stripMarks } from "../lib/marks";
import { useMeetingActions } from "../lib/reunion/actions";
import { liveState, plainTopics, type LiveTopic } from "../../domaine/reunion/live";
import { CONFLICT, DEMO_DURATION, scriptFor, type SpeakerId } from "../../domaine/reunion/script";
import { atWhen, consentSentence, firstNameOf, noteTakerSentence } from "../../domaine/reunion/text";
import { DEMO_RATE, FAST_RATE, useRecordingClock } from "../lib/reunion/useRecordingClock";
import { ReunionDirect } from "./ReunionDirect";

// Speedway 01d · Réunion de cadrage, pendant l’enregistrement.
// Reference: .reference/speedway/dc/12-01d-Reunion-de-cadrage-pendant-enregistrement.dc.html
// Full screen, as the call it records. The recording is simulated: the scripted meeting of the demo
// (src/lib/reunion/script.ts) plays at about one recorded minute every 2 seconds; the transcript,
// who speaks, the fiche, the point to clarify and the guide follow the position, saved in
// `campaign.meeting.elapsed` so that a reload resumes there. There is no audio: « Réécouter »
// shows the passage in the transcript. A programmed meeting waits here (« Enregistrement
// programmé ») until its time, or « Démarrer maintenant ».

const PREFIX = "rc-live";
/** A programmed meeting starts by itself at its time when the screen is open, if that is soon. */
const AUTO_JOIN_WITHIN = 2 * 60 * 60_000;
/** How long a passage asked with « Réécouter » stays highlighted. */
const REPLAY_MS = 6000;

export function ReunionLive() {
  const { id } = useParams();
  const campaign = useCampaign(id);

  useEffect(() => {
    document.title = "Speedway · Réunion de cadrage";
  }, []);

  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (!campaign.meeting || campaign.status !== "scoping") return <Navigate to={campaignPath(campaign)} replace />;
  if (campaign.meeting.status === "done") return <Navigate to={`/campagnes/${campaign.id}/reunion/fiche`} replace />;
  const run = campaign.meeting;
  // A real meeting recorded live (01c « Réunion en direct ») has its own screen: microphone and transcript.
  if (run.live) return <ReunionDirect key={campaign.id} campaign={campaign} run={{ ...run, live: run.live }} />;
  return <Recording key={campaign.id} campaign={campaign} run={run} />;
}

function myName(): string {
  return [CURRENT_USER.firstName, CURRENT_USER.lastName].filter(Boolean).join(" ");
}

/** « Les suggestions ne sont visibles que par vous et Marc. » */
function privacySentence(meeting: AgendaMeeting | undefined): string {
  const colleagues = (meeting?.participants ?? []).filter((p) => p.memberId).map((p) => firstNameOf(p.name));
  if (colleagues.length === 0) return "Les suggestions ne sont visibles que par vous.";
  const last = colleagues.pop();
  return `Les suggestions ne sont visibles que par vous${colleagues.map((c) => `, ${c}`).join("")} et ${last}.`;
}

interface RecordingProps {
  campaign: Campaign;
  run: MeetingRun;
}

function Recording({ campaign, run }: RecordingProps) {
  const navigate = useNavigate();
  const actions = useMeetingActions();
  const meeting = useMemo(() => agendaMeeting(run.meetingId), [run.meetingId]);
  const script = useMemo(() => scriptFor(run.meetingId) ?? [], [run.meetingId]);
  const hasScript = script.length > 0;
  const [fast, setFast] = useState(false);
  const [replay, setReplay] = useState<{ at: number; n: number }>();
  const [announce, setAnnounce] = useState("");
  const linesRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const stick = useRef(true);
  // The campaign as last rendered, for the saves of the clock (none once the meeting is ended).
  const latest = useRef(campaign);
  latest.current = campaign;
  const stopped = useRef(false);

  const planned = run.status === "planned";
  const paused = run.status === "paused";
  const elapsed = useRecordingClock({
    initial: run.elapsed,
    running: run.status === "live" && hasScript && run.elapsed < DEMO_DURATION,
    rate: fast ? FAST_RATE : DEMO_RATE,
    end: DEMO_DURATION,
    onSave: (seconds) => {
      if (!stopped.current) actions.patchMeeting(latest.current, { elapsed: seconds });
    },
  });
  const ended = hasScript && !planned && elapsed >= DEMO_DURATION;
  const live = useMemo(() => liveState(script, planned ? 0 : elapsed), [script, planned, elapsed]);
  const topics: LiveTopic[] = planned
    ? plainTopics()
    : ended
      ? live.topics.map((t) => (t.state === "next" ? { ...t, state: "todo" as const } : t))
      : live.topics;
  const speaker = run.status === "live" && !ended ? live.speaker : undefined;
  const start = run.scheduledAt ?? meeting?.start;

  // ---------- Announcements (the transcript itself is not read aloud as it grows) ----------
  const freshFact = live.facts.find((f) => f.key === live.freshKey);
  const freshNews = freshFact ? `${freshFact.key}@${freshFact.writtenAt}` : "";
  const freshText = freshFact ? `Ajouté à la fiche : ${freshFact.label}, ${stripMarks(freshFact.value)}.` : "";
  const next = topics.find((t) => t.state === "next");
  const nextText = next ? `Sujet suggéré : ${next.label}.` : "";
  const conflictText = live.conflict ? `Point à clarifier : ${CONFLICT.text}` : "";
  const seen = useRef({ fresh: freshNews, next: nextText, conflict: conflictText });
  useEffect(() => {
    const before = seen.current;
    seen.current = { fresh: freshNews, next: nextText, conflict: conflictText };
    const said = [
      freshNews && freshNews !== before.fresh ? freshText : "",
      conflictText && conflictText !== before.conflict ? conflictText : "",
      nextText && nextText !== before.next ? nextText : "",
    ].filter(Boolean);
    if (said.length > 0) setAnnounce(said.join(" "));
  }, [freshNews, freshText, nextText, conflictText]);

  // ---------- The transcript follows the meeting, unless the recruiter scrolled up ----------
  useLayoutEffect(() => {
    const el = linesRef.current;
    if (!el || !stick.current) return;
    el.scrollTop = el.scrollHeight;
  }, [live.lines.length]);
  const onLinesScroll = () => {
    const el = linesRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  // The row just written stays in sight in the fiche (only inside the fiche: the page never jumps).
  useEffect(() => {
    const box = asideRef.current;
    if (!box || !live.freshKey || box.scrollHeight <= box.clientHeight) return;
    const row = box.querySelector<HTMLElement>(`[data-key="${live.freshKey}"]`);
    if (!row) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < box.scrollTop || bottom > box.scrollTop + box.clientHeight) {
      box.scrollTo({ top: Math.max(0, top - 24), behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }, [freshNews, live.freshKey]);

  // ---------- « Réécouter »: no audio in the demo, the passage is shown ----------
  const onReplay = (at: number) => {
    setReplay((r) => ({ at, n: (r?.n ?? 0) + 1 }));
    setAnnounce(`Passage de ${clock(at)} surligné dans la transcription.`);
  };
  useEffect(() => {
    if (!replay) return;
    stick.current = false;
    revealLine(PREFIX, replay.at);
    const t = window.setTimeout(() => setReplay(undefined), REPLAY_MS);
    return () => window.clearTimeout(t);
  }, [replay]);

  // ---------- Actions ----------
  const begin = () => {
    actions.begin(latest.current);
    setAnnounce("Enregistrement démarré.");
  };
  const pause = () => {
    actions.patchMeeting(campaign, { status: "paused", elapsed: Math.floor(elapsed) });
    setAnnounce("Enregistrement en pause.");
  };
  const resume = () => {
    actions.patchMeeting(campaign, { status: "live" });
    setAnnounce("Enregistrement repris.");
  };
  const finish = () => {
    stopped.current = true;
    actions.finish(campaign);
    navigate(`/campagnes/${campaign.id}/reunion/fiche`);
  };

  // A programmed meeting: Speedway joins at its time if the screen is open.
  const beginRef = useRef(begin);
  beginRef.current = begin;
  useEffect(() => {
    if (!planned || !hasScript || start === undefined) return;
    const wait = start - Date.now();
    if (wait <= 0 || wait > AUTO_JOIN_WITHIN) return;
    const t = window.setTimeout(() => beginRef.current(), wait);
    return () => window.clearTimeout(t);
  }, [planned, hasScript, start]);

  // ---------- Words ----------
  const title = meeting?.title ?? campaign.title ?? "Réunion de cadrage";
  let stateLabel: string;
  if (planned) stateLabel = start !== undefined ? `Enregistrement programmé ${atWhen(start)}` : "Enregistrement programmé";
  else if (ended) stateLabel = "Réunion terminée";
  else if (paused) stateLabel = "Enregistrement en pause";
  else stateLabel = "Enregistrement en cours";
  const where = run.mode === "inPerson" ? "Enregistrée avec l’app Speedway sur votre téléphone" : "Réunion Teams affichée dans Speedway";
  const late = planned && start !== undefined && start <= Date.now();

  return (
    <div className="rc-live">
      <header className="rc-live__head">
        <span className="rc-live__brand">
          <SpeedwayMark size={26} />
          <span>speedway</span>
        </span>
        <span className="rc-live__state">
          <span className={`rc-rec${planned ? " is-planned" : paused || ended ? " is-stopped" : ""}`} aria-hidden="true" />
          <span>
            {stateLabel}
            {!planned && (
              <>
                {" · "}
                <span role="timer" className="rc-live__clock">
                  {clock(elapsed)}
                </span>
              </>
            )}
          </span>
        </span>
        <span className="rc-live__ctx">{title}</span>
        <span className="rc-live__fill" />
        {planned ? (
          <Link to="/campagnes" className="rc-live__exit">
            Revenir aux projets
          </Link>
        ) : (
          <span className="rc-live__ctx">{where}</span>
        )}
      </header>

      <div role="status" className="rc-live__strip">
        {planned ? (
          <b>
            {late && start !== undefined
              ? `La réunion était prévue ${atWhen(start)} : démarrez l’enregistrement quand elle commence.`
              : start !== undefined
                ? noteTakerSentence(start)
                : "Speedway rejoindra la réunion à l’heure prévue."}
          </b>
        ) : (
          <b>{consentSentence(meeting, run.consentAt ?? run.startedAt ?? Date.now())}</b>
        )}
        <span className="rc-note">L’enregistrement sert uniquement à rédiger la fiche de besoin.</span>
      </div>

      <main className="rc-live__main">
        <section className="rc-live__talk" aria-label="Réunion et transcription">
          <Tiles meeting={meeting} speaker={speaker} />
          <div className="rc-live__thead">
            <h1 id="rc-live-transcript" className="rc-h2">
              Transcription en direct
            </h1>
            <span className="rc-note">Les passages utiles à la fiche sont marqués</span>
          </div>
          {/* Only the sentences scroll: who speaks stays in sight. */}
          <div ref={linesRef} className="rc-live__lines" role="region" aria-labelledby="rc-live-transcript" tabIndex={0} onScroll={onLinesScroll}>
            <Transcript
              lines={live.lines}
              meeting={meeting}
              prefix={PREFIX}
              latestAt={live.latestMarked?.at}
              replayAt={replay?.at}
              empty={<p className="rc-note rc-live__empty">La transcription apparaît ici dès que quelqu’un parle.</p>}
            />
            {ended && <p className="rc-note rc-live__end">Fin de la réunion.</p>}
          </div>
        </section>

        <aside ref={asideRef} className="rc-live__aside" aria-label="La fiche se remplit">
          <div className="rc-live__fiche">
            <span className="rc-kicker rc-kicker--muted">La fiche du besoin se remplit</span>
            {live.headline ? <span className="rc-live__headline">{live.headline}</span> : <span className="rc-note">Rien de retenu pour l’instant.</span>}
          </div>
          {live.facts.length > 0 && <Facts rows={live.facts} freshKey={live.freshKey} onReplay={onReplay} label="La fiche du besoin" />}
          {live.conflict && (
            <section className="rc-alert" aria-labelledby="rc-live-conflict">
              <h2 id="rc-live-conflict" className="rc-alert__title">
                <IconWarning />
                {ended ? "Point à clarifier avec le client" : "Point à clarifier avant la fin"}
              </h2>
              <p className="rc-alert__text">{CONFLICT.text}</p>
              <p className="rc-note">À demander : « {CONFLICT.ask} »</p>
            </section>
          )}
          <section className="rc-live__guide" aria-labelledby="rc-live-guide">
            <div className="rc-live__guide-head">
              <h2 id="rc-live-guide" className="rc-h2">
                Guide de cadrage
              </h2>
              <span className="rc-note" aria-live="polite">
                {live.covered} sur {GUIDE_TOPICS.length} abordés
              </span>
            </div>
            <GuideList topics={topics} live={!planned} />
          </section>
        </aside>
      </main>

      <footer className="rc-live__foot">
        {!planned && !ended && (
          <button type="button" className="btn btn--secondary rc-live__pause" onClick={paused ? resume : pause}>
            {paused ? <IconPlay size={10} /> : <IconPause />}
            {paused ? "Reprendre l’enregistrement" : "Mettre l’enregistrement en pause"}
          </button>
        )}
        <span className="rc-note">{privacySentence(meeting)}</span>
        {!planned && !ended && !paused && hasScript && (
          <button type="button" className="link-btn link-btn--muted rc-live__speed" onClick={() => setFast((f) => !f)}>
            {fast ? "Ralentir la démo" : "Accélérer la démo"}
          </button>
        )}
        <span className="rc-live__fill" />
        {planned ? (
          hasScript && (
            <button type="button" className="btn btn--primary" onClick={begin}>
              Démarrer maintenant
            </button>
          )
        ) : (
          <button type="button" className="btn btn--primary" onClick={finish}>
            Terminer et préparer la fiche
          </button>
        )}
      </footer>

      <div role="status" className="sr-only">
        {announce}
      </div>
    </div>
  );
}

// ---------- Participants ----------

interface Tile {
  id: string;
  name: string;
  me?: boolean;
}

function Tiles({ meeting, speaker }: { meeting: AgendaMeeting | undefined; speaker: SpeakerId | undefined }) {
  // The client's lead in the wide tile, then the others in the order of the invitation, then you.
  const people: MeetingPerson[] = [...(meeting?.participants ?? [])].sort((a, b) => Number(!!b.lead) - Number(!!a.lead));
  const tiles: Tile[] = [...people.map((p) => ({ id: p.id, name: p.name })), { id: "me", name: myName(), me: true }];
  return (
    <ul role="list" className="rc-tiles" aria-label="Participants">
      {tiles.map((t) => {
        const speaking = t.id === speaker;
        const label = t.me ? (speaking ? "Vous · parlez" : "Vous") : speaking ? `${t.name} · parle` : t.name;
        return (
          <li key={t.id} className={speaking ? "rc-tile is-speaking" : "rc-tile"}>
            <span className={t.me ? "rc-tile__avatar rc-tile__avatar--me" : "rc-tile__avatar"} aria-hidden="true">
              {initialsOf(t.name) || "V"}
            </span>
            <span className="rc-tile__label">{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
