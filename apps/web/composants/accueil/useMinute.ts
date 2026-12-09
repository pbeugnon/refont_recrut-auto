import { useEffect, useState } from "react";

// Speedway 00 · Accueil: « now », floored to the minute and moved at each new minute, so that the
// kicker (« 13 H 35 »), « DANS 25 MIN » and the lists agree with each other.

const MINUTE = 60_000;

function floorMinute(ts: number): number {
  return Math.floor(ts / MINUTE) * MINUTE;
}

export function useMinute(): number {
  const [now, setNow] = useState(() => floorMinute(Date.now()));
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const tick = () => setNow(floorMinute(Date.now()));
    // First tick on the next minute, then every minute.
    const timeout = setTimeout(() => {
      tick();
      interval = setInterval(tick, MINUTE);
    }, MINUTE - (Date.now() % MINUTE) + 50);
    // Timers sleep in a background tab: catch up when the page shows again.
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}
