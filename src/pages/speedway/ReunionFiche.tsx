import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { AppShell } from "../../components/AppShell";
import { campaignPath } from "../../components/Sidebar";
import { useToast } from "../../components/Toast";
import { BudgetBar } from "../../components/reunion/BudgetBar";
import { ConsultantDialog, TranscriptDialog } from "../../components/reunion/dialogs";
import { IconPlay, IconWarning } from "../../components/reunion/icons";
import { Facts, ReplayButton, type FactRow } from "../../components/reunion/parts";
import { agendaMeeting, meetingMinutes, type MeetingRun } from "../../data/meeting";
import { FIT_LABEL, type Need, type NeedLine } from "../../data/need";
import { useCampaign } from "../../data/store";
import type { Campaign } from "../../data/types";
import { CURRENT_USER } from "../../data/user";
import { useBaseConsultants, useBaseStatus } from "../../lib/base/client";
import { useNeedCounts } from "../../lib/base/needCounts";
import type { BaseConsultant } from "../../lib/base/types";
import { formatDayLong } from "../../lib/dates";
import { renderMarks } from "../../lib/marks";
import { useMeetingActions } from "../../lib/reunion/actions";
import { SHOWN_CONSULTANTS, closeMatches, consultantsRequest, consultantsSentence, startMonth } from "../../lib/reunion/consultants";
import { DEMO_CONSULTANTS, ficheLines } from "../../lib/reunion/need";
import { scriptFor } from "../../lib/reunion/script";
import { atWhen, firstNameOf, validatorOf } from "../../lib/reunion/text";

// Speedway 01e · Réunion de cadrage, après : la fiche pré-remplie.
// Reference: .reference/speedway/dc/13-01e-Reunion-de-cadrage-apres-fiche-pre-remplie.dc.html
// What Speedway retained from the meeting (campaign.need, written at « Terminer et préparer la
// fiche » or from an imported recording): each line points to the second where it was said. There
// is no audio: « Réécouter » opens the transcript at that passage. The aside counts the target
// profiles in the base, lists the agency's consultants free for the start, and ends on the two
// next steps: send the fiche to the client for validation, or launch the search now.

/** Just after « Terminer », the assistant writes the fiche for a moment. */
const WRITING_MS = 1200;
const NUMBER = new Intl.NumberFormat("fr-FR");

export function ReunionFiche() {
  const { id } = useParams();
  const campaign = useCampaign(id);
  if (!campaign) return <Navigate to="/campagnes" replace />;
  if (!campaign.meeting || campaign.status !== "scoping") return <Navigate to={campaignPath(campaign)} replace />;
  if (campaign.meeting.status !== "done") return <Navigate to={`/campagnes/${campaign.id}/reunion`} replace />;
  return <Fiche key={campaign.id} campaign={campaign} run={campaign.meeting} />;
}

type Dialog = { kind: "transcript"; at?: number } | { kind: "consultant"; consultant: BaseConsultant };

/** « à Lyon » in the rhythm of the mission (« 3 jours par semaine sur site, à Lyon »). */
function cityOf(need: Need): string | undefined {
  const rhythm = need.lines.find((l) => l.key === "rythme")?.value ?? "";
  return /(?:^|\s)à ([A-ZÀ-Ý][\p{L}-]+)/u.exec(rhythm)?.[1];
}

function rowsOf(lines: NeedLine[]): FactRow[] {
  return lines.map((l) => ({ key: l.key, label: l.label, value: l.value, at: l.at }));
}

