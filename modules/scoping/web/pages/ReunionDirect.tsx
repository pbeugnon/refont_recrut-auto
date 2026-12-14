import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SpeedwayMark } from "../../../../packages/socle/web/composants/Logo";
import { IconPause, IconPlay, IconWarning } from "../composants/reunion/icons";
import { Facts, GuideList, Transcript, revealLine } from "../composants/reunion/parts";
import { GUIDE_TOPICS, clock, initialsOf, meetingOf, type LiveLine, type LiveMeeting, type MeetingRun } from "../../domaine/data/meeting";
import type { Campaign } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/web/data/user";
import { useMeetingActions } from "../lib/reunion/actions";
import type { LiveTopic } from "../../domaine/reunion/live";
import { mergeNotes } from "../../domaine/reunion/liveNotes";
import { inAbout, readRest, requestNotes } from "../../domaine/reunion/notesClient";
import { consentSentence } from "../../domaine/reunion/text";
import { useRecordingClock } from "../lib/reunion/useRecordingClock";
import { WhisperListener, type ListenerError } from "../../../../packages/socle/domaine/voix/whisper";

// Speedway 01d · a real scoping meeting, recorded live (test of 06/12). The microphone of this
// computer hears the room; each sentence is cut at the end of a turn (lib/voice/vad.ts) and written by
// Whisper (/api/voix, the audio is never kept). Whisper does not tell voices apart: the recruiter taps
// the tile of whoever is speaking, and the next sentences carry that name (« Participant » otherwise).
// About every minute, the new sentences are read by a language model (/api/reunion/notes): the fiche
// fills, the guide of the 8 topics follows, contradictions are flagged. « Terminer » writes the need of
// the campaign from these notes (01e), which then opens the scoping with the assistant (01).

const PREFIX = "rc-direct";
const REPLAY_MS = 6000;
/** Notes are asked once this many new sentences are there… */
const NOTES_EVERY_LINES = 4;
/** …or this long after the last ask, with at least one new sentence. */
const NOTES_EVERY_MS = 45_000;
/** At the end, how long to wait for the sentences still being transcribed, then for the last notes. */
const DRAIN_MS = 8000;
const LAST_NOTES_MS = 15_000;

type Hearing = "off" | "listening" | "speech" | "writing";

const ERRORS: Record<ListenerError, string> = {
  "not-allowed": "Le micro est refusé : autorisez-le pour ce site dans le navigateur, puis reprenez l’enregistrement.",
  "audio-capture": "Aucun micro n’est disponible sur cet ordinateur.",
  unsupported: "Ce navigateur ne peut pas enregistrer : ouvrez Speedway dans Chrome ou Edge.",
  network: "La transcription ne répond pas (réseau) : les phrases suivantes seront retentées.",
  quota: "Quota de transcription atteint un instant : une phrase a pu être perdue.",
  unavailable: "La transcription n’est pas disponible sur ce poste (clé Groq absente).",
};

function myName(): string {
  return [CURRENT_USER.firstName, CURRENT_USER.lastName].filter(Boolean).join(" ");
}

