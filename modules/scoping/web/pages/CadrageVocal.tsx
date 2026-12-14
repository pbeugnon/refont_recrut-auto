// Speedway 01 · Version vocale (et ses états).
// Reference: .reference/speedway/dc/08-01-Version-vocale-meme-fiche-saisie-a-loral and 09-01-Version-vocale-etats.dc.html
//
// Full screen, without the sidebar. On the left the conversation by voice: the state line, the
// orb, the captions of the assistant's latest reply, the answers in one click, the transcript and
// the controls. On the right the same need sheet as the written conversation (NeedSheet).
//
// Speech goes through the Web Speech API (components/voice/speech.ts): recognition in fr-FR with
// live interim results, synthesis with a French voice. Each answer, said, touched or written, is
// sent as is through useScopingChat, exactly as in the written conversation (REC-212). Without the
// API, without a microphone or without permission, the page keeps working with the one-click
// answers and the « Écrire plutôt » field. Nothing is heard before a gesture of the recruiter.

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { IconError } from "../../../../packages/socle/web/composants/Icons";
import { SpeedwayMark } from "../../../../packages/socle/web/composants/Logo";
import { NeedSheet } from "../composants/need/NeedSheet";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { campaignPath } from "../../../../packages/socle/web/composants/Sidebar";
import {
  Elapsed,
  IconKeyboard,
  IconMic,
  IconMicOff,
  IconPause,
  IconPlay,
  IconStop,
  Notice,
  Orb,
  Transcript,
  stateLine,
  type TranscriptTurn,
  type VoicePhase,
} from "../composants/voice/parts";
import { recognitionAvailable, requestMicrophone, useSpeechRecognition, useSpeechSynthesis, type HeardSnapshot } from "../composants/voice/speech";
import { useEarChoice, useWhisperEar } from "../composants/voice/useWhisperEar";
import { captureSupported } from "../../../../packages/socle/domaine/voix/whisper";
import {
  MISHEARD_LEAD,
  OPENER,
  captionParts,
  condensed,
  doubtfulReadings,
  isBargeIn,
  misheardFor,
  openingLine,
  pickOption,
  plainText,
  streamingParts,
  transcriptOf,
  withoutEcho,
  wordCount,
  type CaptionParts,
  type HeardChunk,
  type Misheard,
  type MisheardOption,
} from "../composants/voice/text";
import { checkedTargets, understoodCount } from "../../domaine/data/need";
import { useCampaign, useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign, Message } from "../../../../packages/socle/domaine/data/types";
import { renderMarks } from "../lib/marks";
import { useScopingChat } from "../lib/scoping/useScopingChat";

type Reply = Extract<Message, { kind: "reply" }>;

/** Why the microphone cannot listen: refused, absent, not offered by the browser, or the connection dropped. */
type Block = "denied" | "nomic" | "unsupported" | "network";

/** Silence after the last word before a turn is sent. */
const END_OF_TURN_MS = 1300;
/** The same when the browser has not settled the last words yet. */
const END_OF_TURN_PENDING_MS = 3000;
/** Under this confidence the assistant asks again (09 « Je n’ai pas bien compris »). */
const LOW_CONFIDENCE = 0.4;

const ERROR_TITLE = "Je n’ai pas pu lire ce message.";
const ERROR_TEXT = "Rien n’est perdu : votre texte et la fiche sont conservés.";

/** Where the Space shortcut leaves the key to the focused control. */
const INTERACTIVE =
  "a[href], button, input, select, textarea, summary, label, [contenteditable='true'], [role='button'], [role='checkbox'], [role='slider'], [role='switch'], [role='tab'], [role='option'], [role='menuitem']";

/** The text 01·0 hands over in the navigation state (« Parler à l’assistant » after typing), if any. */
const handedFirst = (state: unknown): string | undefined => {
  const first = (state as { first?: unknown } | null)?.first;
  return typeof first === "string" && first.trim() ? first : undefined;
};