function Fiche({ campaign, run }: { campaign: Campaign; run: MeetingRun }) {
  const actions = useMeetingActions();
  const toast = useToast();
  const meeting = useMemo(() => agendaMeeting(run.meetingId), [run.meetingId]);
  const script = useMemo(() => scriptFor(run.meetingId) ?? [], [run.meetingId]);
  const need = campaign.need;
  const empty = !need || need.lines.length === 0;
  const [writing, setWriting] = useState(() => run.endedAt !== undefined && Date.now() - run.endedAt < 2500);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);
  const sentBefore = useRef(run.sentForValidationAt);
  const latest = useRef(campaign);
  latest.current = campaign;

  useEffect(() => {
    if (!writing) return;
    const t = window.setTimeout(() => setWriting(false), WRITING_MS);
    return () => window.clearTimeout(t);
  }, [writing]);

  // A meeting ended before its fiche was written (an older state of the demo): write it now.
  useEffect(() => {
    if (empty) actions.fillNeed(latest.current);
  }, [empty, actions]);

  // « Envoyer » gives way to « Envoyée … »: the focus follows.
  useEffect(() => {
    if (run.sentForValidationAt && !sentBefore.current) sentRef.current?.focus();
    sentBefore.current = run.sentForValidationAt;
  }, [run.sentForValidationAt]);

  const name = need?.name ?? campaign.title ?? meeting?.campaignName ?? "Réunion de cadrage";
  const started = run.startedAt ?? run.endedAt ?? campaign.createdAt;
  const day = formatDayLong(started);
  const kicker = `Cadrage terminé · ${day} · ${meetingMinutes(run)} min`;
  const openAt = (at?: number) => setDialog({ kind: "transcript", at });

  const header = (
    <>
      <nav aria-label="Fil d’Ariane" className="breadcrumb">
        <Link to="/campagnes">Campagnes</Link>
        <span aria-hidden="true" className="rc-crumb-sep">
          ›
        </span>
        <span aria-current="page">Nouvelle campagne · {name}</span>
      </nav>
      <span className="rc-note rc-crumb-note">Fiche pré-remplie à partir de la réunion</span>
    </>
  );

  let body: ReactNode;
  if (writing || (empty && script.length > 0)) {
    body = (
      <div className="rc-fiche" aria-busy="true">
        <div className="rc-fiche__titles">
          <span className="rc-kicker">{kicker}</span>
          <h1 className="rc-title rc-title--fiche">
            Je prépare la fiche
            <span className="dots rc-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </h1>
          <p role="status" className="sr-only">
            Je prépare la fiche à partir de la réunion.
          </p>
        </div>
        <div className="rc-fiche__grid" aria-hidden="true">
          <div className="rc-fiche__main">
            <span className="skeleton rc-skel rc-skel--summary" />
            <span className="skeleton rc-skel" />
            <span className="skeleton rc-skel" />
            <span className="skeleton rc-skel rc-skel--short" />
          </div>
          <div className="rc-fiche__aside">
            <span className="skeleton rc-skel rc-skel--card" />
            <span className="skeleton rc-skel rc-skel--card" />
          </div>
        </div>
      </div>
    );
  } else if (!need || empty) {
    body = (
      <div className="rc-fiche">
        <div className="rc-fiche__titles">
          <span className="rc-kicker">{kicker}</span>
          <h1 className="rc-title rc-title--fiche">Voici ce que j’ai retenu de la réunion</h1>
        </div>
        <p className="rc-read">Rien n’a été retenu de cette réunion : la transcription est vide.</p>
        <div>
          <Link to={`/campagnes/${campaign.id}/cadrage`} className="btn btn--primary">
            Décrire le besoin avec l’assistant
          </Link>
        </div>
      </div>
    );
  } else {
    const { mission, conditions } = ficheLines(need);
    const city = cityOf(need);
    const clarify = need.toClarify;
    body = (
      <div className="rc-fiche">
        <div className="rc-fiche__top">
          <div className="rc-fiche__titles">
            <span className="rc-kicker">{kicker}</span>
            <h1 className="rc-title rc-title--fiche">Voici ce que j’ai retenu de la réunion</h1>
          </div>
          {script.length > 0 && (
            <span className="rc-fiche__tools">
              <button type="button" className="rc-qr" onClick={() => openAt()}>
                Lire la transcription
              </button>
              <button type="button" className="rc-qr" onClick={() => openAt(script[0]?.at)}>
                <IconPlay size={10} />
                Réécouter
              </button>
            </span>
          )}
        </div>

        <div className="rc-fiche__grid">
          <div className="rc-fiche__main">
            {need.summary && <p className="rc-summary">{renderMarks(need.summary)}</p>}

            {mission.length > 0 && (
              <section aria-labelledby="rc-mi-t">
                <h2 id="rc-mi-t" className="rc-h2 rc-h2--rows">
                  La mission
                </h2>
                <Facts rows={rowsOf(mission)} onReplay={openAt} />
              </section>
            )}

            {(conditions.length > 0 || need.budget) && (
              <section aria-labelledby="rc-co-t">
                <h2 id="rc-co-t" className="rc-h2 rc-h2--rows">
                  Conditions
                </h2>
                <Facts rows={rowsOf(conditions)} onReplay={openAt} />
                {need.budget && need.budget.market.length > 0 && <BudgetBar budget={need.budget} city={city} />}
                {need.budget?.note && <p className="rc-warn">{need.budget.note}</p>}
              </section>
            )}

            {need.success && (
              <section className="rc-success" aria-labelledby="rc-rs-t">
                <h2 id="rc-rs-t" className="rc-h2">
                  À quoi ressemble une réussite à 6 mois
                </h2>
                <blockquote className="rc-quote">
                  « {need.success.quote} »{need.success.by && <span className="rc-note"> {need.success.by}</span>}
                  {need.success.at !== undefined && (
                    <>
                      {" "}
                      <ReplayButton at={need.success.at} onReplay={openAt} />
                    </>
                  )}
                </blockquote>
                <span className="rc-note">Je m’en servirai pour la grille d’entretien et pour le message d’approche.</span>
              </section>
            )}

            {clarify.length > 0 && (
              <section className="rc-alert" aria-labelledby="rc-cl-t">
                <h2 id="rc-cl-t" className="rc-alert__title">
                  <IconWarning />
                  {`À clarifier avec le client · ${clarify.length} point${clarify.length > 1 ? "s" : ""}`}
                </h2>
                <ul role="list" className="rc-clarify">
                  {clarify.map((c) => (
                    <li key={c.text}>
                      {c.text}
                      {c.at?.map((at) => (
                        <span key={at}>
                          {" "}
                          <ReplayButton at={at} onReplay={openAt} />
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="rc-fiche__aside" aria-label="Suite du cadrage">
            <ProfilesCard campaign={campaign} need={need} />
            <InternalCard onOpen={(consultant) => setDialog({ kind: "consultant", consultant })} />
            <NextCard campaign={campaign} run={run} need={need} sentRef={sentRef} onSend={() => send()} />
          </aside>
        </div>
      </div>
    );
  }

  function send() {
    const validator = validatorOf(meeting);
    actions.sendForValidation(campaign);
    toast({ text: validator ? `Fiche envoyée à ${validator.name} pour validation.` : "Fiche envoyée au client pour validation." });
  }

  return (
    <AppShell mobileTitle="Fiche de cadrage" header={header}>
      <main className="rc-page">{body}</main>
      {dialog?.kind === "transcript" && (
        <TranscriptDialog lines={script} meeting={meeting} sub={`${meeting?.title ?? name} · ${day} · ${meetingMinutes(run)} min`} replayAt={dialog.at} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "consultant" && <ConsultantDialog consultant={dialog.consultant} onClose={() => setDialog(null)} />}
    </AppShell>
  );
}

// ---------- « Profils capables de tenir la mission » ----------

function ProfilesCard({ campaign, need }: { campaign: Campaign; need: Need }) {
  const counts = useNeedCounts(need);
  if (need.targets.length === 0) return null;
  return (
    <section className="rc-card" aria-labelledby="rc-pf-t" aria-busy={counts.loading || undefined}>
      <h2 id="rc-pf-t" className="rc-h2">
        Profils capables de tenir la mission
      </h2>
      <ul role="list" className="rc-rows">
        {need.targets.map((t) => {
          const above = /au-dessus/u.test(t.budgetNote ?? "");
          const n = counts.perTarget[t.id] ?? t.inBase;
          return (
            <li key={t.id} className="rc-pr">
              <span className="rc-pr__text">
                <b>{t.title}</b>
                <span className={above ? "rc-note rc-note--warn" : "rc-note"}>{[FIT_LABEL[t.fit], t.budgetNote].filter(Boolean).join(" · ")}</span>
              </span>
              <span className={counts.loading ? "rc-pr__count is-counting" : "rc-pr__count"}>
                <b>{NUMBER.format(n)}</b>
                <span className="rc-note">en base</span>
              </span>
            </li>
          );
        })}
      </ul>
      <Link to={`/campagnes/${campaign.id}/cadrage`} className="rc-link">
        Affiner les profils avec l’assistant
      </Link>
    </section>
  );
}

// ---------- « D’abord chez Diametral » ----------

function InternalCard({ onOpen }: { onOpen: (c: BaseConsultant) => void }) {
  const { status } = useBaseStatus();
  const request = useMemo(() => consultantsRequest(), []);
  const remote = useBaseConsultants(status ? request : null);
  const month = startMonth();

  // Without the base (or when it fails), the two consultants of the mockup.
  let list: BaseConsultant[] | undefined;
  if (status === null || (status && remote.error)) list = DEMO_CONSULTANTS;
  else if (status && remote.data) list = closeMatches(remote.data.results);

  return (
    <section className="rc-card rc-card--linen" aria-labelledby="rc-in-t" aria-busy={list === undefined || undefined}>
      <h2 id="rc-in-t" className="rc-h2">
        D’abord chez {CURRENT_USER.organization}
      </h2>
      {list === undefined ? (
        <>
          <span className="skeleton rc-skel" aria-hidden="true" />
          <span className="skeleton rc-skel rc-skel--short" aria-hidden="true" />
        </>
      ) : (
        <>
          <span className="rc-read">{consultantsSentence(list.length, month)}</span>
          {list.length > 0 && (
            <ul role="list" className="rc-rows rc-rows--linen">
              {list.slice(0, SHOWN_CONSULTANTS).map((c, i) => (
                <li key={c.id} className="rc-pr">
                  <span className="rc-person-id">
                    <span className={i === 0 ? "rc-av" : "rc-av rc-av--2"} aria-hidden="true">
                      {c.initials}
                    </span>
                    <span className="rc-pr__text">
                      <b>{c.shortName}</b>
                      <span className="rc-note">
                        {c.role} · {c.availability}
                      </span>
                    </span>
                  </span>
                  <button type="button" className="rc-link rc-link--button" aria-label={`Voir ${c.shortName}`} onClick={() => onOpen(c)}>
                    Voir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

// ---------- « Et maintenant » ----------

interface NextCardProps {
  campaign: Campaign;
  run: MeetingRun;
  need: Need;
  sentRef: RefObject<HTMLParagraphElement>;
  onSend: () => void;
}

function NextCard({ campaign, run, need, sentRef, onSend }: NextCardProps) {
  const validator = validatorOf(agendaMeeting(run.meetingId));
  const first = validator ? firstNameOf(validator.name) : undefined;
  const n = need.toClarify.length;
  const answer = n === 0 ? "" : n === 1 ? ", et répondre au point à clarifier" : `, et répondre aux ${n} points à clarifier`;
  // Nothing is inferred from a first name: « Hélène pourra… », « Vous êtes prévenu·e ».
  const note = `${first ?? "Le client"} pourra corriger et commenter chaque point${answer}. Vous êtes prévenu·e dès que la fiche est validée.`;
  const sentAt = run.sentForValidationAt;

  return (
    <section className="rc-card rc-card--next" aria-labelledby="rc-nx-t">
      <h2 id="rc-nx-t" className="rc-h2">
        Et maintenant
      </h2>
      {sentAt ? (
        <>
          <p ref={sentRef} tabIndex={-1} className="rc-sent">
            {first ? `Envoyée à ${first} · en attente de validation` : "Envoyée au client · en attente de validation"}
          </p>
          <span className="rc-note">{`Envoyée ${atWhen(sentAt)}. ${note}`}</span>
        </>
      ) : (
        <>
          <button type="button" className="btn btn--primary rc-btn-block" onClick={onSend}>
            {first ? `Envoyer la fiche à ${first} pour validation` : "Envoyer la fiche au client pour validation"}
          </button>
          <span className="rc-note">{note}</span>
        </>
      )}
      <Link to={`/campagnes/${campaign.id}/lancement`} className="btn btn--secondary rc-btn-block">
        Lancer la recherche sans attendre
      </Link>
    </section>
  );
}
