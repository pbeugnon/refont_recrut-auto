// End-of-turn detector on 20 ms frames of 16 kHz mono, fed by the capture worklet (capture.ts).
// Three cues:
//  - energy above a noise floor = 10th percentile of the last 3 s of frame levels (calibrated on the
//    first 300 ms, follows a fan switching on within ~3 s, unaffected by speech, which has gaps);
//  - periodicity (a voice has a pitch: normalized autocorrelation of the pre-emphasized signal over
//    80-400 Hz): needed to START a turn and to keep it, so clicks, breath, a fan, paper are not turns;
//  - silence for `hangoverMs` ends the turn.
// Measured offline on SAPI voices in three rooms (05/12): 900 ms splits a sentence with a pause in
// two, 1 200 ms keeps it whole with no false turn; barge-in over the assistant's own voice heard at
// −12 dB is confirmed in ~680 ms, with no false start.

export const VAD_DEFAULTS = {
  frameMs: 20,
  calibrationMs: 300,
  floorWindowMs: 3000,
  marginDb: 10,
  absFloorDb: -60,
  /** Autocorrelation peak that makes a frame "pitched". */
  periodic: 0.45,
  /** Energy-voiced time within the onset window… */
  onsetMs: 100,
  /** …of which pitched, to start a turn. */
  onsetPitchedMs: 60,
  onsetWindowMs: 240,
  hangoverMs: 1200,
  /** A turn with less pitched time is dropped (cough, click, breath). */
  minPitchedMs: 160,
  maxTurnMs: 30000,
  /** In a turn, this long without a pitched frame: it was noise. */
  noPitchMs: 1500,
  /** While the assistant speaks, a turn must rise this much above its voice heard in the microphone. */
  echoMarginDb: 3,
  echoWindowMs: 1500,
  /** No barge-in in the first 300 ms of the assistant's speech (its level is not known yet). */
  echoWarmupMs: 300,
};

export type VadOptions = Partial<typeof VAD_DEFAULTS>;

export type VadEvent =
  | { type: "start"; at: number }
  | { type: "end"; at: number; startAt: number; lastVoicedAt: number; pitchedMs: number; forced: boolean }
  | { type: "drop" | "noise"; at: number; startAt: number; pitchedMs: number };

export const FRAME = 320;

export function levelDb(frame: Float32Array): number {
  let s = 0;
  for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i];
  return 10 * Math.log10(s / frame.length + 1e-12);
}

/** Normalized autocorrelation peak over lags 40..200 (400..80 Hz) of the pre-emphasized 40 ms window. */
export function pitchiness(win: Float32Array): number {
  const n = win.length;
  const y = new Float32Array(n);
  for (let i = 1; i < n; i++) y[i] = win[i] - 0.97 * win[i - 1];
  let best = 0;
  for (let lag = 40; lag <= 200; lag += 2) {
    let num = 0;
    let e1 = 0;
    let e2 = 0;
    for (let i = 1; i + lag < n; i++) {
      const a = y[i];
      const b = y[i + lag];
      num += a * b;
      e1 += a * a;
      e2 += b * b;
    }
    const r = num / Math.sqrt(e1 * e2 + 1e-12);
    if (r > best) best = r;
  }
  return best;
}

export interface Vad {
  inTurn(): boolean;
  floor(): number;
  /** After a false barge-in (the assistant's own voice), the bar rises 3 dB for the session (max +9). */
  falseBargeIn(): void;
  /** One frame of FRAME samples at time `t` (ms since the start). `echo`: the assistant is speaking. */
  push(frame: Float32Array, t: number, opts?: { echo?: boolean }): VadEvent | null;
}

