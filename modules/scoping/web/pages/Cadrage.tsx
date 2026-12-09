import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { Composer } from "../composants/chat/Chat";
import { NeedThread, ReplyAnnouncer } from "../composants/chat/NeedThread";
import { NeedBar } from "../composants/need/NeedBar";
import { NeedSheet } from "../composants/need/NeedSheet";
import { useSavedLabel } from "../composants/need/savedLabel";
import { needValidation } from "../composants/need/validation";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { campaignPath } from "../../../../packages/socle/web/composants/Sidebar";
import type { FieldKey } from "../../../../packages/socle/domaine/data/fields";
import { emptyNeed } from "../../domaine/data/need";
import { useCampaign, useStore } from "../../../../packages/socle/web/data/store";
import { useScopingChat } from "../lib/scoping/useScopingChat";

// Speedway 01 · « Le besoin challengé (même fiche, saisie écrite) ».
// Reference: .reference/speedway/dc/02-01-Le-besoin-challenge-meme-fiche-saisie-ecrite.dc.html
// Left: the conversation with the assistant, which challenges the need. Right: the sheet « Le
// besoin, tel que je le comprends » (NeedSheet, shared with the voice version). Small screens: a
// compact bar above the conversation, « Tout voir » opens the sheet in a dialog.

const IconMic = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" />
    <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" />
  </svg>
);

const WIDE = "(min-width: 901px)";

/**
 * One page per campaign: going from one draft to another (« Récentes ») starts afresh, so the text
 * being typed and the open sheet never follow to another campaign. A reply still running is cut
 * off, as when leaving for any other page, and offers « Réessayer » on return.
 */
export function Cadrage() {
  const { id } = useParams();
  return <CadragePage key={id} id={id} />;
}

