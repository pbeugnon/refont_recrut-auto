import { useEffect, useRef, useState } from "react";
import { speechChunks, type HeardChunk } from "./text";

// Web Speech API for the voice conversation (08, 09): speech recognition (Chrome, Edge, Safari)
// and speech synthesis. Both are optional: without them the page keeps working with the one-click
// answers and a text field, and nothing here ever throws. The microphone only opens when the page
// asks for it, after a gesture of the recruiter.

// ---------- Recognition ----------
// lib.dom has no SpeechRecognition: the few members used here are typed locally, on purpose
// without a global declaration that another screen could declare too.

interface RecognitionAlternativeLike {
  readonly transcript: string;
  readonly confidence: number;
}
interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: RecognitionAlternativeLike;
}
interface RecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: RecognitionResultLike;
}
interface RecognitionEventLike {
  readonly resultIndex: number;
  readonly results: RecognitionResultListLike;
}
interface RecognitionErrorEventLike {
  readonly error: string;
}
interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** The browser can turn speech into text (not Firefox). */
export function recognitionAvailable(): boolean {
  return !!recognitionCtor();
}

/** Everything heard in the current listening session. */
export interface HeardSnapshot {
  /** Changes each time a new listening session opens (results start again at 0). */
  session: number;
  /** First result that changed with this event. */
  resultIndex: number;
  results: HeardChunk[];
}

export interface RecognitionHandlers {
  onResult(snapshot: HeardSnapshot): void;
  /** not-allowed, service-not-allowed, audio-capture, network, language-not-supported… (never no-speech nor aborted). */
  onError(code: string): void;
  /** A listening session closed; `aborted` when the page closed it itself. */
  onEnd(aborted: boolean): void;
}

/** After these errors, listening stops until the page asks for it again. */
const FATAL = new Set(["not-allowed", "service-not-allowed", "audio-capture", "network", "language-not-supported", "bad-grammar"]);

function chunksOf(list: RecognitionResultListLike): HeardChunk[] {
  const chunks: HeardChunk[] = [];
  for (let i = 0; i < list.length; i++) {
    const result = list[i];
    const alternatives: HeardChunk["alternatives"] = [];
    for (let k = 0; k < result.length; k++) alternatives.push({ transcript: result[k].transcript, confidence: result[k].confidence || 0 });
    chunks.push({ final: result.isFinal, alternatives });
  }
  return chunks;
}

class RecognitionController {
  handlers: RecognitionHandlers;
  private rec: RecognitionLike | null = null;
  private wanted = false;
  private running = false;
  private aborting = false;
  private fatal = false;
  private session = 0;
  private startedAt = 0;
  private quickEnds = 0;
  private restartTimer: number | undefined;

  constructor(handlers: RecognitionHandlers) {
    this.handlers = handlers;
  }

  setWanted(on: boolean) {
    this.wanted = on;
    window.clearTimeout(this.restartTimer);
    if (on) {
      this.fatal = false;
      this.quickEnds = 0;
      this.begin();
    } else if (this.running && this.rec) {
      this.aborting = true;
      try {
        this.rec.abort();
      } catch {
        // Already closed.
      }
    }
  }

  dispose() {
    this.wanted = false;
    window.clearTimeout(this.restartTimer);
    const rec = this.rec;
    this.rec = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    if (this.running) {
      try {
        rec.abort();
      } catch {
        // Already closed.
      }
    }
    this.running = false;
  }

  private create(): RecognitionLike | null {
    const Ctor = recognitionCtor();
    if (!Ctor) return null;
    let rec: RecognitionLike;
    try {
      rec = new Ctor();
    } catch {
      return null;
    }
    rec.lang = "fr-FR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.onresult = (event) => {
      this.quickEnds = 0;
      this.handlers.onResult({ session: this.session, resultIndex: event.resultIndex, results: chunksOf(event.results) });
    };
    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (FATAL.has(event.error)) this.fatal = true;
      this.handlers.onError(event.error);
    };
    rec.onend = () => {
      this.running = false;
      const aborted = this.aborting;
      this.aborting = false;
      this.handlers.onEnd(aborted);
      if (!this.wanted || this.fatal) return;
      // Browsers close a session after a silence or a time limit: listen again while it is wanted.
      const quick = Date.now() - this.startedAt < 1500;
      this.quickEnds = quick ? this.quickEnds + 1 : 0;
      if (this.quickEnds >= 5) {
        // The microphone keeps closing at once: handled as a cut, the page offers to resume.
        this.fatal = true;
        this.handlers.onError("network");
        return;
      }
      this.restartTimer = window.setTimeout(() => this.begin(), quick ? 400 * this.quickEnds : 120);
    };
    this.rec = rec;
    return rec;
  }

  private begin() {
    if (!this.wanted || this.running || this.fatal) return;
    const rec = this.rec ?? this.create();
    if (!rec) return;
    try {
      rec.start();
    } catch {
      // Still starting or closing: its end event starts the next session.
      return;
    }
    this.running = true;
    this.aborting = false;
    this.session += 1;
    this.startedAt = Date.now();
  }
}

/**
 * Listens while `wanted` is true (continuous, interim results, fr-FR), opening a new session when
 * the browser closes one. Handlers are read at call time: they can change on every render.
 */
export function useSpeechRecognition(wanted: boolean, handlers: RecognitionHandlers): void {
  const controller = useRef<RecognitionController | null>(null);
  if (!controller.current) controller.current = new RecognitionController(handlers);
  controller.current.handlers = handlers;

  useEffect(() => {
    controller.current?.setWanted(wanted);
  }, [wanted]);

  useEffect(() => () => controller.current?.dispose(), []);
}

