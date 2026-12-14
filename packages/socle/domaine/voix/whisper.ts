// Listening through Whisper (voice version of 01, live meeting 01d, interview 08b): the microphone,
// or an audio stream the page already has (a participant of the video room), is captured, an
// end-of-turn detector (vad.ts) cuts what the recruiter says into turns, and each turn is sent as a
// WAV to /api/voix/transcrire (server/voix.ts → Groq whisper-large-v3). The page then hands the text
// to the same conversation as the written version (useScopingChat.send).
//
// Echo: while the assistant speaks, the detector only starts a turn on a voice clearly above the
// assistant's own voice heard back in the microphone (barge-in); the page also drops any transcript
// that only repeats what the assistant just said (components/voice/text.ts, withoutEcho).

import { encodeWav } from "./wav";
import { createVad, FRAME, type Vad, type VadOptions } from "./vad";

export type ListenerError = "not-allowed" | "audio-capture" | "unsupported" | "network" | "quota" | "unavailable";

export interface HeardTurn {
  /** As transcribed (REC-212: stored as is). */
  text: string;
  /** 0–1, from Whisper's mean log-probability. */
  confidence: number;
  seconds: number;
  /** Server time of the transcription. */
  ms: number;
}

export interface ListenerHandlers {
  /** A voice starts (the page may stop the assistant: barge-in). */
  onSpeechStart(): void;
  /** The turn is over, its transcript is on its way. */
  onTranscribing(): void;
  onTurn(turn: HeardTurn): void;
  /** A turn that gave nothing usable: a cough, a noise, silence, or speech too unclear to keep. */
  onNothing(reason: "noise" | "empty" | "unclear" | "failed"): void;
  onError(code: ListenerError): void;
}

const RATE = 16000;
const PRE_ROLL_MS = 300;

/** Whisper's usual inventions on silence or noise (subtitles credits…): never a recruiter's answer. */
const HALLUCINATIONS = [
  /sous-titr/i,
  /amara\.org/i,
  /merci d['’]avoir regard/i,
  /abonnez-vous/i,
  /^\s*(?:\.|…|merci\.?)\s*$/i,
  /radio-canada/i,
];

let serverState: Promise<boolean> | undefined;

/** The dev server has a Groq key for Whisper (cached for the session). */
export function whisperAvailable(): Promise<boolean> {
  if (!serverState) {
    serverState = fetch("/api/voix/etat", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ whisper?: boolean }>) : { whisper: false }))
      .then((d) => !!d.whisper)
      .catch(() => false);
  }
  return serverState;
}

/** The page can capture the microphone itself (needed for Whisper). */
export function captureSupported(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode === "function";
}

// The worklet resamples the microphone to 16 kHz (linear) and posts frames of 320 samples (20 ms).
const WORKLET = `
class Frames extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / ${RATE}; this.pos = 0; this.last = 0; this.out = new Float32Array(${FRAME}); this.n = 0; }
  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;
    let pos = this.pos;
    while (pos < input.length) {
      const i = Math.floor(pos), f = pos - i;
      const a = i === 0 && f < 0 ? this.last : input[i], b = i + 1 < input.length ? input[i + 1] : input[i];
      this.out[this.n++] = a + (b - a) * f;
      if (this.n === ${FRAME}) { this.port.postMessage(this.out.slice(0)); this.n = 0; }
      pos += this.step;
    }
    this.pos = pos - input.length;
    this.last = input[input.length - 1];
    return true;
  }
}
registerProcessor("speedway-frames", Frames);
`;

export class WhisperListener {
  handlers: ListenerHandlers;
  /** Words of the campaign that help Whisper with the jargon (client, technologies, titles). */
  lexicon = "";
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  /** The stream was given by the page: it is not ours to stop. */
  private borrowed = false;
  private node: AudioWorkletNode | null = null;
  private vad: Vad;
  private t = 0;
  private echo = false;
  private paused = false;
  private disposed = false;
  private ring: Float32Array[] = [];
  private turn: Float32Array[] | null = null;
  private inflight = new Set<AbortController>();

  constructor(handlers: ListenerHandlers, vad: VadOptions = {}) {
    this.handlers = handlers;
    this.vad = createVad(vad);
  }

