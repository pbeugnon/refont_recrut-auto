import { useEffect, useRef, useState } from "react";
import type { TranscriptLine } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { mmss } from "../../../../../packages/socle/domaine/beta/format";
import { WhisperListener, type ListenerError } from "../../../../../packages/socle/domaine/voix/whisper";
import type { SalleParticipant } from "./useSalle";

// Live transcription of a real interview (08b). One Whisper listener per participant, on their own
// audio track from the video room: every sentence knows who said it, with no echo of the others.
// Only the text is kept (REC-212: as transcribed); the audio goes to /api/voix and is not stored.

interface Heard extends TranscriptLine {
  /** Recording time at which the sentence began, for the order. */
  ms: number;
}

interface Ear {
  listener: WhisperListener;
  track: MediaStreamTrack;
  /** Recording time when the current turn began. */
  turnAt: number;
}

export interface LiveTranscription {
  transcript: TranscriptLine[];
  /** A sentence is being transcribed. */
  pending: boolean;
  error?: ListenerError;
}

/**
 * @param elapsed recording time now, in ms (paused time excluded)
 * @param who     how a participant is named in the transcript
 */
export function useTranscription(participants: SalleParticipant[], running: boolean, elapsed: () => number, who: (p: SalleParticipant) => string, lexicon = ""): LiveTranscription {
  const [lines, setLines] = useState<Heard[]>([]);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<ListenerError>();
  const ears = useRef(new Map<string, Ear>());
  const now = useRef(elapsed);
  now.current = elapsed;
  const name = useRef(who);
  name.current = who;

  useEffect(() => {
    const wanted = new Map(participants.filter((p) => p.audio).map((p) => [p.id, p]));
    for (const [id, ear] of ears.current) {
      const p = wanted.get(id);
      if (!p || p.audio !== ear.track) {
        ear.listener.dispose();
        ears.current.delete(id);
      }
    }
    for (const p of wanted.values()) {
      if (ears.current.has(p.id) || !p.audio) continue;
      const speaker = p;
      const ear: Ear = {
        track: p.audio,
        turnAt: 0,
        listener: new WhisperListener({
          onSpeechStart: () => {
            ear.turnAt = now.current();
          },
          onTranscribing: () => setPending((n) => n + 1),
          onTurn: (turn) => {
            setPending((n) => Math.max(0, n - 1));
            const line: Heard = { ms: ear.turnAt, t: mmss(ear.turnAt), who: name.current(speaker), text: turn.text };
            setLines((prev) => [...prev, line].sort((a, b) => a.ms - b.ms));
          },
          onNothing: (reason) => {
            if (reason !== "noise") setPending((n) => Math.max(0, n - 1));
          },
          onError: (code) => {
            setPending(0);
            setError(code);
          },
        }),
      };
      ear.listener.lexicon = lexicon;
      ears.current.set(p.id, ear);
      void ear.listener.start(new MediaStream([p.audio]));
    }
  }, [participants, lexicon]);

  useEffect(() => {
    for (const ear of ears.current.values()) ear.listener.setPaused(!running);
  }, [running, participants]);

  useEffect(() => {
    const all = ears.current;
    return () => {
      for (const ear of all.values()) ear.listener.dispose();
      all.clear();
    };
  }, []);

  return { transcript: lines.map(({ t, who: w, text }) => ({ t, who: w, text })), pending: pending > 0, error };
}
