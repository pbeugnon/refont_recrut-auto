import { useEffect, useRef, useState } from "react";
import { captureSupported, whisperAvailable, WhisperListener, type ListenerHandlers } from "../../../../../packages/socle/domaine/voix/whisper";

// The voice version of 01 listens through Whisper (lib/voice/whisper.ts) when the dev server has a
// Groq key and the page can capture the microphone; otherwise through the browser's own
// recognition (speech.ts). Both hand a finished turn to the same conversation.

export type Ear = "whisper" | "browser";

/** Which ear the page listens with: the browser's recognition at first, Whisper once the server says it can. */
export function useEarChoice(browserCan: boolean): { ear: Ear | undefined; checking: boolean; giveUpWhisper: () => void } {
  const [ear, setEar] = useState<Ear | undefined>(browserCan ? "browser" : undefined);
  const [checking, setChecking] = useState(() => captureSupported());
  const gaveUp = useRef(false);
  useEffect(() => {
    if (!captureSupported()) return;
    let live = true;
    void whisperAvailable().then((ok) => {
      if (!live) return;
      setChecking(false);
      if (ok && !gaveUp.current) setEar("whisper");
    });
    return () => {
      live = false;
    };
  }, []);
  return {
    ear,
    checking,
    giveUpWhisper: () => {
      gaveUp.current = true;
      setEar(browserCan ? "browser" : undefined);
    },
  };
}

export interface WhisperEarState {
  /** The microphone is wanted (conversation started, not muted, not paused, page visible, no block). */
  open: boolean;
  /** The assistant is speaking: only a voice above its own starts a turn. */
  echo: boolean;
  /** Words of the campaign for Whisper (client, technologies, titles). */
  lexicon: string;
}

/**
 * Listens with Whisper while `state.open`. The microphone stays captured once granted (pausing
 * ignores the frames) so that muting and resuming do not ask the permission again.
 */
export function useWhisperEar(enabled: boolean, state: WhisperEarState, handlers: ListenerHandlers): { falseBargeIn: () => void; cancelPending: () => void } {
  const listener = useRef<WhisperListener | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const proxy: ListenerHandlers = {
    onSpeechStart: () => handlersRef.current.onSpeechStart(),
    onTranscribing: () => handlersRef.current.onTranscribing(),
    onTurn: (t) => handlersRef.current.onTurn(t),
    onNothing: (r) => handlersRef.current.onNothing(r),
    onError: (c) => handlersRef.current.onError(c),
  };

  useEffect(() => {
    if (!enabled) {
      listener.current?.dispose();
      listener.current = null;
      return;
    }
    if (!state.open) {
      listener.current?.setPaused(true);
      return;
    }
    if (!listener.current) {
      const l = new WhisperListener(proxy);
      l.lexicon = state.lexicon;
      l.setEcho(state.echo);
      listener.current = l;
      void l.start().then((ok) => {
        if (!ok && listener.current === l) {
          l.dispose();
          listener.current = null;
        }
      });
    }
    listener.current.setPaused(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, state.open]);

  useEffect(() => {
    listener.current?.setEcho(state.echo);
  }, [state.echo, state.open]);

  useEffect(() => {
    if (listener.current) listener.current.lexicon = state.lexicon;
  }, [state.lexicon, state.open]);

  useEffect(
    () => () => {
      listener.current?.dispose();
      listener.current = null;
    },
    [],
  );

  return {
    falseBargeIn: () => listener.current?.falseBargeIn(),
    cancelPending: () => listener.current?.cancelPending(),
  };
}
