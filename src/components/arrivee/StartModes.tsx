import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconDescribe, IconJobPosting, IconMeeting, IconReuse } from "./icons";

// Speedway 01 · 0 « Comment voulez-vous commencer ? »: three ways to start on this screen (toggle
// buttons), and the scoping meeting, which has its own screen (01c).

export type StartMode = "describe" | "jobPosting" | "reuse";

const MODES: { mode: StartMode; title: string; text: string; icon: ReactNode }[] = [
  { mode: "describe", title: "Décrire la mission", text: "Avec vos mots, à l’écrit ou à l’oral.", icon: <IconDescribe /> },
  { mode: "jobPosting", title: "Partir d’une fiche de poste", text: "Collez le texte ou déposez un PDF, un Word.", icon: <IconJobPosting /> },
  { mode: "reuse", title: "Reprendre une campagne", text: "Un besoin proche d’une campagne passée.", icon: <IconReuse /> },
];

interface Props {
  mode: StartMode;
  onChange: (mode: StartMode) => void;
}

export function StartModes({ mode, onChange }: Props) {
  return (
    <div role="group" aria-label="Comment voulez-vous commencer ?" className="ar-ways">
      {MODES.map((m) => (
        <button key={m.mode} type="button" className="ar-way" aria-pressed={mode === m.mode} onClick={() => onChange(m.mode)}>
          <span className="ar-way__title">
            {m.icon}
            {m.title}
          </span>
          <span className="ar-way__text">{m.text}</span>
        </button>
      ))}
      <Link to="/campagnes/nouvelle/reunion" className="ar-way ar-way--meeting">
        <span className="ar-way__title">
          <IconMeeting />
          Partir d’une réunion de cadrage <span className="ar-badge">Nouveau</span>
        </span>
        <span className="ar-way__text">Speedway écoute la réunion avec votre client et remplit la fiche pour vous.</span>
      </Link>
    </div>
  );
}