export function createVad(options: VadOptions = {}): Vad {
  const o = { ...VAD_DEFAULTS, ...options };
  // The "no pitch" rule must stay longer than the end-of-turn silence: a sentence ending on an unvoiced
  // sound (« … poste », « … s ») stops being pitched before it stops being loud, so with a long hangover
  // (meetings: 1 500 ms) the noise rule fired first and threw the whole sentence away (06/12).
  const noPitchMs = Math.max(o.noPitchMs, o.hangoverMs + 500);
  const histLen = Math.round(o.floorWindowMs / o.frameMs);
  const winFrames = Math.round(o.onsetWindowMs / o.frameMs);
  const levels: number[] = [];
  const echoLevels: number[] = [];
  let echoSince: number | null = null;
  let echoBoostDb = 0;
  let prev = new Float32Array(FRAME);
  let floor = -90;
  let calibrated = false;
  let inTurn = false;
  let recent: { voiced: boolean; pitched: boolean }[] = [];
  let startAt = 0;
  let lastVoicedAt = 0;
  let lastPitchedAt = 0;
  let pitchedMs = 0;
  let silenceMs = 0;

  return {
    inTurn: () => inTurn,
    floor: () => floor,
    falseBargeIn() {
      echoBoostDb = Math.min(9, echoBoostDb + 3);
    },
    push(frame, t, { echo = false } = {}) {
      const level = levelDb(frame);
      if (echo) {
        if (echoSince === null) echoSince = t;
        if (!inTurn) {
          echoLevels.push(level);
          if (echoLevels.length > o.echoWindowMs / o.frameMs) echoLevels.shift();
        }
      } else {
        echoSince = null;
        echoLevels.length = 0;
      }
      levels.push(level);
      if (levels.length > histLen) levels.shift();
      const win = new Float32Array(FRAME * 2);
      win.set(prev, 0);
      win.set(frame, FRAME);
      prev = frame.slice();
      if (!calibrated) {
        if (t < o.calibrationMs) return null;
        calibrated = true;
      }
      const sorted = [...levels].sort((a, b) => a - b);
      floor = sorted[Math.floor(sorted.length * 0.1)];
      let bar = Math.max(floor + o.marginDb, o.absFloorDb);
      if (echo) {
        if (t - (echoSince ?? t) < o.echoWarmupMs || echoLevels.length < 5) bar = Infinity;
        else {
          const e = [...echoLevels].sort((a, b) => a - b);
          bar = Math.max(bar, e[Math.floor(e.length * 0.9)] + o.echoMarginDb + echoBoostDb);
        }
      }
      const voiced = level > bar;
      const pitched = voiced && pitchiness(win) >= o.periodic;
      if (!inTurn) {
        recent.push({ voiced, pitched });
        if (recent.length > winFrames) recent.shift();
        const v = recent.filter((f) => f.voiced).length * o.frameMs;
        const p = recent.filter((f) => f.pitched).length * o.frameMs;
        if (v >= o.onsetMs && p >= o.onsetPitchedMs) {
          inTurn = true;
          const first = recent.findIndex((f) => f.voiced);
          startAt = t - (recent.length - first) * o.frameMs;
          pitchedMs = p;
          lastVoicedAt = lastPitchedAt = t;
          silenceMs = 0;
          recent = [];
          return { type: "start", at: startAt };
        }
        return null;
      }
      if (voiced) {
        silenceMs = 0;
        lastVoicedAt = t;
      } else silenceMs += o.frameMs;
      if (pitched) {
        pitchedMs += o.frameMs;
        lastPitchedAt = t;
      }
      if (t - lastPitchedAt >= noPitchMs && silenceMs < o.hangoverMs) {
        inTurn = false;
        return { type: "noise", at: t, startAt, pitchedMs };
      }
      if (silenceMs >= o.hangoverMs || t - startAt >= o.maxTurnMs) {
        inTurn = false;
        if (pitchedMs < o.minPitchedMs) return { type: "drop", at: t, startAt, pitchedMs };
        return { type: "end", at: t, startAt, lastVoicedAt, pitchedMs, forced: silenceMs < o.hangoverMs };
      }
      return null;
    },
  };
}