/** 09 « Autoriser le micro »: asks the browser again. */
export async function requestMicrophone(): Promise<"granted" | "denied" | "missing"> {
  const media = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
  // Nothing to ask here: the recognition asks by itself when it starts.
  if (!media?.getUserMedia) return "granted";
  try {
    const stream = await media.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return "granted";
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    return name === "NotFoundError" || name === "OverconstrainedError" || name === "NotReadableError" ? "missing" : "denied";
  }
}

// ---------- Synthesis ----------

function synthesisAvailable(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

/** A French voice: from France first, a natural (online) one when the network is there. */
function frenchVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => /^fr(?:[-_]|$)/i.test(v.lang));
  if (voices.length === 0) return undefined;
  const france = voices.filter((v) => /^fr[-_]fr$/i.test(v.lang));
  let pool = france.length ? france : voices;
  if (navigator.onLine === false) {
    const local = pool.filter((v) => v.localService);
    if (local.length) pool = local;
  }
  return pool.find((v) => /natural|online|google/i.test(v.name)) ?? pool.find((v) => v.default) ?? pool[0];
}

class SynthesisController {
  readonly supported = synthesisAvailable();
  onActive: (active: boolean) => void = () => {};
  private queue: string[] = [];
  private index = 0;
  private generation = 0;
  private active = false;
  private held = false;
  private current: SpeechSynthesisUtterance | undefined;
  private done: (() => void) | undefined;
  private watchdog: number | undefined;
  private readonly warm = () => {
    window.speechSynthesis.getVoices();
  };

  attach() {
    if (!this.supported) return;
    this.warm();
    window.speechSynthesis.addEventListener?.("voiceschanged", this.warm);
  }

  detach() {
    if (!this.supported) return;
    window.speechSynthesis.removeEventListener?.("voiceschanged", this.warm);
    this.cancel();
  }

  /** Says `text` sentence by sentence; `done` runs once all of it was said (never after cancel()). */
  speak(text: string, done?: () => void) {
    this.cancel();
    this.queue = speechChunks(text);
    this.done = done;
    if (!this.supported || this.queue.length === 0) {
      this.finish();
      return;
    }
    this.setActive(true);
    this.schedule();
  }

  /** Stops at once; nothing is called back. */
  cancel() {
    this.generation += 1;
    window.clearTimeout(this.watchdog);
    this.queue = [];
    this.index = 0;
    this.held = false;
    this.current = undefined;
    this.done = undefined;
    if (this.supported) window.speechSynthesis.cancel();
    this.setActive(false);
  }

  /** Stops, keeping what is left from the sentence being said for resume(). */
  pause() {
    if (!this.active) return;
    this.generation += 1;
    window.clearTimeout(this.watchdog);
    this.current = undefined;
    this.held = this.index < this.queue.length;
    if (this.supported) window.speechSynthesis.cancel();
    this.setActive(false);
  }

  /** Goes on where pause() stopped. False when nothing was waiting. */
  resume(): boolean {
    if (!this.held) return false;
    this.held = false;
    this.setActive(true);
    this.schedule();
    return true;
  }

  isSpeaking(): boolean {
    return this.active;
  }

  private schedule() {
    const generation = this.generation;
    // Chrome may drop an utterance queued right after cancel().
    window.setTimeout(() => {
      if (generation === this.generation) this.next();
    }, 60);
  }

  private next() {
    window.clearTimeout(this.watchdog);
    if (this.index >= this.queue.length) {
      this.finish();
      return;
    }
    const sentence = this.queue[this.index];
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.lang = "fr-FR";
    const voice = frenchVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1.03;
    const advance = () => {
      if (this.current !== utterance) return;
      this.current = undefined;
      window.clearTimeout(this.watchdog);
      this.index += 1;
      this.next();
    };
    // An error (no French voice, no activation yet…) skips the sentence: the captions stay.
    utterance.onend = advance;
    utterance.onerror = advance;
    this.current = utterance;
    this.arm(utterance, advance, 2500 + sentence.length * 90);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      advance();
    }
  }

  /** Some voices never fire « end »: move on once the engine is silent. */
  private arm(utterance: SpeechSynthesisUtterance, advance: () => void, ms: number) {
    this.watchdog = window.setTimeout(() => {
      if (this.current !== utterance) return;
      if (window.speechSynthesis.speaking) this.arm(utterance, advance, 1500);
      else advance();
    }, ms);
  }

  private finish() {
    window.clearTimeout(this.watchdog);
    this.queue = [];
    this.index = 0;
    this.held = false;
    this.current = undefined;
    this.setActive(false);
    const done = this.done;
    this.done = undefined;
    done?.();
  }

  private setActive(on: boolean) {
    if (this.active === on) return;
    this.active = on;
    this.onActive(on);
  }
}

export type Synthesis = Pick<SynthesisController, "supported" | "speak" | "cancel" | "pause" | "resume" | "isSpeaking">;

/** Speech synthesis in French; `speaking` re-renders the page when the assistant starts or stops. */
export function useSpeechSynthesis(): { synth: Synthesis; speaking: boolean } {
  const [speaking, setSpeaking] = useState(false);
  const controller = useRef<SynthesisController | null>(null);
  if (!controller.current) controller.current = new SynthesisController();
  controller.current.onActive = setSpeaking;

  useEffect(() => {
    const c = controller.current!;
    c.attach();
    return () => c.detach();
  }, []);

  return { synth: controller.current, speaking };
}
