import type { IncomingMessage, ServerResponse } from "node:http";

// /api/voix — speech to text for the voice version of 01 (src/lib/voice/whisper.ts), served by the
// Vite dev (and preview) server so that GROQ_API_KEY stays on this machine.
//   GET  /api/voix/etat        → { whisper: boolean }
//   POST /api/voix/transcrire  body: audio/wav (16 kHz mono), header X-Lexique: words of the campaign
//                              → { text, logprob, noSpeech, seconds, ms }
// The audio is forwarded to Groq and dropped: never written, never logged (the screen says
// « L’audio n’est pas conservé, seule la transcription l’est »).
//
// Measured on SAPI voices (05/12): whisper-large-v3 is right where turbo hears « l’équipe d’Atta »
// for « l’équipe data »; a lexicon prompt helps the jargon but sometimes empties a one-word answer
// (« Oui. » → ""), so a short clip that comes back empty is asked again without it.
//
// Relief (07/12): each Whisper model has its own quota on Groq's free tier. A model that answers 429
// rests for the time Groq asks (retry-after, 60 s when it says nothing) and the turn goes to the spare
// model (whisper-large-v3-turbo: a little less exact, much better than a lost sentence). When both
// rest, 429 { retryAfter }: the voice scoping then listens with the browser's recognition.

export interface VoixEnv {
  apiKey?: string;
  model: string;
  /** Tried when `model` is out of quota. */
  spareModel?: string;
}

/** Until when each model rests after a 429 (ms since epoch), for this server instance. */
const restingUntil = new Map<string, number>();

function restFor(model: string, retryAfter: string | null) {
  const seconds = Number(retryAfter);
  restingUntil.set(model, Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000);
}

/** Seconds until the first of these models is back (0 if one is ready). */
function backIn(models: string[]): number {
  const now = Date.now();
  const waits = models.map((m) => Math.max(0, (restingUntil.get(m) ?? 0) - now));
  return Math.ceil(Math.min(...waits) / 1000);
}

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
/** 30 s of 16 kHz 16-bit mono is 960 kB. */
const MAX_BYTES = 2_000_000;

interface Segment {
  avg_logprob?: number;
  no_speech_prob?: number;
}

function readRaw(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BYTES) {
        reject(new Error("trop long"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

/** Seconds of a 16-bit mono WAV of the given sample rate (header 44 bytes). */
function wavSeconds(audio: Buffer): number {
  if (audio.length < 44) return 0;
  const rate = audio.readUInt32LE(24) || 16000;
  return (audio.length - 44) / 2 / rate;
}

async function transcribeWith(env: VoixEnv, model: string, audio: Buffer, prompt: string | undefined, signal: AbortSignal) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/wav" }), "tour.wav");
  form.append("model", model);
  form.append("language", "fr");
  form.append("temperature", "0");
  form.append("response_format", "verbose_json");
  if (prompt) form.append("prompt", prompt);
  const res = await fetch(GROQ_URL, { method: "POST", headers: { Authorization: `Bearer ${env.apiKey}` }, body: form, signal });
  if (res.status === 429) restFor(model, res.headers.get("retry-after"));
  if (!res.ok) throw Object.assign(new Error(`groq ${res.status}`), { status: res.status });
  const data = (await res.json()) as { text?: string; segments?: Segment[] };
  const segments = data.segments ?? [];
  const mean = (pick: (s: Segment) => number | undefined, fallback: number) => {
    const values = segments.map(pick).filter((v): v is number => typeof v === "number");
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : fallback;
  };
  return {
    text: (data.text ?? "").trim(),
    logprob: mean((s) => s.avg_logprob, 0),
    noSpeech: segments.length ? Math.max(...segments.map((s) => s.no_speech_prob ?? 0)) : 1,
  };
}

/** On the first model that is not resting; a 429 hands the turn to the next one at once. */
async function transcribe(env: VoixEnv, audio: Buffer, prompt: string | undefined, signal: AbortSignal) {
  const models = [env.model, env.spareModel].filter((m): m is string => !!m);
  let last: unknown = Object.assign(new Error("quota"), { status: 429 });
  for (const model of models) {
    if ((restingUntil.get(model) ?? 0) > Date.now()) continue;
    try {
      return { ...(await transcribeWith(env, model, audio, prompt, signal)), model };
    } catch (err) {
      last = err;
      if ((err as { status?: number }).status !== 429) throw err;
      console.warn(`[voix] quota Whisper atteint (${model}), modèle suivant`);
    }
  }
  throw last;
}

/** The lexicon sent by the page: short, printable, no line breaks. */
function lexicon(req: IncomingMessage): string | undefined {
  const raw = req.headers["x-lexique"];
  if (typeof raw !== "string" || !raw) return undefined;
  let text: string;
  try {
    text = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  text = text.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 600);
  return text || undefined;
}

export function voixHandler(env: VoixEnv) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const path = (req.url ?? "/").split("?")[0].replace(/\/+$/, "");
    if (req.method === "GET" && (path === "/etat" || path === "")) {
      json(res, 200, { whisper: !!env.apiKey, model: env.model, spareModel: env.spareModel ?? null });
      return;
    }
    if (req.method !== "POST" || path !== "/transcrire") {
      json(res, 404, { error: "introuvable" });
      return;
    }
    if (!env.apiKey) {
      // The page then listens with the browser's own recognition.
      json(res, 503, { error: "GROQ_API_KEY manquante dans .env" });
      return;
    }
    let audio: Buffer;
    try {
      audio = await readRaw(req);
    } catch {
      json(res, 413, { error: "audio trop long" });
      return;
    }
    if (audio.length < 44 || audio.toString("ascii", 0, 4) !== "RIFF" || audio.toString("ascii", 8, 12) !== "WAVE") {
      json(res, 400, { error: "WAV attendu" });
      return;
    }
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    const timer = setTimeout(() => controller.abort(), 12_000);
    const started = Date.now();
    const seconds = wavSeconds(audio);
    try {
      const prompt = lexicon(req);
      let out = await transcribe(env, audio, prompt, controller.signal);
      if (!out.text && prompt && seconds < 2.5) out = await transcribe(env, audio, undefined, controller.signal);
      json(res, 200, { ...out, seconds: Math.round(seconds * 100) / 100, ms: Date.now() - started });
    } catch (err) {
      if (controller.signal.aborted && res.writableEnded) return;
      const status = (err as { status?: number }).status;
      // 429 (quota) and the rest: the page says it did not hear and keeps listening.
      if (status === 429) {
        json(res, 429, { error: "quota", retryAfter: backIn([env.model, env.spareModel ?? env.model]) || 60 });
        return;
      }
      json(res, 502, { error: controller.signal.aborted ? "délai dépassé" : "transcription impossible" });
    } finally {
      clearTimeout(timer);
      audio.fill(0);
    }
  };
}