export function ReunionDirect({ campaign, run }: { campaign: Campaign; run: MeetingRun & { live: LiveMeeting } }) {
  const navigate = useNavigate();
  const actions = useMeetingActions();
  const meeting = useMemo(() => meetingOf(run), [run]);
  const people = run.live.participants;

  // The meeting as it grows: the source of truth while recording, written to the store whole (with the
  // position of the clock) so that two saves never undo each other.
  const liveRef = useRef<LiveMeeting>(run.live);
  const [live, setLive] = useState<LiveMeeting>(run.live);
  const latest = useRef(campaign);
  latest.current = campaign;
  const elapsedRef = useRef(run.elapsed);
  const stopped = useRef(false);

  const [speaker, setSpeaker] = useState<string>(() => (people.length === 1 ? people[0].id : "?"));
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  const [hearing, setHearing] = useState<Hearing>("off");
  const [problem, setProblem] = useState("");
  const [needsGesture, setNeedsGesture] = useState(false);
  const [ending, setEnding] = useState(false);
  const [freshKey, setFreshKey] = useState<string>();
  const [replay, setReplay] = useState<{ at: number; n: number }>();
  const [announce, setAnnounce] = useState("");
  const paused = run.status === "paused";

  const save = useCallback(() => {
    if (stopped.current) return;
    actions.patchMeeting(latest.current, { elapsed: Math.floor(elapsedRef.current), live: liveRef.current });
  }, [actions]);

  const update = useCallback(
    (next: LiveMeeting) => {
      liveRef.current = next;
      setLive(next);
      save();
    },
    [save],
  );

  const elapsed = useRecordingClock({
    initial: run.elapsed,
    running: run.status === "live" && !ending,
    rate: 1,
    end: Number.POSITIVE_INFINITY,
    onSave: (seconds) => {
      elapsedRef.current = seconds;
      save();
    },
  });
  elapsedRef.current = Math.max(elapsedRef.current, elapsed);

  // ---------- Listening ----------
  const listener = useRef<WhisperListener | null>(null);
  /** The sentence being said (its start and speaker), then the sentences being transcribed, in order. */
  const speaking = useRef<{ at: number; who: string } | null>(null);
  const writing = useRef<{ at: number; who: string }[]>([]);

  const addLine = useCallback(
    (line: LiveLine) => {
      const transcript = [...liveRef.current.transcript, line].sort((a, b) => a.at - b.at);
      update({ ...liveRef.current, transcript });
    },
    [update],
  );

  const startListening = useCallback(async () => {
    if (listener.current) return;
    const l = new WhisperListener(
      {
        onSpeechStart: () => {
          speaking.current = { at: Math.round(elapsedRef.current * 10) / 10, who: speakerRef.current };
          setHearing("speech");
        },
        onTranscribing: () => {
          writing.current.push(speaking.current ?? { at: Math.round(elapsedRef.current * 10) / 10, who: speakerRef.current });
          speaking.current = null;
          setHearing("writing");
        },
        onTurn: (turn) => {
          const meta = writing.current.shift() ?? { at: Math.round(elapsedRef.current * 10) / 10, who: speakerRef.current };
          setHearing(writing.current.length ? "writing" : "listening");
          setProblem("");
          addLine({ at: meta.at, who: meta.who, text: turn.text });
        },
        onNothing: (reason) => {
          if (reason === "noise") speaking.current = null;
          else writing.current.shift();
          setHearing(writing.current.length ? "writing" : "listening");
        },
        onError: (code) => {
          setProblem(ERRORS[code]);
          if (code === "quota" || code === "network") writing.current.shift();
          setHearing(writing.current.length ? "writing" : "listening");
        },
      },
      // A meeting is not a dialogue: a pause of a breath does not end the sentence.
      { hangoverMs: 1500, maxTurnMs: 30_000 },
    );
    l.lexicon = [run.live.client, run.live.title, ...people.map((p) => p.name), ...people.map((p) => p.role)].filter(Boolean).join(", ");
    listener.current = l;
    const ok = await l.start();
    if (!ok) {
      listener.current = null;
      setHearing("off");
      return;
    }
    setHearing("listening");
    setNeedsGesture(false);
  }, [addLine, people, run.live.client, run.live.title]);

  // The microphone opens with the page while recording; after a reload, the browser wants a click first.
  useEffect(() => {
    if (paused || ending) return;
    const active = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
    if (!active) {
      setNeedsGesture(true);
      return;
    }
    void startListening();
  }, [paused, ending, startListening]);

  useEffect(() => {
    listener.current?.setPaused(paused);
    if (paused) setHearing("off");
    else if (listener.current) setHearing("listening");
  }, [paused]);

  useEffect(
    () => () => {
      listener.current?.dispose();
      listener.current = null;
    },
    [],
  );

  // ---------- Notes ----------
  const notesBusy = useRef(false);
  const lastAsk = useRef(Date.now());
  /** Until when the notes models rest (quota), and the seconds announced. */
  const restUntil = useRef(0);
  const [resting, setResting] = useState(0);

  const askNotes = useCallback(
    async (wait?: number): Promise<void> => {
      const current = liveRef.current;
      const from = current.notes.upTo;
      // The server reads 40 sentences at most: after a long rest, the rest goes with the next ask.
      const upTo = Math.min(current.transcript.length, from + 40);
      if (notesBusy.current || upTo <= from || Date.now() < restUntil.current) return;
      notesBusy.current = true;
      lastAsk.current = Date.now();
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), wait ?? 25_000);
      try {
        const answer = await requestNotes(current, from, upTo, controller.signal);
        if ("quota" in answer) {
          // Free Groq tier: both models rest. The transcript goes on; the fiche resumes after the rest
          // (or in 01e, from the transcript).
          restUntil.current = Date.now() + answer.quota * 1000;
          setResting(answer.quota);
          return;
        }
        if ("failed" in answer) return; // Slow or refused: the same sentences are read again with the next ones.
        setResting(0);
        const { notes } = answer;
        const merged = mergeNotes(liveRef.current.notes, notes, upTo);
        const fresh = notes.facts.at(-1);
        update({ ...liveRef.current, notes: merged });
        if (fresh) {
          setFreshKey(fresh.key);
          setAnnounce(`Ajouté à la fiche : ${fresh.label}, ${fresh.value}.`);
        }
      } finally {
        window.clearTimeout(timer);
        notesBusy.current = false;
      }
    },
    [update],
  );

  useEffect(() => {
    if (ending) return;
    const due = live.transcript.length - live.notes.upTo;
    if (due >= NOTES_EVERY_LINES) void askNotes();
  }, [live.transcript.length, live.notes.upTo, askNotes, ending]);

  useEffect(() => {
    if (ending) return;
    const id = window.setInterval(() => {
      const l = liveRef.current;
      if (l.transcript.length > l.notes.upTo && Date.now() - lastAsk.current >= NOTES_EVERY_MS) void askNotes();
    }, 5000);
    return () => window.clearInterval(id);
  }, [askNotes, ending]);

  // ---------- The transcript follows the meeting, unless the recruiter scrolled up ----------
  const linesRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useLayoutEffect(() => {
    const el = linesRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [live.transcript.length]);
  const onLinesScroll = () => {
    const el = linesRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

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
  const pause = () => {
    actions.patchMeeting(latest.current, { status: "paused", elapsed: Math.floor(elapsedRef.current), live: liveRef.current });
    setAnnounce("Enregistrement en pause.");
  };
  const resume = () => {
    actions.patchMeeting(latest.current, { status: "live", live: liveRef.current });
    if (!listener.current) void startListening();
    setAnnounce("Enregistrement repris.");
  };
  const pick = (id: string) => {
    setSpeaker(id);
    setAnnounce(`${id === "me" ? "Vous parlez" : `${people.find((p) => p.id === id)?.name ?? "Participant"} parle`} : les phrases suivantes portent ce nom.`);
  };

  const finish = async () => {
    if (ending) return;
    setEnding(true);
    setAnnounce("Je termine la transcription et prépare la fiche.");
    listener.current?.setPaused(true);
    // The sentences already sent to Whisper come back first.
    const until = Date.now() + DRAIN_MS;
    while (writing.current.length > 0 && Date.now() < until) await new Promise((r) => window.setTimeout(r, 250));
    listener.current?.dispose();
    listener.current = null;
    // The last sentences are read for the fiche (unless the models rest: 01e can read them later).
    while (notesBusy.current && Date.now() < until + LAST_NOTES_MS) await new Promise((r) => window.setTimeout(r, 250));
    if (Date.now() >= restUntil.current) {
      const read = await readRest(liveRef.current, AbortSignal.timeout(LAST_NOTES_MS));
      liveRef.current = read.live;
    }
    stopped.current = true;
    actions.finishLive(latest.current, liveRef.current, elapsedRef.current);
    navigate(`/campagnes/${campaign.id}/reunion/fiche`);
  };

  // ---------- Words ----------
  const notes = live.notes;
  const topics: LiveTopic[] = (() => {
    const done = GUIDE_TOPICS.filter((t) => notes.covers.includes(t.id));
    const left = GUIDE_TOPICS.filter((t) => !notes.covers.includes(t.id));
    return [...done.map((t) => ({ ...t, state: "done" as const })), ...left.map((t, i) => ({ ...t, state: i === 0 ? ("next" as const) : ("todo" as const) }))];
  })();
  const stateLabel = ending ? "Je prépare la fiche" : paused ? "Enregistrement en pause" : "Enregistrement en cours";
  const hearingLabel =
    needsGesture || hearing === "off"
      ? paused
        ? "Micro coupé"
        : "Micro fermé"
      : hearing === "speech"
        ? "Quelqu’un parle…"
        : hearing === "writing"
          ? "Transcription…"
          : "À l’écoute";
  const tiles = [...people.map((p) => ({ id: p.id, name: p.name, role: p.role })), { id: "me", name: myName(), role: "vous" }];

  return (
    <div className="rc-live">
      <header className="rc-live__head">
        <span className="rc-live__brand">
          <SpeedwayMark size={26} />
          <span>speedway</span>
        </span>
        <span className="rc-live__state">
          <span className={`rc-rec${paused || ending ? " is-stopped" : ""}`} aria-hidden="true" />
          <span>
            {stateLabel}
            {" · "}
            <span role="timer" className="rc-live__clock">
              {clock(elapsed)}
            </span>
          </span>
        </span>
        <span className="rc-live__ctx">{live.title}</span>
        <span className="rc-live__fill" />
        <span className="rc-live__ctx">Réunion en direct · micro de cet ordinateur</span>
      </header>

      <div role="status" className="rc-live__strip">
        <b>{consentSentence(meeting, run.consentAt ?? run.startedAt ?? Date.now())}</b>
        <span className="rc-note">Le son n’est jamais conservé : seule la transcription l’est, pour rédiger la fiche de besoin.</span>
      </div>

      <main className="rc-live__main">
        <section className="rc-live__talk" aria-label="Réunion et transcription">
          <div className="rc-direct__who">
            <span className="rc-note" id="rc-direct-who">
              Qui parle ? Touchez la personne : les phrases suivantes portent son nom.
            </span>
            <ul role="list" className="rc-tiles" aria-labelledby="rc-direct-who">
              {tiles.map((t) => {
                const on = t.id === speaker;
                return (
                  <li key={t.id} className={on ? "rc-tile is-speaking" : "rc-tile"}>
                    <button type="button" className="rc-tile__btn" aria-pressed={on} onClick={() => pick(on ? "?" : t.id)}>
                      <span className={t.id === "me" ? "rc-tile__avatar rc-tile__avatar--me" : "rc-tile__avatar"} aria-hidden="true">
                        {initialsOf(t.name) || "V"}
                      </span>
                      <span className="rc-tile__label">
                        {t.id === "me" ? "Vous" : t.name}
                        {on && <span className="rc-note"> · parle</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="rc-live__thead">
            <h1 id="rc-direct-transcript" className="rc-h2">
              Transcription en direct
            </h1>
            <span className={`rc-direct__ear is-${needsGesture ? "off" : hearing}`}>
              <span className="rc-direct__dot" aria-hidden="true" />
              {hearingLabel}
            </span>
          </div>
          {problem && (
            <p className="rc-direct__problem" role="alert">
              {problem}
            </p>
          )}
          {needsGesture && !paused && (
            <p className="rc-direct__problem">
              Le navigateur a coupé le micro au rechargement de la page.{" "}
              <button type="button" className="btn btn--primary btn--small" onClick={() => void startListening()}>
                Rouvrir le micro
              </button>
            </p>
          )}
          <div ref={linesRef} className="rc-live__lines" role="region" aria-labelledby="rc-direct-transcript" tabIndex={0} onScroll={onLinesScroll}>
            <Transcript
              lines={live.transcript}
              meeting={meeting}
              prefix={PREFIX}
              replayAt={replay?.at}
              empty={<p className="rc-note rc-live__empty">La transcription apparaît ici dès que quelqu’un parle, phrase par phrase.</p>}
            />
          </div>
        </section>

        <aside className="rc-live__aside" aria-label="La fiche se remplit">
          <div className="rc-live__fiche">
            <span className="rc-kicker rc-kicker--muted">La fiche du besoin se remplit</span>
            {notes.headline ? (
              <span className="rc-live__headline">{notes.headline}</span>
            ) : (
              <span className="rc-note">{live.transcript.length ? "Je lis la réunion : la fiche se remplit environ chaque minute." : "Rien de retenu pour l’instant."}</span>
            )}
            {resting > 0 && (
              <p className="rc-note" role="status">
                Limite de l’offre gratuite de Groq atteinte : la fiche reprend {inAbout(resting)}. La transcription continue, rien n’est perdu.
              </p>
            )}
          </div>
          {notes.facts.length > 0 && <Facts rows={notes.facts} freshKey={freshKey} onReplay={onReplay} label="La fiche du besoin" />}
          {notes.clarify.map((c) => (
            <section key={c.text} className="rc-alert" aria-label="Point à clarifier">
              <h2 className="rc-alert__title">
                <IconWarning />
                Point à clarifier avant la fin
              </h2>
              <p className="rc-alert__text">{c.text}</p>
              {c.ask && <p className="rc-note">À demander : « {c.ask} »</p>}
            </section>
          ))}
          <section className="rc-live__guide" aria-labelledby="rc-direct-guide">
            <div className="rc-live__guide-head">
              <h2 id="rc-direct-guide" className="rc-h2">
                Guide de cadrage
              </h2>
              <span className="rc-note" aria-live="polite">
                {notes.covers.length} sur {GUIDE_TOPICS.length} abordés
              </span>
            </div>
            <GuideList topics={topics} live />
          </section>
        </aside>
      </main>

      <footer className="rc-live__foot">
        {!ending && (
          <button type="button" className="btn btn--secondary rc-live__pause" onClick={paused ? resume : pause}>
            {paused ? <IconPlay size={10} /> : <IconPause />}
            {paused ? "Reprendre l’enregistrement" : "Mettre l’enregistrement en pause"}
          </button>
        )}
        <span className="rc-note">Les notes ne sont visibles que par vous.</span>
        <span className="rc-live__fill" />
        <Link to="/campagnes" className="rc-live__exit">
          Revenir aux projets
        </Link>
        <button type="button" className="btn btn--primary" onClick={() => void finish()} aria-disabled={ending || undefined}>
          {ending ? "Je prépare la fiche…" : "Terminer et préparer la fiche"}
        </button>
      </footer>

      <div role="status" className="sr-only">
        {announce}
      </div>
    </div>
  );
}

