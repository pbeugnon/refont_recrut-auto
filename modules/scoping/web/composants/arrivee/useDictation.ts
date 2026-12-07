import { useCallback, useEffect, useRef, useState } from "react";

// Speedway 01 · 0 « Dicter »: the browser's own dictation (Web Speech API) writes into the
// textarea. Chrome, Edge and Safari have it (prefixed); elsewhere the button says it is not
// available. Nothing is recorded or sent by the POC itself.

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: { readonly transcript: string };
}

interface RecognitionEvent {
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResult };
}

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** What the recruiter reads when the dictation stops on its own (other codes stop silently). */
const PROBLEMS: Record<string, string> = {
  "not-allowed": "Le micro n’est pas autorisé : autorisez-le dans votre navigateur pour dicter.",
  "service-not-allowed": "La dictée n’est pas autorisée dans ce navigateur.",
  "audio-capture": "Aucun micro n’a été trouvé.",
  "no-speech": "Aucune parole détectée : la dictée s’est arrêtée.",
  network: "La dictée a besoin d’une connexion internet.",
};

export interface Dictation {
  supported: boolean;
  listening: boolean;
  start: () => void;
  /** Stops listening; what was said so far is written once more, without the words still being guessed. */
  stop: () => void;
  /** Stops listening and writes nothing more (the recruiter typed, or the page moves on). */
  release: () => void;
}

/**
 * `onTranscript` receives everything said since `start`, the final words then the words still being
 * guessed; at the end, the final words only.
 */
export function useDictation(onTranscript: (spoken: string) => void, onProblem: (message: string) => void): Dictation {
  const [Ctor] = useState(recognitionConstructor);
  const [listening, setListening] = useState(false);
  const current = useRef<Recognition | null>(null);
  const handlers = useRef({ onTranscript, onProblem });
  handlers.current = { onTranscript, onProblem };

  const release = useCallback(() => {
    const r = current.current;
    if (!r) return;
    r.onresult = null;
    r.onerror = null;
    r.onend = null;
    current.current = null;
    try {
      r.abort();
    } catch {
      // Already stopped.
    }
    setListening(false);
  }, []);

  // Leaving the page stops the microphone.
  useEffect(() => release, [release]);

  const start = useCallback(() => {
    if (!Ctor || current.current) return;
    const r = new Ctor();
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = true;
    let final = "";
    r.onresult = (event) => {
      const done: string[] = [];
      const guessed: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript.trim();
        if (text) (result.isFinal ? done : guessed).push(text);
      }
      final = done.join(" ");
      handlers.current.onTranscript([...done, ...guessed].join(" "));
    };
    r.onerror = (event) => {
      const message = PROBLEMS[event.error];
      if (message) handlers.current.onProblem(message);
    };
    r.onend = () => {
      current.current = null;
      setListening(false);
      handlers.current.onTranscript(final);
    };
    current.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      current.current = null;
      handlers.current.onProblem("La dictée n’a pas pu démarrer.");
    }
  }, [Ctor]);

  const stop = useCallback(() => {
    try {
      current.current?.stop();
    } catch {
      release();
    }
  }, [release]);

  return { supported: !!Ctor, listening, start, stop, release };
}
