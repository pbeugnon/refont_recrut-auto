import { useEffect, useRef, useState } from "react";
import type { TranscriptLine } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { mmss } from "../../../../../packages/socle/domaine/beta/format";
import type { ScriptLine } from "../../../domaine/beta/script";

// Live transcription (08b), simulated. The dialogue is typed line by line; the recording clock
// runs in accelerated time while people speak (about 2 minutes of demo ≈ 40 minutes of
// interview) and at normal speed once the dialogue is over. Pause stops both.

/** Accelerated time while the dialogue streams. */
export const LIVE_SPEED = 24;
const CHARS_PER_SECOND = 40;
const GAP_MS = 900;
const TICK_MS = 100;

interface EngineState {
  elapsed: number;
  index: number;
  chars: number;
  gap: number;
  lines: TranscriptLine[];
  last: number;
}

export interface LiveEngine {
  /** Recording time, in ms of interview. */
  elapsed: number;
  transcript: TranscriptLine[];
  /** A line is being written. */
  typing: boolean;
  /** Who is speaking right now. */
  speaker?: string;
  /** Question of the trame being discussed. */
  currentQuestionId?: string;
  finished: boolean;
  /** The transcript with the line being typed completed (for « Terminer l’entretien »). */
  snapshot: () => TranscriptLine[];
}

export function useLiveEngine(script: ScriptLine[], running: boolean, streaming: boolean): LiveEngine {
  const st = useRef<EngineState>({ elapsed: 0, index: 0, chars: 0, gap: 600, lines: [], last: Date.now() });
  const [, force] = useState(0);

  useEffect(() => {
    if (!running) return;
    st.current.last = Date.now();
    const id = setInterval(() => {
      const s = st.current;
      const now = Date.now();
      const dt = now - s.last;
      s.last = now;
      const speaking = streaming && s.index < script.length;
      s.elapsed += dt * (speaking ? LIVE_SPEED : 1);
      if (speaking) {
        if (s.gap > 0) s.gap -= dt;
        else {
          const line = script[s.index];
          if (s.chars === 0) s.lines = [...s.lines, { t: mmss(s.elapsed), who: line.who, text: "", questionId: line.questionId }];
          s.chars = Math.min(line.text.length, s.chars + Math.max(1, Math.round((dt * CHARS_PER_SECOND) / 1000)));
          const lines = s.lines.slice();
          lines[lines.length - 1] = { ...lines[lines.length - 1], text: line.text.slice(0, s.chars) };
          s.lines = lines;
          if (s.chars >= line.text.length) {
            s.index += 1;
            s.chars = 0;
            s.gap = GAP_MS;
          }
        }
      }
      force((x) => x + 1);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [running, streaming, script]);

  const s = st.current;
  const typing = s.chars > 0;
  const lastLine = s.lines[s.lines.length - 1];
  return {
    elapsed: s.elapsed,
    transcript: s.lines,
    typing,
    speaker: typing ? lastLine?.who : undefined,
    currentQuestionId: lastLine?.questionId,
    finished: s.index >= script.length,
    snapshot: () => {
      const cur = st.current;
      if (cur.chars === 0) return cur.lines;
      const lines = cur.lines.slice();
      lines[lines.length - 1] = { ...lines[lines.length - 1], text: script[cur.index].text };
      return lines;
    },
  };
}
