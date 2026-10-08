import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { Composer, MessageList, type ComposerHandle } from "../components/chat/Chat";
import { PortraitAnnouncer, PortraitBody, displayTitle, portraitProgress } from "../components/portrait/Portrait";
import { FIELD_BY_KEY, FIELDS, type FieldDef, type FieldKey } from "../data/fields";
import { useCampaign } from "../data/store";
import { useScopingChat } from "../lib/scoping/useScopingChat";

export function Cadrage() {
  const { id } = useParams();
  const campaign = useCampaign(id);
  const { send, retry, askFields, busy } = useScopingChat(campaign);
  const composer = useRef<ComposerHandle>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);

  // Coming back from the launch screen (02) with fields to complete: the assistant asks them.
  const ask = (location.state as { ask?: FieldKey[] } | null)?.ask;
  const asked = useRef(false);
  useEffect(() => {
    if (ask?.length && !asked.current) {
      asked.current = true;
      askFields(ask);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [ask, askFields, navigate, location.pathname]);

  useEffect(() => {
    const d = sheet.current;
    if (!d) return;
    if (sheetOpen && !d.open) d.showModal();
    if (!sheetOpen && d.open) d.close();
  }, [sheetOpen]);

  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status !== "scoping") return <Navigate to={`/campagnes/${campaign.id}/candidats`} replace />;

  // TODO(Q2): clicking an element quotes it in the composer; the portrait stays read-only (REC-215).
  const cite = (def: FieldDef, value?: string) => {
    setSheetOpen(false);
    composer.current?.cite(value ? `« ${def.label} : ${value} » → ` : `${def.label} : `);
  };

  const progress = portraitProgress(campaign);
  const title = displayTitle(campaign.title);
  const lastFresh = campaign.freshKeys[campaign.freshKeys.length - 1];
  const launch = () => navigate(`/campagnes/${campaign.id}/lancement`);

  return (
    <AppShell
      mobileTitle="Nouvelle campagne"
      header={
        <nav aria-label="Fil d’Ariane" className="breadcrumb">
          <Link to="/campagnes">Campagnes</Link>
          <span aria-hidden="true" style={{ color: "var(--color-ink-3)" }}>
            ›
          </span>
          <span aria-current="page">{title ?? "Nouvelle campagne"}</span>
        </nav>
      }
    >
      <main className="scoping">
        <section aria-label="Conversation" className="scoping__chat">
          {/* Small screens: a compact portrait above the chat, never covering it (REC-215). */}
          <section aria-label="Portrait" className="portrait-bar">
            <div className="portrait-bar__row">
              <span className="portrait-bar__title">{title ? `Un·e ${title}` : "Poste à préciser"}</span>
              <button className="btn btn--quiet btn--small" style={{ height: 44, padding: "0 4px" }} aria-expanded={sheetOpen} onClick={() => setSheetOpen(true)}>
                Tout voir
              </button>
            </div>
            <div className="progress">
              <span style={{ width: `${progress.ratio * 100}%` }} />
            </div>
            <div className="portrait-bar__row t-note">
              <span className="portrait-bar__fresh">
                {lastFresh ? (
                  <>
                    <b>À l’instant :</b> {FIELD_BY_KEY[lastFresh].label} · {campaign.fields[lastFresh]}
                  </>
                ) : (
                  <span className="muted">{progress.missing ? `Encore ${progress.missing} essentiel${progress.missing > 1 ? "s" : ""}` : "L’essentiel est là"}</span>
                )}
              </span>
              <span className="muted">
                {progress.filled}/{FIELDS.length}
              </span>
            </div>
          </section>

          <MessageList messages={campaign.messages} onRetry={retry} />
          <Composer ref={composer} busy={busy} onSend={send} />
          <button className="btn btn--secondary mobile-launch" onClick={launch}>
            Lancer la recherche
          </button>
        </section>

        <aside aria-label="Portrait du candidat recherché" className="scoping__portrait">
          <PortraitBody campaign={campaign} onCite={cite} />
          <div className="portrait__footer">
            <button className="btn btn--primary" onClick={launch}>
              Lancer la recherche
            </button>
            <span className="t-note muted">Vous pouvez lancer à tout moment. Cliquez sur un élément pour le corriger dans la conversation.</span>
          </div>
        </aside>
        <PortraitAnnouncer campaign={campaign} />
      </main>

      <dialog ref={sheet} className="portrait-sheet" aria-label="Portrait du candidat recherché" onClose={() => setSheetOpen(false)}>
        <div className="portrait-sheet__close">
          <button className="btn btn--quiet btn--small" onClick={() => setSheetOpen(false)}>
            Fermer
          </button>
        </div>
        <PortraitBody campaign={campaign} onCite={cite} />
      </dialog>
    </AppShell>
  );
}