/** « Pardon ? », « Vous pouvez répéter ? »: the latest reply is said again, nothing is sent. */
const REPEAT = /^(pardon|hein|quoi|comment|r[ée]p[ée]te[zr]?|(?:vous pouvez|tu peux|pouvez-vous|peux-tu|tu pourrais|vous pourriez)\s+(?:le\s+)?r[ée]p[ée]ter|je n['’]ai pas (?:bien )?(?:compris|entendu)|j['’]ai pas (?:bien )?(?:compris|entendu)|encore une fois|redites?)\b[\s,.!?…]*(?:s['’]il vous pla[iî]t|svp|la question)?[\s.!?…]*$/i;

/** Words of the campaign that help Whisper with the jargon: client, technologies, profiles, conditions. */
function lexiconOf(campaign: Campaign): string {
  const need = campaign.need;
  const words = [
    need?.client,
    ...(need?.lines ?? []).filter((l) => l.key.startsWith("tech:") || l.key === "client").map((l) => (l.key === "client" ? l.value : l.label)),
    ...(need?.targets ?? []).map((t) => t.title),
    "TJM, freelance, portage, CDI, PO, full remote",
  ];
  return [...new Set(words.filter((w): w is string => !!w))].join(", ");
}

const isReply = (m: Message): m is Reply => m.role === "assistant" && m.kind === "reply";
const inFlight = (r: Reply | undefined) => r?.status === "reading" || r?.status === "streaming";
/** A reply the assistant has something to say about: finished, or failed. */
const replyKey = (r: Reply | undefined) => (r && (r.status === "done" || r.status === "error") ? `${r.id}:${r.status}` : undefined);

export function CadrageVocal() {
  const { id } = useParams();
  const campaign = useCampaign(id);
  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status !== "scoping") return <Navigate to={campaignPath(campaign)} replace />;
  return <VoiceConversation key={campaign.id} campaign={campaign} />;
}

interface TurnState {
  /** Listening session the results belong to. */
  session: number;
  /** First result of the turn being said (what comes before was sent, or was the assistant's voice). */
  start: number;
  /** Words of the assistant's voice at the head of that first result. */
  skip: number;
  snapshot?: HeardSnapshot;
  timer?: number;
}

function VoiceConversation({ campaign }: { campaign: Campaign }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { dispatch } = useStore();
  const { send, retry, busy } = useScopingChat(campaign, { voice: true });
  const { synth, speaking } = useSpeechSynthesis();
  const writtenPath = `/campagnes/${campaign.id}/cadrage`;

  const latest = campaign.messages.filter(isReply).at(-1);
  const userTextOf = (r: Reply) => {
    const m = campaign.messages.find((x) => x.id === r.replyTo);
    return m?.role === "user" ? m.text : "";
  };

  // 01·0 hands over what the recruiter had already typed: sent once, exactly as typed, and only on
  // an empty thread. The assistant then answers it instead of opening the conversation.
  const [handover] = useState(() => {
    const first = handedFirst(location.state);
    return first && !campaign.messages.some((m) => m.role === "user") ? first : undefined;
  });
  // Whisper (through the dev server) when it can, the browser's recognition otherwise.
  const [browserCan] = useState(recognitionAvailable);
  const [anyEar] = useState(() => browserCan || captureSupported());
  const { ear, checking, giveUpWhisper } = useEarChoice(browserCan);
  const canListen = ear !== undefined;
  // No ear at all once known (no recognition, no Whisper): the page says it cannot listen.
  useEffect(() => {
    if (!checking && ear === undefined) setBlock((b) => b ?? "unsupported");
  }, [checking, ear]);
  // Without recognition nor synthesis there is nothing to start: the page opens as a written answer.
  const [started, setStarted] = useState(() => !anyEar && !synth.supported);
  const [startedAt, setStartedAt] = useState<number>();
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [block, setBlock] = useState<Block | undefined>(anyEar ? undefined : "unsupported");
  const [misheard, setMisheard] = useState<Misheard>();
  const [live, setLive] = useState("");
  const [hearing, setHearing] = useState(false);
  const [writeOpen, setWriteOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");

  const micButton = useRef<HTMLButtonElement>(null);
  const answersRef = useRef<HTMLDivElement>(null);
  const writeInput = useRef<HTMLInputElement>(null);
  const turn = useRef<TurnState>({ session: 0, start: 0, skip: 0 });
  /** What the assistant is saying, to recognise its own voice in the microphone. */
  const spoken = useRef("");
  /** The latest reply already said (or already on screen when the page opened). */
  const said = useRef(replyKey(latest));
  const hearTimer = useRef<number>();

  const unavailable = block === "nomic" || block === "unsupported";
  const phase: VoicePhase = !started
    ? "idle"
    : block === "network"
      ? "network"
      : paused
        ? "paused"
        : busy
          ? "thinking"
          : speaking
            ? "speaking"
            : block === "denied"
              ? "denied"
              : unavailable
                ? "unavailable"
                : muted
                  ? "muted"
                  : "listening";
  /** The microphone listens, also while the assistant speaks (to be interrupted), never while it thinks. */
  const micOpen = canListen && started && !block && !paused && !muted && !busy && visible;
  const micCut = !started || muted || paused || !!block;

  // ---------- Speaking ----------
  const afterSpeech = useRef(() => {});
  afterSpeech.current = () => {
    // What was heard while the assistant spoke was its own voice. The chunk still open stays in
    // the turn without its words so far: the recruiter's answer may follow in the same chunk.
    const t = turn.current;
    const snap = t.snapshot;
    if (!snap || snap.session !== t.session) return;
    const last = snap.results.at(-1);
    if (last && !last.final && snap.results.length - 1 >= t.start) {
      const heard = transcriptOf([last]);
      t.start = snap.results.length - 1;
      t.skip = isBargeIn(heard, spoken.current) ? 0 : wordCount(heard);
    } else {
      t.start = Math.max(t.start, snap.results.length);
      t.skip = 0;
    }
  };

  const say = (text: string) => {
    spoken.current = text;
    synth.speak(text, () => afterSpeech.current());
  };

  // ---------- Listening ----------
  /** The words of the turn being said, without the assistant's voice. */
  const turnChunks = (snap: HeardSnapshot) => withoutEcho(snap.results.slice(turn.current.start), turn.current.skip);

  const dropHeard = () => {
    const t = turn.current;
    window.clearTimeout(t.timer);
    if (t.snapshot && t.snapshot.session === t.session) {
      t.start = t.snapshot.results.length;
      t.skip = 0;
    }
    setLive("");
  };

  const hear = () => {
    setHearing(true);
    window.clearTimeout(hearTimer.current);
    hearTimer.current = window.setTimeout(() => setHearing(false), 700);
  };

  const open = () => {
    setStarted(true);
    setStartedAt(Date.now());
  };

  /** Where the focus goes when the control it was on disappears: the microphone, or the field without one. */
  const focusHome = () => {
    if (unavailable) writeInput.current?.focus();
    else micButton.current?.focus();
  };

  /** The recruiter's answer, said, touched or written: sent exactly as it is (REC-212). */
  const answer = (text: string) => {
    if (!text.trim() || busy) return;
    synth.cancel();
    setMisheard(undefined);
    dropHeard();
    setPaused(false);
    if (!started) open();
    // The answers disappear while the assistant thinks: the focus goes to the microphone.
    if (answersRef.current?.contains(document.activeElement)) focusHome();
    send(text);
  };

  /** 09 « Je n’ai pas bien compris »: the assistant reformulates and offers two answers. */
  const reformulate = (m: Misheard) => {
    setMisheard(m);
    say(`${MISHEARD_LEAD} ${m.question}`);
  };

  const heardTurn = (chunks: HeardChunk[]) => {
    const text = transcriptOf(chunks);
    if (!text) return;
    // « Vous pouvez répéter ? »: said again, not sent (the written conversation never needs it).
    if (REPEAT.test(text.trim())) {
      if (misheard) return say(`${MISHEARD_LEAD} ${misheard.question}`);
      if (latest?.status === "done") return say(latest.text);
      if (!latest) return say(OPENER);
      return;
    }
    const picked = misheard && pickOption(misheard, text);
    if (picked?.text) return answer(picked.text);
    const readings = doubtfulReadings(chunks, LOW_CONFIDENCE);
    if (readings) return reformulate(misheardFor(readings));
    answer(text);
  };

  const commit = useRef(() => {});
  commit.current = () => {
    const t = turn.current;
    window.clearTimeout(t.timer);
    const snap = t.snapshot;
    if (!snap || snap.session !== t.session) return;
    const chunks = turnChunks(snap);
    t.start = snap.results.length;
    t.skip = 0;
    setLive("");
    if (chunks.length === 0 || busy || synth.isSpeaking()) return;
    heardTurn(chunks);
  };

  // ---------- Listening through Whisper ----------
  /** The turn being heard started while the assistant spoke (a barge-in, or its own voice). */
  const overSpeech = useRef(false);
  const whisper = useWhisperEar(
    ear === "whisper",
    { open: micOpen, echo: speaking, lexicon: lexiconOf(campaign) },
    {
      onSpeechStart: () => {
        hear();
        overSpeech.current = synth.isSpeaking();
        // 08 « Vous pouvez l’interrompre »: the assistant holds its sentence until the words are read.
        if (overSpeech.current) synth.pause();
      },
      onTranscribing: () => {
        hear();
        setLive("…");
      },
      onTurn: ({ text, confidence }) => {
        setLive("");
        const during = overSpeech.current;
        overSpeech.current = false;
        if (during) {
          // Its own voice heard back through the speakers: it goes on, and the bar rises.
          if (!isBargeIn(text, spoken.current)) {
            whisper.falseBargeIn();
            synth.resume();
            return;
          }
          synth.cancel();
        }
        if (busy) return;
        heardTurn([{ final: true, alternatives: [{ transcript: text, confidence }] }]);
      },
      onNothing: (reason) => {
        setLive("");
        if (overSpeech.current) {
          overSpeech.current = false;
          synth.resume();
          return;
        }
        // Speech too unclear to keep, or not transcribed: asked again (09 « Je n’ai pas bien compris »).
        if ((reason === "unclear" || reason === "failed") && !busy && !synth.isSpeaking()) reformulate(misheardFor([]));
      },
      onError: (code) => {
        setLive("");
        if (code === "not-allowed") setBlock("denied");
        else if (code === "audio-capture") setBlock("nomic");
        else if (code === "network") {
          setBlock("network");
          synth.pause();
        } else giveUpWhisper(); // no key, quota, no capture: the browser's recognition takes over
      },
    },
  );

  useSpeechRecognition(micOpen && ear === "browser", {
    onResult: (snap) => {
      const t = turn.current;
      if (snap.session !== t.session) {
        t.session = snap.session;
        t.start = 0;
        t.skip = 0;
      }
      t.snapshot = snap;
      if (synth.isSpeaking()) {
        const heard = transcriptOf(snap.results.slice(Math.max(t.start, snap.resultIndex)));
        // The assistant's own voice, heard back through the speakers.
        if (!isBargeIn(heard, spoken.current)) return;
        // 08 « Vous pouvez l’interrompre »: the recruiter talks over it.
        synth.cancel();
        if (snap.resultIndex > t.start) {
          t.start = snap.resultIndex;
          t.skip = 0;
        }
      }
      const chunks = turnChunks(snap);
      setLive(transcriptOf(chunks));
      window.clearTimeout(t.timer);
      if (chunks.length === 0) return;
      hear();
      t.timer = window.setTimeout(() => commit.current(), chunks.some((c) => !c.final) ? END_OF_TURN_PENDING_MS : END_OF_TURN_MS);
    },
    onError: (code) => {
      if (code === "not-allowed" || code === "service-not-allowed") setBlock("denied");
      else if (code === "audio-capture") setBlock("nomic");
      else if (code === "language-not-supported" || code === "bad-grammar") setBlock("unsupported");
      else if (code === "network") {
        // 09 « Connexion faible ou coupure »: paused, nothing lost, resumed where it stopped.
        setBlock("network");
        synth.pause();
        dropHeard();
      }
    },
    onEnd: (aborted) => {
      if (aborted || synth.isSpeaking()) {
        dropHeard();
        return;
      }
      // The browser closed the microphone (silence, time limit): what was said so far is the turn.
      commit.current();
    },
  });

  // ---------- Conversation ----------
  /** First gesture: the assistant opens (or asks again the question left open), then listens. */
  const start = () => {
    if (started) return;
    open();
    const key = replyKey(latest);
    // A reply that came after the page opened was never read: it is said whole.
    const unread = key !== said.current;
    said.current = key;
    if (!latest) say(OPENER);
    else if (latest.status === "done") say(unread ? latest.text : openingLine(latest.text));
    else if (latest.status === "error") say(`${ERROR_TITLE} ${ERROR_TEXT}`);
    // An exchange still running is said when it ends.
  };

  const startFromOrb = () => {
    start();
    // The « Commencer » button gives way to the orb: the focus goes to the microphone.
    window.requestAnimationFrame(focusHome);
  };

  const pauseConversation = () => {
    setPaused(true);
    synth.pause();
    dropHeard();
  };

  const resumeConversation = () => {
    setPaused(false);
    setBlock((b) => (b === "network" ? undefined : b));
    synth.resume();
  };

  const allowMic = async () => {
    const result = await requestMicrophone();
    if (result === "granted") {
      setBlock(undefined);
      setMuted(false);
      // « Autoriser le micro » goes away with its notice: the focus goes to the microphone.
      window.requestAnimationFrame(focusHome);
    } else if (result === "missing") {
      setBlock("nomic");
      // The same, to the field that replaces the microphone once it is rendered.
      window.setTimeout(() => writeInput.current?.focus(), 0);
    } else setBlock("denied");
  };

  const toggleMic = () => {
    if (!started) return start();
    if (unavailable) return;
    if (block === "denied") return void allowMic();
    if (paused || block === "network") {
      resumeConversation();
      setMuted(false);
      return;
    }
    if (muted) return setMuted(false);
    // 09 « Micro coupé »: nothing is heard; cutting the micro also interrupts the assistant.
    setMuted(true);
    synth.cancel();
    dropHeard();
  };

  const toWritten = () => {
    synth.cancel();
    navigate(writtenPath);
  };

  const choose = (option: MisheardOption) => {
    if (option.text) return answer(option.text);
    synth.cancel();
    setMisheard(undefined);
    if (answersRef.current?.contains(document.activeElement)) focusHome();
    if (option.action === "write") {
      setWriteOpen(true);
      window.setTimeout(() => writeInput.current?.focus(), 0);
    }
  };

  const submitWritten = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    answer(draft);
    setDraft("");
  };

  // A new reply of the assistant is said as soon as it is finished (not while paused: it waits).
  useEffect(() => {
    if (!started || paused || block === "network" || !latest) return;
    const key = replyKey(latest);
    if (!key || key === said.current) return;
    said.current = key;
    setMisheard(undefined);
    say(latest.status === "error" ? `${ERROR_TITLE} ${ERROR_TEXT}` : latest.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, paused, block, latest?.id, latest?.status]);

  useEffect(() => {
    document.title = "Speedway · Conversation vocale";
    if (handedFirst(location.state) !== undefined) navigate(location.pathname, { replace: true, state: null });
    if (handover) send(handover);
    // An exchange left running by the previous screen stopped when it closed: it starts again here.
    else if (latest && inFlight(latest)) retry(latest.id, userTextOf(latest));
    // Arriving from a click (01·0 « Parler à l’assistant »): that gesture starts the conversation.
    if (!started && navigator.userActivation?.isActive) {
      if (handover) open();
      else start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving while the assistant answers stops the exchange (useScopingChat aborts it): it becomes a
  // reply to retry, as after a reload, rather than a reply that never ends.
  const leaving = useRef({ busy, replyId: latest?.id });
  leaving.current = { busy, replyId: latest?.id };
  useEffect(
    () => () => {
      window.clearTimeout(turn.current.timer);
      window.clearTimeout(hearTimer.current);
      const { busy: running, replyId } = leaving.current;
      if (running && replyId) {
        dispatch({ type: "scopingEvent", campaignId: campaign.id, replyId, event: { type: "error", message: "Conversation vocale quittée." } });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Espace : couper le micro · Échap : terminer.
  const shortcuts = useRef({ toggleMic, finish: toWritten });
  shortcuts.current = { toggleMic, finish: toWritten };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector("dialog[open]")) return;
      const target = e.target instanceof Element ? e.target : null;
      if (e.code === "Space" || e.key === " ") {
        if (target?.closest(INTERACTIVE)) return;
        e.preventDefault();
        if (!e.repeat) shortcuts.current.toggleMic();
      } else if (e.key === "Escape") {
        if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
        e.preventDefault();
        shortcuts.current.finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The browser stops listening in a hidden tab; a lost connection pauses the conversation.
  const flags = useRef({ started, paused, block });
  flags.current = { started, paused, block };
  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState !== "hidden");
    const onOffline = () => {
      if (!flags.current.started || flags.current.block) return;
      setBlock("network");
      synth.pause();
    };
    const onOnline = () => {
      if (flags.current.block !== "network") return;
      setBlock(undefined);
      if (!flags.current.paused) synth.resume();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [synth]);

  // ---------- What is shown ----------
  /** 14 « Je n’ai pas pu lire ce message »: the reply failed, the answer can be sent again. */
  const failed = !misheard && latest?.status === "error" ? latest : undefined;
  let caption: { parts: CaptionParts; streaming: boolean; replyId?: string };
  if (misheard) caption = { parts: { lead: [MISHEARD_LEAD], main: misheard.question }, streaming: false };
  else if (!latest && handover) caption = { parts: { lead: [] }, streaming: true };
  else if (!latest) caption = { parts: { lead: [], main: OPENER }, streaming: false, replyId: "opener" };
  else if (failed) caption = { parts: { lead: [] }, streaming: false, replyId: failed.id };
  else if (inFlight(latest)) caption = { parts: streamingParts(latest.text), streaming: true, replyId: latest.id };
  else caption = { parts: captionParts(latest.text), streaming: false, replyId: latest.id };

  const options: MisheardOption[] = misheard
    ? misheard.options
    : latest?.status === "done" && !busy
      ? (latest.choices ?? []).map((choice) => ({ label: choice, text: choice }))
      : [];
  const hint = block && block !== "network" ? "Touchez une réponse, ou écrivez la vôtre" : "Répondez à voix haute, ou touchez une réponse";
  const writeShown = writeOpen || unavailable;

  const turns: TranscriptTurn[] = [];
  // The opener was said only when the conversation began here, not on a text handed over by 01·0.
  if (campaign.need?.origin === "voice" && !handover) turns.push({ id: "opener", who: "assistant", short: OPENER, full: OPENER });
  for (const m of campaign.messages) {
    if (m.role === "user") turns.push({ id: m.id, who: "you", short: m.text, full: m.text });
    else if (isReply(m) && m.text.trim() && m.status !== "reading") turns.push({ id: m.id, who: "assistant", short: condensed(m.text), full: plainText(m.text) });
  }
  const lastTurns = turns.filter((t) => t.id !== caption.replyId).slice(-3);

  // Small screens: the folded sheet says what it holds, in the words of the sheet itself.
  const need = campaign.need;
  const headline = need?.headline ?? need?.name ?? displayTitle(campaign.title) ?? "Mission à décrire";
  const understood = understoodCount(need);
  const checked = need ? checkedTargets(need).length : 0;
  const sheetSummary =
    need && need.targets.length > 0
      ? `${checked} profil${checked > 1 ? "s" : ""} coché${checked > 1 ? "s" : ""}`
      : understood > 0
        ? `${understood} élément${understood > 1 ? "s" : ""} compris`
        : "Je remplis la fiche au fil de la conversation";

  const moveInToolbar = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    const at = buttons.findIndex((b) => b === document.activeElement);
    if (at < 0 || buttons.length === 0) return;
    e.preventDefault();
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (at + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  const pausedLike = paused || block === "network";

  return (
    <div className="vo-page">
      <header className="vo-head">
        <span className="vo-brand">
          <SpeedwayMark size={26} />
          <span className="vo-brand__word">speedway</span>
        </span>
        <span className="vo-head__sep" aria-hidden="true" />
        <span className="vo-head__title">Nouveau projet · conversation vocale</span>
        <Elapsed since={startedAt} live={started && !pausedLike} />
        <span className="vo-head__fill" />
        <span className="vo-head__note">L’audio n’est pas conservé, seule la transcription l’est.</span>
        <Link to={writtenPath} className="vo-quit">
          Quitter le mode vocal
        </Link>
      </header>

      <main className="vo-main">
        <section aria-label="Conversation vocale" className="vo-talk">
          <span role="status" className="vo-state">
            {/* Without recognition nothing can be said: not « Touchez pour parler » before the start. */}
            {stateLine(!started && block === "unsupported" ? "unavailable" : phase, micOpen)}
          </span>

          <Orb phase={phase} hearing={hearing} onStart={startFromOrb} />

          <div className="vo-captions" aria-live="polite" aria-busy={caption.streaming || undefined}>
            {failed ? (
              <div className="vo-error">
                <IconError />
                <div className="vo-error__body">
                  <p className="vo-error__text">
                    <b>{ERROR_TITLE}</b> {ERROR_TEXT}
                  </p>
                  <button
                    type="button"
                    className="btn btn--primary vo-btn"
                    disabled={busy}
                    onClick={() => {
                      retry(failed.id, userTextOf(failed));
                      // The message gives way to the reply being written: the focus goes to the microphone.
                      focusHome();
                    }}
                  >
                    Réessayer
                  </button>
                </div>
              </div>
            ) : (
              <>
                {caption.parts.lead.map((p, i) => (
                  <p key={i} className="vo-captions__lead">
                    {renderMarks(p)}
                  </p>
                ))}
                {caption.parts.main && <p className="vo-captions__main">{caption.parts.main}</p>}
              </>
            )}
          </div>

          {block === "denied" && (
            <Notice
              icon={<IconMicOff size={20} />}
              title="Micro non autorisé."
              actions={
                <>
                  <button type="button" className="btn btn--primary vo-btn" onClick={() => void allowMic()}>
                    Autoriser le micro
                  </button>
                  <Link to={writtenPath} className="btn btn--secondary vo-btn">
                    Continuer à l’écrit
                  </Link>
                </>
              }
            >
              Votre navigateur bloque le micro : autorisez-le pour continuer à l’oral, ou passez à l’écrit sans rien perdre. Dans un
              navigateur intégré à une autre application, le micro reste fermé : ouvrez Speedway dans Chrome ou Edge.
            </Notice>
          )}
          {block === "network" && (
            <Notice
              icon={<IconError />}
              title="Connexion faible ou coupure."
              actions={
                <button
                  type="button"
                  className="btn btn--primary vo-btn"
                  onClick={() => {
                    resumeConversation();
                    // The notice goes away with the button: the focus goes to the microphone.
                    window.requestAnimationFrame(focusHome);
                  }}
                >
                  Reprendre
                </button>
              }
            >
              La conversation est mise en pause, la transcription et la fiche sont gardées. Reprise là où on s’était arrêté.
            </Notice>
          )}
          {block === "nomic" && (
            <Notice icon={<IconMicOff size={20} />} title="Aucun micro détecté.">
              Touchez une réponse, ou écrivez-la ci-dessous.
            </Notice>
          )}
          {block === "unsupported" && (
            <Notice icon={<IconMicOff size={20} />} title="Ce navigateur ne reconnaît pas la voix.">
              Touchez une réponse, ou écrivez-la ci-dessous.
            </Notice>
          )}

          {options.length > 0 && (
            <div className="vo-hint" ref={answersRef}>
              <span className="vo-hint__label">{hint}</span>
              <div className="vo-choices">
                {options.map((o) => (
                  <button key={o.label} type="button" className="vo-choice" disabled={busy} onClick={() => choose(o)}>
                    « {o.label} »
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="vo-write-zone">
            {!unavailable && (
              <button type="button" className="vo-link" aria-expanded={writeShown} aria-controls="vo-write" onClick={() => setWriteOpen((v) => !v)}>
                Écrire plutôt
              </button>
            )}
            {writeShown && (
              <form id="vo-write" className="vo-write" onSubmit={submitWritten}>
                <label htmlFor="vo-write-input" className="sr-only">
                  Votre réponse
                </label>
                <input
                  id="vo-write-input"
                  ref={writeInput}
                  className="field-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Répondez avec vos mots…"
                  autoComplete="off"
                />
                <button type="submit" className="btn btn--primary vo-btn" disabled={busy || !draft.trim()}>
                  Envoyer
                </button>
              </form>
            )}
          </div>

          <div className="vo-fill" />

          {(lastTurns.length > 0 || live || transcriptOpen) && (
            <Transcript turns={turns} latest={lastTurns} live={live} open={transcriptOpen} onToggle={() => setTranscriptOpen((v) => !v)} />
          )}

          <div role="toolbar" aria-label="Contrôles de la conversation" className="vo-toolbar" onKeyDown={moveInToolbar}>
            <button type="button" className="vo-ctl" aria-label="Passer à l’écrit" title="Passer à l’écrit" onClick={toWritten}>
              <IconKeyboard />
            </button>
            <button
              type="button"
              className="vo-ctl"
              aria-label={pausedLike ? "Reprendre" : "Mettre en pause"}
              title={pausedLike ? "Reprendre" : "Mettre en pause"}
              disabled={!started}
              onClick={pausedLike ? resumeConversation : pauseConversation}
            >
              {pausedLike ? <IconPlay /> : <IconPause />}
            </button>
            <button
              ref={micButton}
              type="button"
              className="vo-mic"
              aria-label="Couper le micro"
              aria-pressed={micCut}
              title="Couper le micro"
              disabled={started && unavailable}
              onClick={toggleMic}
            >
              {micCut ? <IconMicOff /> : <IconMic />}
            </button>
            <button type="button" className="vo-ctl" aria-label="Terminer la conversation" title="Terminer la conversation" onClick={toWritten}>
              <IconStop />
            </button>
            <span className="vo-toolbar__fill" aria-hidden="true" />
          </div>
          <span className="vo-keys">Espace : couper le micro · Échap : terminer</span>
        </section>

        <div className="vo-sheet" data-open={sheetOpen ? "true" : "false"}>
          <div className="vo-sheet__bar">
            <div className="vo-sheet__sum">
              <span className="vo-sheet__kicker">Le besoin, tel que je le comprends</span>
              {!sheetOpen && (
                <>
                  <span className="vo-sheet__headline">{headline}</span>
                  <span className="vo-sheet__count">{sheetSummary}</span>
                </>
              )}
            </div>
            <button
              type="button"
              className="btn btn--secondary vo-sheet__toggle"
              aria-expanded={sheetOpen}
              aria-controls="vo-sheet-body"
              onClick={() => setSheetOpen((v) => !v)}
            >
              {sheetOpen ? "Masquer" : "Tout voir"}
            </button>
          </div>
          <div id="vo-sheet-body" className="vo-sheet__body">
            <NeedSheet campaign={campaign} variant="voice" />
          </div>
        </div>
      </main>
    </div>
  );
}
