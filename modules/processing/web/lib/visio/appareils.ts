import { useCallback, useEffect, useRef, useState } from "react";

// The sas of the video room (08b, maquettes 47 and 48): the person checks their own camera, micro
// and sound before entering. Everything stays in the browser: nothing is sent nor recorded.

export interface Appareil {
  id: string;
  label: string;
}

export interface Appareils {
  cameras: Appareil[];
  micros: Appareil[];
  /** Empty where the browser cannot choose its speaker (Firefox, Safari). */
  hautParleurs: Appareil[];
}

const NONE: Appareils = { cameras: [], micros: [], hautParleurs: [] };

function label(d: MediaDeviceInfo, n: number, kind: string): string {
  // « Default - Casque (…) » → « Casque (…) »; without permission the browser gives no label.
  return d.label.replace(/^(Default|Communications|Par défaut|Communication)\s*-\s*/i, "") || `${kind} ${n + 1}`;
}

/** The devices of this computer; read again when one is plugged or unplugged. */
export function useAppareils(ready: boolean): Appareils {
  const [list, setList] = useState<Appareils>(NONE);
  useEffect(() => {
    if (!ready || !navigator.mediaDevices?.enumerateDevices) return;
    let live = true;
    const read = () =>
      navigator.mediaDevices.enumerateDevices().then((all) => {
        if (!live) return;
        // Chrome lists « default » and « communications » again on top of the real devices.
        const of = (kind: MediaDeviceKind, name: string) => {
          const mine = all.filter((d) => d.kind === kind && d.deviceId !== "communications");
          const real = mine.filter((d) => d.deviceId !== "default");
          return (real.length ? real : mine).map((d, k) => ({ id: d.deviceId, label: label(d, k, name) }));
        };
        setList({ cameras: of("videoinput", "Caméra"), micros: of("audioinput", "Micro"), hautParleurs: of("audiooutput", "Haut-parleur") });
      });
    void read();
    navigator.mediaDevices.addEventListener("devicechange", read);
    return () => {
      live = false;
      navigator.mediaDevices.removeEventListener("devicechange", read);
    };
  }, [ready]);
  return list;
}

export type ApercuErreur = "refuse" | "absent";

export interface Apercu {
  stream?: MediaStream;
  /** Micro level, 0 to 1 (about ten times a second). */
  level: number;
  /** The micro has been heard at least once since it opened. */
  heard: boolean;
  camera: boolean;
  micro: boolean;
  erreur?: ApercuErreur;
  /** True once the browser answered (allowed, refused or no device). */
  ready: boolean;
}

/** Local preview of the chosen camera and micro, with the micro's level; stopped when left. */
export function useApercu(o: { video?: string; audio?: string; camOn: boolean; micOn: boolean }): Apercu {
  const [state, setState] = useState<Omit<Apercu, "level" | "heard">>({ camera: false, micro: false, ready: false });
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const stream = useRef<MediaStream>();

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState({ camera: false, micro: false, ready: true, erreur: "absent" });
      return;
    }
    let live = true;
    let ctx: AudioContext | undefined;
    let raf = 0;
    const want = { video: o.camOn ? (o.video ? { deviceId: { exact: o.video } } : true) : false, audio: o.micOn ? (o.audio ? { deviceId: { exact: o.audio } } : true) : false };
    if (!want.video && !want.audio) {
      setState({ camera: false, micro: false, ready: true });
      setLevel(0);
      return;
    }
    const open = async (): Promise<MediaStream> => {
      try {
        return await navigator.mediaDevices.getUserMedia(want);
      } catch (e) {
        // A camera refused or missing must not take the micro with it: try the micro alone.
        if (want.video && want.audio) return navigator.mediaDevices.getUserMedia({ audio: want.audio });
        throw e;
      }
    };
    open()
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        const mic = s.getAudioTracks()[0];
        setState({ stream: s, camera: s.getVideoTracks().length > 0, micro: !!mic, ready: true });
        if (!mic) return;
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(new MediaStream([mic])).connect(analyser);
        const data = new Float32Array(analyser.fftSize);
        let last = 0;
        const tick = (t: number) => {
          raf = requestAnimationFrame(tick);
          if (t - last < 100) return;
          last = t;
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += v * v;
          const v = Math.min(1, Math.sqrt(sum / data.length) * 6);
          setLevel(v);
          if (v > 0.12) setHeard(true);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch((e: Error) => {
        if (!live) return;
        setState({ camera: false, micro: false, ready: true, erreur: e.name === "NotAllowedError" || e.name === "SecurityError" ? "refuse" : "absent" });
      });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      void ctx?.close().catch(() => undefined);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = undefined;
      setLevel(0);
    };
  }, [o.video, o.audio, o.camOn, o.micOn]);

  return { ...state, level, heard };
}

/** A short two-note chime on the chosen speaker (where the browser lets choose it). */
export async function jouerSonTest(speaker?: string): Promise<void> {
  const ctx = new AudioContext();
  const sink = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
  if (speaker && sink.setSinkId) await sink.setSinkId(speaker).catch(() => undefined);
  const now = ctx.currentTime;
  [660, 880].forEach((hz, k) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, now + k * 0.28);
    gain.gain.exponentialRampToValueAtTime(0.25, now + k * 0.28 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + k * 0.28 + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + k * 0.28);
    osc.stop(now + k * 0.28 + 0.55);
  });
  await new Promise((r) => setTimeout(r, 1000));
  await ctx.close().catch(() => undefined);
}

export type Qualite = "bonne" | "moyenne" | "faible" | "coupee";

/** Round trip to the server (median of three), measured in the browser. */
export function useConnexion(): { qualite?: Qualite; ms?: number; mesurer: () => void } {
  const [r, setR] = useState<{ qualite?: Qualite; ms?: number }>({});
  const mesurer = useCallback(() => {
    setR({});
    void (async () => {
      const times: number[] = [];
      for (let k = 0; k < 3; k++) {
        const t = performance.now();
        try {
          await fetch(`/api/processing/visio/etat?t=${Date.now()}`, { cache: "no-store" });
          times.push(performance.now() - t);
        } catch {
          /* counted as missing */
        }
      }
      if (!times.length) return setR({ qualite: "coupee" });
      const ms = Math.round(times.sort((a, b) => a - b)[Math.floor(times.length / 2)]);
      setR({ ms, qualite: ms < 150 ? "bonne" : ms < 400 ? "moyenne" : "faible" });
    })();
  }, []);
  useEffect(() => mesurer(), [mesurer]);
  return { ...r, mesurer };
}