  /**
   * Opens the microphone, or listens to `source` (a remote participant’s audio, already played by
   * the page). Resolves false (after onError) when it cannot listen.
   */
  async start(source?: MediaStream): Promise<boolean> {
    if (this.ctx) return true;
    if (!captureSupported()) {
      this.handlers.onError("unsupported");
      return false;
    }
    if (source) {
      this.stream = source;
      this.borrowed = true;
    } else try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      this.handlers.onError(name === "NotAllowedError" || name === "SecurityError" ? "not-allowed" : "audio-capture");
      return false;
    }
    if (this.disposed) {
      if (!this.borrowed) this.stream.getTracks().forEach((track) => track.stop());
      return false;
    }
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const source = ctx.createMediaStreamSource(this.stream);
      const node = new AudioWorkletNode(ctx, "speedway-frames");
      node.port.onmessage = (e: MessageEvent<Float32Array>) => this.frame(e.data);
      source.connect(node);
      // Not connected to the speakers: the worklet runs because its output is pulled by a muted gain.
      const mute = ctx.createGain();
      mute.gain.value = 0;
      node.connect(mute).connect(ctx.destination);
      this.node = node;
      if (ctx.state !== "running") await ctx.resume();
      return true;
    } catch {
      this.stop();
      this.handlers.onError("audio-capture");
      return false;
    }
  }

  /** The assistant is speaking: a turn must rise above its voice. */
  setEcho(on: boolean) {
    this.echo = on;
  }

  /** Muted by the recruiter or while the page is hidden: frames are ignored, a turn in progress is dropped. */
  setPaused(on: boolean) {
    this.paused = on;
    if (on) this.turn = null;
  }

  /** The turn that interrupted the assistant was its own voice: be stricter for the rest of the session. */
  falseBargeIn() {
    this.vad.falseBargeIn();
  }

  /** Turns already sent are forgotten (the page moved on). */
  cancelPending() {
    for (const c of this.inflight) c.abort();
    this.inflight.clear();
  }

  stop() {
    this.cancelPending();
    if (this.node) this.node.port.onmessage = null;
    this.node?.disconnect();
    this.node = null;
    if (!this.borrowed) this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.borrowed = false;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.turn = null;
    this.ring = [];
  }

  dispose() {
    this.disposed = true;
    this.stop();
  }

  private frame(frame: Float32Array) {
    if (this.disposed || this.paused) return;
    this.t += 20;
    if (this.turn) this.turn.push(frame);
    else {
      this.ring.push(frame);
      if (this.ring.length > PRE_ROLL_MS / 20 + 12) this.ring.shift();
    }
    const event = this.vad.push(frame, this.t, { echo: this.echo });
    if (!event) return;
    if (event.type === "start") {
      // The onset window already went by: keep it, plus 300 ms before the first voiced frame.
      const back = Math.ceil((this.t - event.at + PRE_ROLL_MS) / 20);
      this.turn = this.ring.slice(-back);
      this.ring = [];
      this.handlers.onSpeechStart();
      return;
    }
    const frames = this.turn;
    this.turn = null;
    if (event.type !== "end" || !frames) {
      this.handlers.onNothing("noise");
      return;
    }
    // Keep 200 ms of the trailing silence: Whisper ends sentences better with a little air.
    const trim = Math.max(0, Math.floor((event.at - event.lastVoicedAt - 200) / 20));
    const kept = trim ? frames.slice(0, frames.length - trim) : frames;
    const samples = new Float32Array(kept.length * FRAME);
    kept.forEach((f, i) => samples.set(f, i * FRAME));
    this.handlers.onTranscribing();
    void this.send(samples);
  }

  private async send(samples: Float32Array) {
    const controller = new AbortController();
    this.inflight.add(controller);
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch("/api/voix/transcrire", {
        method: "POST",
        headers: { "Content-Type": "audio/wav", ...(this.lexicon ? { "X-Lexique": encodeURIComponent(this.lexicon.slice(0, 500)) } : {}) },
        body: encodeWav(samples, RATE),
        signal: controller.signal,
      });
      if (this.disposed || !this.inflight.has(controller)) return;
      if (res.status === 503 || res.status === 404) {
        serverState = Promise.resolve(false);
        this.handlers.onError("unavailable");
        return;
      }
      if (res.status === 429) {
        this.handlers.onError("quota");
        return;
      }
      if (!res.ok) {
        this.handlers.onNothing("failed");
        return;
      }
      const data = (await res.json()) as { text?: string; logprob?: number; noSpeech?: number; seconds?: number; ms?: number };
      const text = (data.text ?? "").replace(/\s+/g, " ").trim();
      const logprob = data.logprob ?? -1;
      const noSpeech = data.noSpeech ?? 0;
      if (!text || HALLUCINATIONS.some((re) => re.test(text))) {
        this.handlers.onNothing("empty");
        return;
      }
      if ((noSpeech > 0.6 && logprob < -0.7) || logprob < -1.2) {
        this.handlers.onNothing("unclear");
        return;
      }
      this.handlers.onTurn({ text, confidence: Math.max(0, Math.min(1, Math.exp(logprob))), seconds: data.seconds ?? samples.length / RATE, ms: data.ms ?? 0 });
    } catch {
      if (this.disposed || controller.signal.aborted) {
        // Abandoned by the page, or too slow: the page says it did not hear.
        if (!this.disposed && this.inflight.has(controller)) this.handlers.onNothing("failed");
        return;
      }
      this.handlers.onError("network");
    } finally {
      window.clearTimeout(timer);
      this.inflight.delete(controller);
    }
  }
}