function CadragePage({ id }: { id: string | undefined }) {
  const campaign = useCampaign(id);
  const { dispatch } = useStore();
  const { send, retry, askFields, busy } = useScopingChat(campaign);
  const navigate = useNavigate();
  const location = useLocation();
  const saved = useSavedLabel(campaign);
  const [sheetOpen, setSheetOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  // A campaign started before Speedway gets an empty need; its thread stays as it was.
  const legacy = !!campaign && campaign.status === "scoping" && !campaign.need;
  useEffect(() => {
    if (campaign && legacy) dispatch({ type: "needPatch", campaignId: campaign.id, patch: emptyNeed("written") });
  }, [campaign, legacy, dispatch]);

  // A reply still being written when the page opens was cut off when its screen was left (the voice
  // version, another page): it can no longer finish. It becomes an error with « Réessayer » rather
  // than dots that never end and a composer that stays disabled. Runs before the handover below.
  const recovered = useRef(false);
  useEffect(() => {
    if (recovered.current || !campaign) return;
    recovered.current = true;
    for (const m of campaign.messages) {
      if (m.role === "assistant" && m.kind === "reply" && (m.status === "reading" || m.status === "streaming"))
        dispatch({ type: "scopingEvent", campaignId: campaign.id, replyId: m.id, event: { type: "error", message: "Échange interrompu" } });
    }
  }, [campaign, dispatch]);

  // 01·0 hands over the recruiter's first message (sent once, only on an empty thread);
  // the launch screen may send back fields for the assistant to ask about.
  const handed = useRef(false);
  const state = location.state as { first?: unknown; ask?: unknown } | null;
  useEffect(() => {
    if (handed.current || !campaign || campaign.status !== "scoping") return;
    const first = typeof state?.first === "string" && state.first.trim() ? state.first : undefined;
    const ask = Array.isArray(state?.ask) && state.ask.length > 0 ? (state.ask as FieldKey[]) : undefined;
    if (!first && !ask) return;
    handed.current = true;
    if (first) {
      if (!campaign.messages.some((m) => m.role === "user")) send(first);
    } else if (ask) {
      askFields(ask);
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [campaign, state, send, askFields, navigate, location.pathname]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (sheetOpen && !d.open) d.showModal();
    if (!sheetOpen && d.open) d.close();
  }, [sheetOpen]);

  // Back on a wide screen, the sheet is in its column again.
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const onChange = () => {
      if (mq.matches) setSheetOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (campaign.status !== "scoping") return <Navigate to={campaignPath(campaign)} replace />;

  const name = campaign.need?.name ?? displayTitle(campaign.title);
  // A need taken from a past campaign (01·0 « Reprendre une campagne ») or written from a scoping
  // meeting (01e « Affiner les profils avec l’assistant ») is already in the sheet.
  const origin = campaign.need?.origin;
  const from = origin === "reuse" ? "du besoin d’un projet passé" : origin === "meeting" ? "de la fiche de la réunion de cadrage" : undefined;
  const intro = from ? (
    <>
      Je repars {from}, <span className="only-wide">à droite</span>
      <span className="only-narrow">au-dessus</span>. Dites-moi ce qui change pour cette mission.
    </>
  ) : undefined;

  // Small screens: the sheet is in a dialog, so « Valider les N profils cibles » also stays under the
  // composer (15 « Lancer la recherche »), with the same wording and rule as the sheet's footer.
  const validation = campaign.need && campaign.need.targets.length > 0 ? needValidation(campaign.need) : undefined;
  const validate = () => {
    if (validation && !validation.blocked) navigate(`/campagnes/${campaign.id}/lancement`);
  };

  return (
    <AppShell
      mobileTitle="Nouveau projet"
      header={
        <>
          <nav aria-label="Fil d’Ariane" className="breadcrumb">
            <Link to="/campagnes">Projets</Link>
            <span aria-hidden="true" className="nd-crumb-sep">
              ›
            </span>
            <span aria-current="page">{name ? `Nouveau projet · ${name}` : "Nouveau projet"}</span>
          </nav>
          <span className="nd-saved">{saved}</span>
        </>
      }
    >
      <main className="nd-page">
        <section aria-label="Conversation avec l’assistant" className="nd-chat">
          <NeedBar campaign={campaign} expanded={sheetOpen} onOpen={() => setSheetOpen(true)} />
          <NeedThread messages={campaign.messages} busy={busy} onChoice={send} onRetry={retry} intro={intro} />
          <div className="nd-composer">
            <Composer busy={busy} onSend={send} placeholder="Répondez avec vos mots…" />
            <div className="nd-composer__alt">
              <Link to={`/campagnes/${campaign.id}/cadrage/vocal`} className="nd-voice-link">
                <IconMic />
                Passer à l’oral
              </Link>
            </div>
            {validation && (
              <div className="nd-launch">
                <button
                  type="button"
                  className="btn btn--secondary nd-launch__btn"
                  aria-disabled={validation.blocked ? true : undefined}
                  aria-describedby={validation.blocked ? "nd-launch-why" : undefined}
                  onClick={validate}
                >
                  {validation.label}
                </button>
                {validation.blocked && (
                  <p id="nd-launch-why" className="nd-note nd-launch__why">
                    {validation.blocked}
                  </p>
                )}
              </div>
            )}
          </div>
          <ReplyAnnouncer messages={campaign.messages} />
        </section>

        <div className="nd-side">
          <NeedSheet campaign={campaign} />
        </div>
      </main>

      <dialog
        ref={dialog}
        className="nd-dialog"
        aria-label="Le besoin, tel que je le comprends"
        onClose={() => setSheetOpen(false)}
        onClick={(e) => e.target === dialog.current && setSheetOpen(false)}
      >
        {sheetOpen && (
          <>
            <div className="nd-dialog__bar">
              <button type="button" className="btn btn--quiet btn--small nd-dialog__close" onClick={() => setSheetOpen(false)}>
                Fermer
              </button>
            </div>
            <NeedSheet campaign={campaign} />
          </>
        )}
      </dialog>
    </AppShell>
  );
}
