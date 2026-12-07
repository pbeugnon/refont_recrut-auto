import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { DraftEditor, DraftView } from "../../../../packages/socle/web/composants/campaign/DraftEditor";
import { IconBack, IconError, IconNext } from "../../../../packages/socle/web/composants/Icons";
import { JourneyPane } from "../../../../packages/socle/web/composants/pipeline/JourneyPane";
import { ProfilePane } from "../../../../packages/socle/web/composants/profile/ProfilePane";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { firstName, toApproach } from "../../../../packages/socle/domaine/data/campaign";
import { useCampaign, useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign, Candidate, Segment } from "../../../../packages/socle/domaine/data/types";
import { useCandidateActions } from "../lib/actions";
import { draftLength, draftText, newDraft, revealDraft } from "../../domaine/drafts";
import { profileOf } from "../../../../packages/socle/domaine/profiles";

// ---------- Message (right) ----------
const WRITE_STEP_MS = 30;
const WRITE_CHARS = 7;

function MessagePane({ c, x }: { c: Campaign; x: Candidate }) {
  const { dispatch } = useStore();
  const { send } = useCandidateActions(c);
  const first = firstName(x.name);
  const [paragraphs, setParagraphs] = useState<Segment[][] | undefined>(x.draft?.paragraphs);
  const [revealed, setRevealed] = useState(x.draft?.status === "writing" ? 0 : Infinity);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const writing = x.draft?.status === "writing";

  // No draft yet: the assistant writes it, word by word (État « rédaction en cours »).
  useEffect(() => {
    if (x.draft || x.status === "sent" || x.status === "replied") {
      if (x.draft && !x.draft.reviewed && x.draft.status === "ready") dispatch({ type: "draftReviewed", campaignId: c.id, candidateId: x.id });
      return;
    }
    const draft = newDraft(x, c, "writing");
    dispatch({ type: "draftSet", campaignId: c.id, candidateId: x.id, draft });
    setParagraphs(draft.paragraphs);
    setRevealed(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!writing || !paragraphs) return;
    const total = draftLength(paragraphs);
    if (revealed >= total) {
      dispatch({ type: "draftSet", campaignId: c.id, candidateId: x.id, draft: { paragraphs, status: "ready", reviewed: true, edited: false } });
      return;
    }
    const t = setTimeout(() => setRevealed((r) => r + WRITE_CHARS), WRITE_STEP_MS);
    return () => clearTimeout(t);
  }, [writing, revealed, paragraphs, c.id, x.id, dispatch]);

  // Leaving keeps everything: the whole draft if it was being written, the last edit otherwise.
  const latest = useRef({ writing, paragraphs, saving });
  latest.current = { writing, paragraphs, saving };
  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      const { writing: w, paragraphs: p, saving: s } = latest.current;
      if (!p) return;
      if (w) dispatch({ type: "draftSet", campaignId: c.id, candidateId: x.id, draft: { paragraphs: p, status: "ready", reviewed: true, edited: false } });
      else if (s) dispatch({ type: "draftEdit", campaignId: c.id, candidateId: x.id, paragraphs: p });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const onChange = (p: Segment[][]) => {
    setParagraphs(p);
    setSaving(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      dispatch({ type: "draftEdit", campaignId: c.id, candidateId: x.id, paragraphs: p });
      setSaving(false);
    }, 400);
  };

  const onSend = async () => {
    if (!paragraphs) return;
    clearTimeout(saveTimer.current);
    if (saving) {
      dispatch({ type: "draftEdit", campaignId: c.id, candidateId: x.id, paragraphs });
      setSaving(false);
    }
    await send(x, draftText(paragraphs));
  };

  const shown = paragraphs ? (writing ? revealDraft(paragraphs, revealed) : paragraphs) : [];
  const length = paragraphs ? draftLength(paragraphs) : 0;

  return (
    <section aria-label="Message d’approche" className="ap-message">
      <div className="ap-message__head">
        <h2 className="t-section">Message à {first}</h2>
        <span className="t-note muted">{writing ? `Message à ${first} · rédaction…` : saving ? "LinkedIn · enregistrement…" : "LinkedIn · brouillon enregistré"}</span>
      </div>
      <div className="ap-legend t-note muted">
        <span>
          <span className="ap-legend__swatch hl-ai" aria-hidden="true" />
          Texte de l’assistant, pas encore retouché
        </span>
        <span>
          <span className="ap-legend__swatch ap-legend__swatch--mine" aria-hidden="true" />
          Vos mots
        </span>
      </div>

      {x.sendFailed && (
        <div role="alert" className="ap-error">
          <IconError />
          <span>
            <b>LinkedIn n’a pas accepté l’envoi.</b> Votre message est conservé tel que vous l’avez écrit.
          </span>
        </div>
      )}

      {writing || !paragraphs ? (
        <DraftView paragraphs={shown} caret label={`Message à ${x.name}, en cours de rédaction`} />
      ) : (
        <DraftEditor key={x.id} initial={paragraphs} label={`Message à ${x.name}`} onChange={onChange} />
      )}

      <div className="ap-message__send">
        {/* Sending is always the recruiter's click; retouching is not mandatory (Q4). */}
        <button className="btn btn--primary" disabled={writing || !paragraphs || length === 0} onClick={onSend}>
          {x.sendFailed ? "Réessayer l’envoi" : `Envoyer à ${first} sur LinkedIn`}
        </button>
        <div className="ap-message__foot">
          <span className="t-note muted">Envoyé à {first} uniquement. Suivi dans l’onglet Messages.</span>
          <span className="t-note muted">{length} caractères</span>
        </div>
      </div>
    </section>
  );
}

