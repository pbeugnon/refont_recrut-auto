import { useEffect, useRef, type ReactNode } from "react";
import type { Apercu } from "../../lib/visio/appareils";

// Pieces shared by the two sas of the video room (08b): the recruiter's (maquette 47) and the
// candidate's waiting room (maquette 48). Nothing leaves the browser.

/** The micro's level as ten bars, with what it means in words. */
export function LevelMeter({ a, micOn, compact }: { a: Apercu; micOn: boolean; compact?: boolean }) {
  const lit = Math.round(a.level * 10);
  const text = !micOn ? "Micro coupé" : !a.micro ? "Micro inaccessible" : a.heard ? (compact ? "On vous entend" : "On vous entend bien") : "Parlez pour tester le micro";
  return (
    <span className="sas-level">
      <span className="sas-level__bars" aria-hidden="true">
        {Array.from({ length: 10 }, (_, k) => (
          <span key={k} className={k < lit && micOn ? "is-on" : undefined} />
        ))}
      </span>
      <span role="status">{text}</span>
    </span>
  );
}

/** The person's own image (mirrored), or their initials when the camera is off. */
export function Preview({ a, camOn, initials, badge, children, tone = "me" }: { a: Apercu; camOn: boolean; initials: string; badge?: string; children?: ReactNode; tone?: "me" | "candidate" }) {
  const video = useRef<HTMLVideoElement>(null);
  const tracks = a.stream?.getVideoTracks() ?? [];
  const showVideo = camOn && tracks.length > 0;
  useEffect(() => {
    const el = video.current;
    if (el) el.srcObject = showVideo && a.stream ? new MediaStream(a.stream.getVideoTracks()) : null;
  }, [a.stream, showVideo]);
  return (
    <div className="sas-preview">
      {showVideo ? (
        <video ref={video} className="sas-preview__video" autoPlay playsInline muted />
      ) : (
        <span aria-hidden="true" className={`sas-preview__av sas-preview__av--${tone}`}>
          {initials}
        </span>
      )}
      {badge && <span className="sas-preview__badge">{badge}</span>}
      {children && <span className="sas-preview__foot">{children}</span>}
    </div>
  );
}

export function MicButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button className="bt-round" aria-pressed={!on} aria-label={on ? "Couper le micro" : "Rétablir le micro"} onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        {!on && <path d="m2 2 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
      </svg>
    </button>
  );
}

export function CamButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button className="bt-round" aria-pressed={!on} aria-label={on ? "Couper la caméra" : "Rétablir la caméra"} onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="1.5" y="4" width="9" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="m10.5 7 4-2.2v6.4l-4-2.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        {!on && <path d="m2 2 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
      </svg>
    </button>
  );
}

/** « Début 14 h 00 · dans 3 min », « Début 14 h 00 · il y a 2 min ». */
export function startLabel(start: number, now: number, time: (ts: number) => string): string {
  const min = Math.round((start - now) / 60_000);
  if (min > 90) return `Début ${time(start)}`;
  if (min >= 1) return `Début ${time(start)} · dans ${min} min`;
  if (min > -1) return `Début ${time(start)} · maintenant`;
  return `Début ${time(start)} · il y a ${-min} min`;
}
