import { useCallback, useEffect, useRef, useState } from "react";
import type { Participant, Room } from "livekit-client";
import { parseMessage, type VisioMessage, type VisioRole } from "../../../domaine/visio/salle";

// The Speedway video room (08b), on LiveKit. The page asks /api/processing/visio/jeton for an access
// token, joins the room with camera and microphone, and gets back one view per participant: their
// video, their own audio track (transcribed apart, so each sentence knows who said it) and whether
// they are speaking. livekit-client is loaded only when a room opens.

export type SalleState = "idle" | "connecting" | "connected" | "reconnecting" | "disconnected" | "error";

export interface SalleParticipant {
  id: string;
  name: string;
  role: VisioRole;
  local: boolean;
  speaking: boolean;
  /** Camera, or the screen when shared. */
  video?: MediaStreamTrack;
  screen: boolean;
  /** Their microphone, for the transcription. */
  audio?: MediaStreamTrack;
  micOn: boolean;
  camOn: boolean;
}

/** « fermee »: the candidate arrived before the recruiter opened the room (the page waits and retries). */
export type SalleError = "indisponible" | "fermee" | "jeton" | "connexion" | "micro";

let available: Promise<boolean> | undefined;

/** The server has LiveKit keys (cached for the session). */
export function visioAvailable(): Promise<boolean> {
  if (!available) {
    available = fetch("/api/processing/visio/etat", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ visio?: boolean }>) : { visio: false }))
      .then((d) => !!d.visio)
      .catch(() => false);
  }
  return available;
}

function roleOf(p: Participant): VisioRole {
  try {
    return (JSON.parse(p.metadata || "{}") as { role?: string }).role === "recruteur" ? "recruteur" : "candidat";
  } catch {
    return "candidat";
  }
}

export interface Salle {
  state: SalleState;
  error?: SalleError;
  participants: SalleParticipant[];
  join(): Promise<void>;
  leave(): void;
  setMic(on: boolean): Promise<void>;
  setCam(on: boolean): Promise<void>;
  setShare(on: boolean): Promise<void>;
  send(message: VisioMessage): void;
}

export function useSalle(o: { room?: string; name: string; role: VisioRole; onMessage?: (m: VisioMessage, from: string) => void }): Salle {
  const [state, setState] = useState<SalleState>("idle");
  const [error, setError] = useState<SalleError>();
  const [participants, setParticipants] = useState<SalleParticipant[]>([]);
  const roomRef = useRef<Room | null>(null);
  const audioBox = useRef<HTMLDivElement | null>(null);
  const onMessage = useRef(o.onMessage);
  onMessage.current = o.onMessage;
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const { Track } = await import("livekit-client");
    const all: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
    setParticipants(
      all.map((p) => {
        const cam = p.getTrackPublication(Track.Source.Camera);
        const mic = p.getTrackPublication(Track.Source.Microphone);
        const screen = p.getTrackPublication(Track.Source.ScreenShare);
        const shown = screen?.track && !screen.isMuted ? screen : cam?.track && !cam.isMuted ? cam : undefined;
        return {
          id: p.identity,
          name: p.name || p.identity,
          role: roleOf(p),
          local: p === room.localParticipant,
          speaking: p.isSpeaking,
          video: shown?.track?.mediaStreamTrack,
          screen: shown === screen && !!screen,
          audio: mic?.track && !mic.isMuted ? mic.track.mediaStreamTrack : undefined,
          micOn: !!mic?.track && !mic.isMuted,
          camOn: !!cam?.track && !cam.isMuted,
        };
      }),
    );
  }, []);

  const join = useCallback(async () => {
    if (!o.room || roomRef.current) return;
    setState("connecting");
    setError(undefined);
    let url: string, jeton: string;
    try {
      const res = await fetch("/api/processing/visio/jeton", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salle: o.room, nom: o.name, role: o.role }),
      });
      if (res.status === 503) throw new Error("indisponible");
      if (res.status === 409) throw new Error("fermee");
      if (!res.ok) throw new Error("jeton");
      ({ url, jeton } = (await res.json()) as { url: string; jeton: string });
    } catch (e) {
      const m = (e as Error).message;
      setError(m === "indisponible" || m === "fermee" ? m : "jeton");
      setState("error");
      return;
    }
    const lk = await import("livekit-client");
    const { Room, RoomEvent, ConnectionState, Track } = lk;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    const box = document.createElement("div");
    box.hidden = true;
    document.body.appendChild(box);
    audioBox.current = box;
    const update = () => void refresh();
    room
      .on(RoomEvent.ConnectionStateChanged, (s) => {
        if (!alive.current) return;
        if (s === ConnectionState.Connected) setState("connected");
        else if (s === ConnectionState.Reconnecting || s === ConnectionState.SignalReconnecting) setState("reconnecting");
        else if (s === ConnectionState.Disconnected) setState("disconnected");
        update();
      })
      .on(RoomEvent.TrackSubscribed, (track) => {
        // Remote audio is played by a hidden element (the transcription also needs it playing).
        if (track.kind === Track.Kind.Audio) box.appendChild(track.attach());
        update();
      })
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
        update();
      })
      .on(RoomEvent.ParticipantConnected, update)
      .on(RoomEvent.ParticipantDisconnected, update)
      .on(RoomEvent.ParticipantMetadataChanged, update)
      .on(RoomEvent.TrackMuted, update)
      .on(RoomEvent.TrackUnmuted, update)
      .on(RoomEvent.LocalTrackPublished, update)
      .on(RoomEvent.LocalTrackUnpublished, update)
      .on(RoomEvent.ActiveSpeakersChanged, update)
      .on(RoomEvent.DataReceived, (payload, participant) => {
        const m = parseMessage(new TextDecoder().decode(payload));
        if (m) onMessage.current?.(m, participant?.identity ?? "");
      });
    try {
      await room.connect(url, jeton);
    } catch {
      roomRef.current = null;
      box.remove();
      if (alive.current) {
        setError("connexion");
        setState("error");
      }
      return;
    }
    try {
      await room.localParticipant.setMicrophoneEnabled(true);
    } catch {
      if (alive.current) setError("micro");
    }
    // Without a camera (refused, missing) the interview goes on with the microphone only.
    await room.localParticipant.setCameraEnabled(true).catch(() => undefined);
    await room.startAudio().catch(() => undefined);
    update();
  }, [o.room, o.name, o.role, refresh]);

  const leave = useCallback(() => {
    const room = roomRef.current;
    roomRef.current = null;
    void room?.disconnect();
    audioBox.current?.remove();
    audioBox.current = null;
    if (alive.current) {
      setParticipants([]);
      setState("disconnected");
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      leave();
    };
  }, [leave]);

  const setMic = useCallback(async (on: boolean) => {
    await roomRef.current?.localParticipant.setMicrophoneEnabled(on).catch(() => undefined);
    void refresh();
  }, [refresh]);
  const setCam = useCallback(async (on: boolean) => {
    await roomRef.current?.localParticipant.setCameraEnabled(on).catch(() => undefined);
    void refresh();
  }, [refresh]);
  const setShare = useCallback(async (on: boolean) => {
    await roomRef.current?.localParticipant.setScreenShareEnabled(on).catch(() => undefined);
    void refresh();
  }, [refresh]);
  const send = useCallback((message: VisioMessage) => {
    void roomRef.current?.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(message)), { reliable: true });
  }, []);

  return { state, error, participants, join, leave, setMic, setCam, setShare, send };
}
