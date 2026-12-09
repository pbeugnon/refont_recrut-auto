import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSession } from "../data/session";
import { fullName } from "../../domaine/data/team";
import { IconMenu } from "./Icons";
import { Sidebar } from "./Sidebar";
import { SupportPanel } from "./SupportPanel";

interface Props {
  /** Breadcrumb or page header shown in the 56px top bar. Omitted on the home screen. */
  header?: ReactNode;
  /** Title of the compact top bar on small screens. */
  mobileTitle?: string;
  children: ReactNode;
}

export function AppShell({ header, mobileTitle, children }: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { me, isRecruiter, viewAs } = useSession();

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  // Tab title of the mockups: « Speedway · Campagnes ».
  useEffect(() => {
    document.title = mobileTitle ? `Speedway · ${mobileTitle}` : "Speedway";
  }, [mobileTitle]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (drawerOpen && !d.open) d.showModal();
    if (!drawerOpen && d.open) d.close();
  }, [drawerOpen]);

  // ⌘K / Ctrl+K: search a profile from anywhere (15).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && isRecruiter) {
        e.preventDefault();
        navigate("/profils?focus=1");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, isRecruiter]);

  const openHelp = () => {
    setDrawerOpen(false);
    setHelpOpen(true);
  };

  return (
    <div className="shell">
      <div className="shell__sidebar">
        <Sidebar onHelp={openHelp} />
      </div>

      <dialog
        ref={dialogRef}
        className="drawer"
        aria-label="Navigation"
        onClose={() => setDrawerOpen(false)}
        onClick={(e) => e.target === dialogRef.current && setDrawerOpen(false)}
      >
        <Sidebar onNavigate={() => setDrawerOpen(false)} onHelp={openHelp} />
      </dialog>

      <div className="shell__main">
        {!isRecruiter && (
          <div className="view-as" role="status">
            <span>
              Démo : vous voyez Speedway comme {fullName(me)}, {me.title}.
            </span>
            <button
              onClick={() => {
                viewAs("pierre");
                navigate("/accueil");
              }}
            >
              Revenir à ma vue
            </button>
          </div>
        )}
        <header className="topbar topbar--mobile">
          <button className="icon-btn icon-btn--44" aria-label="Ouvrir la navigation" onClick={() => setDrawerOpen(true)}>
            <IconMenu />
          </button>
          <span style={{ fontWeight: 600 }}>{mobileTitle ?? "Speedway"}</span>
        </header>
        {header && <header className="topbar topbar--desktop">{header}</header>}
        {children}
      </div>

      {helpOpen && <SupportPanel onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