export function Approche() {
  const { id, candidateId } = useParams();
  const campaign = useCampaign(id);
  const navigate = useNavigate();
  if (!campaign) return <Navigate to="/campagnes" replace />;
  const x = campaign.candidates.find((c) => c.id === candidateId);
  if (!x) return <Navigate to={`/campagnes/${campaign.id}/candidats`} replace />;

  const queue = toApproach(campaign);
  const index = queue.findIndex((c) => c.id === x.id);
  const prev = index > 0 ? queue[index - 1] : undefined;
  const next = index >= 0 ? queue[index + 1] : queue.find((c) => c.id !== x.id);
  const title = displayTitle(campaign.title) ?? "Projet";
  const usesActivity = !!profileOf(x).activity;
  const approached = x.status === "sent" || x.status === "replied";

  return (
    <AppShell mobileTitle={x.name}>
      <header className="ap-bar">
        <Link to={`/campagnes/${campaign.id}/candidats`} className="back-link">
          <IconBack /> {title} · Candidats
        </Link>
        <span style={{ flex: 1 }} />
        <span className="t-note muted">{index >= 0 ? `Profil ${index + 1} sur ${queue.length} à approcher` : "Profil déjà approché"}</span>
        <div className="ap-bar__nav">
          <button className="round-btn" aria-label="Profil précédent" disabled={!prev} onClick={() => prev && navigate(`/campagnes/${campaign.id}/candidats/${prev.id}`)}>
            <IconBack />
          </button>
          <button className="round-btn" aria-label="Profil suivant" disabled={!next} onClick={() => next && navigate(`/campagnes/${campaign.id}/candidats/${next.id}`)}>
            <IconNext />
          </button>
        </div>
      </header>
      <main className="ap" key={x.id}>
        <ProfilePane c={campaign} x={x} usesActivity={usesActivity} />
        {approached ? (
          <JourneyPane
            c={campaign}
            x={x}
            extra={
              x.status === "sent" && next ? (
                <button className="btn btn--primary btn--small" onClick={() => navigate(`/campagnes/${campaign.id}/candidats/${next.id}`)}>
                  Profil suivant : {next.name} <IconNext />
                </button>
              ) : undefined
            }
          />
        ) : (
          <MessagePane c={campaign} x={x} />
        )}
      </main>
    </AppShell>
  );
}
