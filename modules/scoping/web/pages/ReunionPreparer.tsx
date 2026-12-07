import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ClientCard } from "../composants/reunion/ClientCard";
import { LiveForm, type LiveFormValue } from "../composants/reunion/LiveForm";
import { GuideList } from "../composants/reunion/parts";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { agenda, DEMO_MEETING_ID, type AgendaMeeting } from "../../domaine/data/meeting";
import { useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/domaine/data/user";
import { dayDiff } from "../../../../packages/socle/domaine/dates";
import { useMeetingActions } from "../lib/reunion/actions";
import { plainTopics } from "../../domaine/reunion/live";
import { scriptFor } from "../../domaine/reunion/script";
import { meetingWhen, noteTakerSentence, runSentence, withLine } from "../../domaine/reunion/text";

// Speedway 01c · Réunion de cadrage, préparer.
// Reference: .reference/speedway/dc/11-01c-Reunion-de-cadrage-preparer.dc.html
// Pick the meeting Speedway records (found in the Outlook agenda, simulated in data/meeting.ts),
// read what the participants are told, the guide of the 8 topics and what the agency already knows
// about the client; then schedule the recording or start it now. The campaign is created by these
// buttons (it then appears in « Brouillons » and in « Récentes »), not by opening the page.
// One agenda meeting gives one campaign: reopened, the page shows where its recording stands and
// opens it. « Réunion en présentiel » and « Réunion déjà passée » replay the demo meeting, each
// time in a new campaign.

type Choice = string;
const IN_PERSON: Choice = "inPerson";
const IMPORT: Choice = "import";
/** A real meeting, recorded live by this computer (test). */
const LIVE: Choice = "live";

interface Option {
  id: Choice;
  title: string;
  lines: string[];
  /** The recording of this agenda meeting already started from 01c (« Enregistrement déjà programmé à 15 h 45 »). */
  status?: string;
}

export function ReunionPreparer() {
  // Times of the agenda are read once: « la prochaine réunion » does not move while reading.
  const [now] = useState(() => Date.now());
  const meetings = useMemo(() => agenda(now), [now]);
  const demo = meetings.find((m) => m.id === DEMO_MEETING_ID) ?? meetings[0];
  const [choice, setChoice] = useState<Choice>(demo.id);
  const navigate = useNavigate();
  const toast = useToast();
  const actions = useMeetingActions();
  const { campaigns } = useStore();
  const done = useRef(false);
  const org = CURRENT_USER.organization;

  /** The campaign already started from an agenda meeting recorded in Teams (the newest first). */
  const startedFrom = (meetingId: string): Campaign | undefined =>
    campaigns.find((c) => c.status === "scoping" && c.meeting?.meetingId === meetingId && (c.meeting.mode ?? "teams") === "teams");

  const selected: AgendaMeeting | undefined = meetings.find((m) => m.id === choice);
  const existing = selected ? startedFrom(selected.id) : undefined;
  // « Réunion en présentiel » and « Réunion déjà passée » replay the meeting of the demo.
  const subject = selected ?? demo;
  const options: Option[] = [
    ...meetings.map((m) => {
      const run = startedFrom(m.id)?.meeting;
      return {
        id: m.id,
        title: m.title, // Once a recording is planned, the card names the time it was planned at, like its status.
        lines: [meetingWhen(run?.scheduledAt ? { ...m, start: run.scheduledAt } : m), withLine(m, org)].filter((x): x is string => !!x),
        status: run && runSentence(run),
      };
    }),
    {
      id: IN_PERSON,
      title: "Réunion en présentiel",
      lines: ["Enregistrer avec l’app Speedway sur votre téléphone, posé sur la table"],
    },
    {
      id: IMPORT,
      title: "Réunion déjà passée",
      lines: ["Importer un enregistrement (audio, vidéo) ou une transcription Teams"],
    },
    {
      id: LIVE,
      title: "Réunion en direct (test)",
      lines: ["Enregistrée par le micro de cet ordinateur et transcrite au fil de l’eau, avec les noms des personnes présentes"],
    },
  ];

  /** One campaign per click, however fast the clicks. */
  const once = (fn: () => void) => () => {
    if (done.current) return;
    done.current = true;
    fn();
  };

  /** The recording (or the fiche) of the campaign already started from the selected meeting. */
  const pathOf = (c: Campaign) => (c.meeting?.status === "done" ? `/campagnes/${c.id}/reunion/fiche` : `/campagnes/${c.id}/reunion`);
  const openExisting = once(() => {
    if (existing) navigate(pathOf(existing));
  });
  const schedule = once(() => {
    if (!selected) return;
    if (existing) {
      navigate(pathOf(existing));
      return;
    }
    const id = actions.schedule(selected);
    toast({ text: noteTakerSentence(selected.start) });
    navigate(`/campagnes/${id}/reunion`);
  });
  const startNow = once(() => {
    if (existing) {
      // The programmed recording starts now; one already under way is only reopened.
      if (existing.meeting?.status === "planned") actions.begin(existing);
      navigate(pathOf(existing));
      return;
    }
    const id = actions.startNow(subject, choice === IN_PERSON ? "inPerson" : "teams");
    navigate(`/campagnes/${id}/reunion`);
  });
  const startLive = (value: LiveFormValue) => {
    if (done.current) return;
    done.current = true;
    const id = actions.startLive(value);
    navigate(`/campagnes/${id}/reunion`);
  };
  const importPast = once(() => {
    const id = actions.importPast(subject);
    navigate(`/campagnes/${id}/reunion/fiche`);
  });

  // A meeting of another day can only be scheduled; the demo records the scripted meeting only.
  const canStart = !!scriptFor(subject.id) && (!selected || dayDiff(selected.start, now) === 0);
  const replayNote = `Démo : la réunion « ${demo.title} » est rejouée.`;

  let actionsRow;
  if (choice === LIVE) {
    actionsRow = null;
  } else if (choice === IMPORT) {
    actionsRow = (
      <>
        <button type="button" className="btn btn--primary" onClick={importPast}>
          Importer l’enregistrement
        </button>
        <span className="rc-note">{`Démo : l’import reprend l’enregistrement de la réunion « ${demo.title} ».`}</span>
      </>
    );
  } else if (choice === IN_PERSON) {
    actionsRow = (
      <>
        <button type="button" className="btn btn--primary" onClick={startNow}>
          Démarrer maintenant
        </button>
        <span className="rc-note">{replayNote}</span>
      </>
    );
  } else if (selected && existing?.meeting && existing.meeting.status !== "planned") {
    // Recorded, or being recorded: nothing to programme any more, the page opens it.
    actionsRow = (
      <button type="button" className="btn btn--primary" onClick={openExisting}>
        {existing.meeting.status === "done" ? "Voir la fiche" : "Revenir à l’enregistrement"}
      </button>
    );
  } else if (selected && existing?.meeting) {
    // Already programmed: the same recording is opened, or started now.
    actionsRow = (
      <>
        <button type="button" className="btn btn--primary" onClick={openExisting}>
          Voir l’enregistrement programmé
        </button>
        {canStart && (
          <button type="button" className="btn btn--secondary" onClick={startNow}>
            Démarrer maintenant
          </button>
        )}
        <span className="rc-note">{noteTakerSentence(existing.meeting.scheduledAt ?? selected.start)}</span>
      </>
    );
  } else if (selected) {
    actionsRow = (
      <>
        <button type="button" className="btn btn--primary" onClick={schedule}>
          Programmer l’enregistrement
        </button>
        {canStart && (
          <button type="button" className="btn btn--secondary" onClick={startNow}>
            Démarrer maintenant
          </button>
        )}
        <span className="rc-note">{noteTakerSentence(selected.start)}</span>
      </>
    );
  }

  return (
    <AppShell
      mobileTitle="Réunion de cadrage"
      header={
        <nav aria-label="Fil d’Ariane" className="breadcrumb">
          <Link to="/campagnes">Projets</Link>
          <span aria-hidden="true" className="rc-crumb-sep">
            ›
          </span>
          <span aria-current="page">Nouveau projet · Réunion de cadrage</span>
        </nav>
      }
    >
      <main className="rc-page">
        <div className="rc-prep">
          <section className="rc-prep__main" aria-labelledby="rc-prep-title">
            <div className="rc-prep__head">
              <span className="rc-kicker">Partir d’une réunion de cadrage</span>
              <h1 id="rc-prep-title" className="rc-title">
                Concentrez-vous sur le client. Speedway écoute et prend les notes.
              </h1>
              <p className="rc-lead">
                La réunion est enregistrée et transcrite. Pendant l’échange, la fiche du besoin se remplit et je vous signale ce qui n’a pas encore été abordé.
                À la fin, vous repartez avec une fiche prête à valider.
              </p>
            </div>

            <fieldset className="rc-options">
              <legend className="rc-h2 rc-options__legend">Quelle réunion ?</legend>
              {options.map((o) => {
                const checked = o.id === choice;
                const titleId = `rc-opt-${o.id}`;
                const describedBy = [...o.lines.map((_, i) => `${titleId}-${i}`), ...(o.status ? [`${titleId}-status`] : [])].join(" ");
                return (
                  <label key={o.id} className={checked ? "rc-opt is-selected" : "rc-opt"}>
                    <input
                      type="radio"
                      name="rc-meeting"
                      value={o.id}
                      checked={checked}
                      onChange={() => setChoice(o.id)}
                      aria-labelledby={titleId}
                      aria-describedby={describedBy}
                    />
                    <span className="rc-opt__text">
                      <b id={titleId}>{o.title}</b>
                      {o.lines.map((line, i) => (
                        <span key={line} id={`${titleId}-${i}`} className="rc-note">
                          {line}
                        </span>
                      ))}
                      {o.status && (
                        <span id={`${titleId}-status`} className="rc-opt__status">
                          {o.status}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>

            {choice === LIVE && <LiveForm org={org} onStart={startLive} />}

            {choice !== LIVE && (
              <section className="rc-card rc-consent" aria-labelledby="rc-consent-t">
                <h2 id="rc-consent-t" className="rc-h2">
                  Consentement des participants
                </h2>
                <span className="rc-read">Les participants externes reçoivent ce message la veille, et Speedway l’annonce en début de réunion :</span>
                <blockquote className="rc-consent__quote">
                  « Pour préparer au mieux votre recrutement, {org} enregistre et transcrit cette réunion avec Speedway. L’enregistrement sert uniquement à
                  rédiger la fiche de besoin et n’est jamais partagé hors de {org}. Vous pouvez refuser à tout moment. »
                </blockquote>
                <span className="rc-note">Si un participant refuse, rien n’est enregistré : la fiche se remplit alors à partir de vos notes.</span>
              </section>
            )}

            {actionsRow && <div className="rc-prep__actions">{actionsRow}</div>}
          </section>

          <aside className="rc-prep__aside">
            <section className="rc-card rc-card--linen" aria-labelledby="rc-guide-t">
              <h2 id="rc-guide-t" className="rc-h2">
                Votre guide de cadrage
              </h2>
              <span className="rc-note">Les 8 sujets qui font un bon cadrage. Pendant la réunion, je vous signale ceux qui manquent.</span>
              <GuideList topics={plainTopics()} />
            </section>
            {choice !== LIVE && <ClientCard key={subject.client} client={subject.client} known={subject.known} />}
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
