import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { errorCode, outlookConfigured, readSession, signIn, signOut, type OutlookError, type OutlookSession } from "./auth";
import { busyBetween, OutlookExpired, type BusyRange } from "./graph";

// The recruiter's Outlook connection, shared by every screen of the tab (07 Créneaux, Rendez-vous).

const listeners = new Set<() => void>();
let current: OutlookSession | undefined = typeof window !== "undefined" ? readSession() : undefined;

function publish() {
  current = readSession();
  listeners.forEach((l) => l());
}

export interface Outlook {
  /** VITE_MS_CLIENT_ID is set: the real calendar can be connected. */
  configured: boolean;
  session?: OutlookSession;
  connecting: boolean;
  error?: OutlookError;
  connect(): Promise<void>;
  cancel(): void;
  disconnect(): void;
}

export function useOutlook(): Outlook {
  const session = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<OutlookError>();
  const abort = useRef<AbortController>();

  const connect = useCallback(async () => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setConnecting(true);
    setError(undefined);
    try {
      await signIn(controller.signal);
      publish();
    } catch (e) {
      if (!controller.signal.aborted) setError(errorCode(e));
    } finally {
      if (abort.current === controller) setConnecting(false);
    }
  }, []);
  const cancel = useCallback(() => {
    abort.current?.abort();
    setConnecting(false);
  }, []);
  const disconnect = useCallback(() => {
    signOut();
    publish();
  }, []);

  return { configured: outlookConfigured(), session, connecting, error, connect, cancel, disconnect };
}

export interface OutlookBusy {
  busy?: BusyRange[];
  /** When the calendar was read. */
  readAt?: number;
  loading: boolean;
  failed: boolean;
}

/** The recruiter's busy times between `from` and `to`, read once per range (and on demand). */
export function useOutlookBusy(session: OutlookSession | undefined, from: number, to: number): OutlookBusy & { reload(): void } {
  const [state, setState] = useState<OutlookBusy>({ loading: false, failed: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!session) {
      setState({ loading: false, failed: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, failed: false }));
    busyBetween(from, to).then(
      (busy) => live && setState({ busy, readAt: Date.now(), loading: false, failed: false }),
      (e) => {
        if (!live) return;
        if (e instanceof OutlookExpired) {
          signOut();
          publish();
        }
        setState({ loading: false, failed: true });
      },
    );
    return () => {
      live = false;
    };
  }, [session?.email, from, to, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}

export { publish as refreshOutlook };
