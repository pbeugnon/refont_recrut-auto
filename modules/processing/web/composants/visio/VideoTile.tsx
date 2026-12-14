import { useEffect, useRef } from "react";
import type { SalleParticipant } from "../../lib/visio/useSalle";

// One participant of the Speedway video room: their video, or their initials when the camera is off.
// The sound is played elsewhere (useSalle); the local video is mirrored and always muted.

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function VideoTile({ p, label, big, tone }: { p: SalleParticipant; label: string; big?: boolean; tone: "candidate" | "other" | "me" }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = p.video ? new MediaStream([p.video]) : null;
  }, [p.video]);
  const note = [!p.micOn && "micro coupé", !p.camOn && !p.screen && "caméra coupée", p.screen && "partage d’écran"].filter(Boolean).join(" · ");
  return (
    <div className={`bt-tile${big ? " bt-tile--big" : ""}${p.speaking ? " is-speaking" : ""}${p.video ? " bt-tile--video" : ""}`}>
      {p.video ? (
        <video ref={video} className={`bt-tile__video${p.local && !p.screen ? " is-mirror" : ""}`} autoPlay playsInline muted />
      ) : (
        <span aria-hidden="true" className={`bt-tile__av bt-tile__av--${tone}`}>
          {initialsOf(p.name)}
        </span>
      )}
      <span className="bt-tile__label">
        {label}
        {p.speaking ? " · parle" : ""}
        {note ? ` · ${note}` : ""}
      </span>
    </div>
  );
}
