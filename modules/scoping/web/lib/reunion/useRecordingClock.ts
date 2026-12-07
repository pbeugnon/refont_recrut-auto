import { useEffect, useRef, useState } from "react";

// Speedway 01d · the clock of the simulated recording. The demo plays about one recorded minute
// every 2 seconds (30 recorded seconds a second); « Accélérer la démo » plays four times faster.
// While it runs, the position is handed to `onSave` about every 2 seconds, so a reload resumes
// where the recording was. Nothing is saved when the clock stops or the screen closes: the page
// saves the position with the change itself (pause, end), from the campaign as last rendered — a
// save from a cleanup could carry an older state of the meeting and undo that change.

/** Recorded seconds per real second. */
export const DEMO_RATE = 30;
export const FAST_RATE = 120;

const TICK_MS = 200;
const SAVE_EVERY_MS = 2000;

interface Options {
  /** The saved position, in seconds. */
  initial: number;
  running: boolean;
  /** Recorded seconds per real second. */
  rate: number;
  /** The clock stops there. */
  end: number;
  /** Receives whole seconds, regularly while running. */
  onSave: (seconds: number) => void;
}

export function useRecordingClock({ initial, running, rate, end, onSave }: Options): number {
  const [elapsed, setElapsed] = useState(() => Math.min(end, initial));
  const position = useRef(Math.min(end, initial));
  const save = useRef(onSave);
  save.current = onSave;

  // While stopped, the saved position is the truth (a restart, a pause saved by the page).
  useEffect(() => {
    if (running) return;
    const next = Math.min(end, initial);
    position.current = next;
    setElapsed(next);
  }, [initial, running, end]);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let saved = last;
    const id = window.setInterval(() => {
      const now = performance.now();
      // Measured, not counted: a throttled background tab catches up instead of slowing down.
      const next = Math.min(end, position.current + ((now - last) / 1000) * rate);
      last = now;
      position.current = next;
      setElapsed(next);
      if (now - saved >= SAVE_EVERY_MS || next >= end) {
        saved = now;
        save.current(Math.floor(next));
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, rate, end]);

  return elapsed;
}
