import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { DraftEditor, DraftView } from "../../../../packages/socle/web/composants/campaign/DraftEditor";
import { IconBack, IconError } from "../../../../packages/socle/web/composants/Icons";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { firstName } from "../../../../packages/socle/domaine/data/campaign";
import { interviewsOf, proposalOf, usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { SlotProposal } from "../../../../packages/socle/domaine/data/pipeline/types";
import { DAY } from "../../../../packages/socle/domaine/data/seed";
import { useCampaign } from "../../../../packages/socle/web/data/store";
import { TEAM, fullName, member, memberInitials } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate, Segment } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/web/data/user";
import { useSettings } from "../../../../packages/socle/web/data/settings";
import { formatDayLong, formatTime, formatTimeShort, nextFollowUp, relativeDay } from "../../../../packages/socle/domaine/dates";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { countWord, deName } from "../../../../packages/socle/domaine/beta/format";
import { candidateLink, interviewFromProposal, nextInterviewNumber } from "../../../processing/contrat/web";
import { OutlookStatus } from "../composants/outlook/OutlookStatus";
import { useOutlook, useOutlookBusy } from "../lib/outlook/useOutlook";
import { createInterviewEvent, OutlookExpired } from "../lib/outlook/graph";
import { paragraphText, slotLine, slotMessage } from "../../domaine/beta/message";
import {
  RECRUITER_ID,
  agendaUnreadable,
  assistantPick,
  availabilityPhrase,
  bookedFor,
  dayMatchesWishes,
  dayTitle,
  defaultInterviewer,
  freeSlots,
  interviewMinutes,
  parseWishes,
  weekDays,
  wishTag,
} from "../../domaine/beta/slots";

// 07 · Proposer des créneaux (Outlook). Opened from a reply « Intéressé·e » (Q6), from
// Rendez-vous, or after the interviewer's decision « Entretien suivant ».

const MAX_SLOTS = 3;

const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

function Bar({ c, x }: { c: Campaign; x: Candidate }) {
  return (
    <>
      <Link to={`/campagnes/${c.id}/messages/${x.id}`} className="back-link bt-back">
        <IconBack /> {displayTitle(c.title) ?? "Sans titre"} · Messages
      </Link>
      <span style={{ flex: 1 }} />
      <OutlookStatus />
    </>
  );
}

function Kicker({ n, x }: { n: number; x: Candidate }) {
  return (
    <span className="kicker">
      ENTRETIEN {n} SUR 3 · {x.name.toLocaleUpperCase("fr")}
    </span>
  );
}

function MobileBack({ c, x }: { c: Campaign; x: Candidate }) {
  return (
    <Link to={`/campagnes/${c.id}/messages/${x.id}`} className="back-link back-link--mobile">
      <IconBack /> Messages
    </Link>
  );
}

// ---------- Proposal sent, no answer yet (États Beta) ----------

function nextAt(hour: number, after: number): number {
  const d = new Date(after);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() <= after) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function Waiting({ c, x, p }: { c: Campaign; x: Candidate; p: SlotProposal }) {
  const { pipeline, dispatchPipeline } = usePipeline();
  const { account } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const first = firstName(x.name);
  const sentAt = p.sentAt ?? Date.now();
  const until = Math.max(nextAt(8, sentAt + 2 * DAY), nextAt(8, Date.now()));
  // At the hour set in Mon compte, working days only (as the home's « À faire » says).
  const reminder = nextFollowUp(Date.now(), account.followUpTime);
  const interviewerId = p.participantIds.find((id) => id !== RECRUITER_ID);
  const message =
    p.message ??
    slotMessage({ candidateFirst: first, recruiterFirst: CURRENT_USER.firstName, n: p.n, minutes: p.minutes, interviewerId, slots: p.slots });
  const shared = !!interviewerId && !p.ownAgendaOnly;

  const release = () => {
    dispatchPipeline({ type: "proposalUpdate", id: p.id, patch: { status: "cancelled" } });
    toast({
      text: shared ? "Créneaux libérés dans vos agendas." : "Créneaux libérés dans votre agenda.",
      action: { label: "Annuler", onClick: () => dispatchPipeline({ type: "proposalUpdate", id: p.id, patch: { status: "sent" } }) },
    });
  };

  const outlook = useOutlook();
  const simulateChoice = async () => {
    const chosen = [...p.slots].sort((a, b) => a - b).find((s) => s > Date.now()) ?? p.slots[0];
    const interview = interviewFromProposal(pipeline, p, chosen, c, x);
    dispatchPipeline({ type: "proposalAccept", id: p.id, chosen, interview });
    if (!outlook.session || !interview.salle) {
      toast({ text: `${first} a choisi ${slotLine(chosen)}. L’invitation Outlook avec le lien de la visio Speedway est envoyée.` });
      navigate(`/entretiens/${interview.id}`);
      return;
    }
    const origin = window.location.origin;
    const link = candidateLink(origin, interview.salle);
    const title = displayTitle(c.title) ?? "Entretien";
    try {
      await createInterviewEvent({
        subject: `Entretien ${p.n} · ${x.name} · ${title}`,
        start: chosen,
        minutes: p.minutes,
        link,
        body: [
          `<p>Entretien ${p.n} sur 3 avec <b>${escapeHtml(x.name)}</b>, ${escapeHtml(title)}.</p>`,
          `<p>Votre écran d’entretien : <a href="${origin}/entretiens/${interview.id}/en-cours">${origin}/entretiens/${interview.id}/en-cours</a></p>`,
          `<p>Lien de la visio pour ${escapeHtml(first)} : <a href="${link}">${link}</a></p>`,
          `<p><i>POC Speedway : candidature fictive, aucune invitation n’est envoyée.</i></p>`,
        ].join(""),
      });
      toast({ text: `${first} a choisi ${slotLine(chosen)}. L’entretien est dans votre agenda Outlook, avec le lien de la visio.` });
    } catch (e) {
      toast({
        text: e instanceof OutlookExpired ? "Connexion à Outlook expirée : l’entretien n’a pas été ajouté à votre agenda." : "L’entretien n’a pas pu être ajouté à votre agenda Outlook.",
      });
    }
    navigate(`/entretiens/${interview.id}`);
  };

  return (
    <main className="bt-cr">
      <section className="bt-cr__main" aria-labelledby="bt-cr-title">
        <MobileBack c={c} x={x} />
        <div className="bt-head">
          <Kicker n={p.n} x={x} />
          <h1 className="t-title" id="bt-cr-title">
            Créneaux proposés
          </h1>
        </div>
        <div className="bt-state" role="status">
          <span className="bt-state__title">{first} n’a pas encore choisi de créneau.</span>
          <span className="t-note muted">
            Envoyé {relativeDay(sentAt)} · {p.slots.length} créneau{p.slots.length > 1 ? "x" : ""} réservé{p.slots.length > 1 ? "s" : ""} dans{" "}
            {shared ? "vos agendas" : "votre agenda"} jusqu’à {relativeDay(until)} 8 h.
          </span>
          <ul className="bt-sent-slots">
            {[...p.slots]
              .sort((a, b) => a - b)
              .map((s) => (
                <li key={s}>{slotLine(s)}</li>
              ))}
          </ul>
          <span className="bt-note-box">
            <b>Relance automatique</b> {relativeDay(reminder)} à {formatTimeShort(reminder)} si toujours rien.
          </span>
          <button className="btn btn--secondary btn--small" onClick={release}>
            Libérer les créneaux
          </button>
        </div>
        {/* POC only: the candidate's answer arrives on demand. */}
        <button className="link-btn link-btn--muted bt-demo" onClick={simulateChoice}>
          Démo : simuler le choix du candidat
        </button>
      </section>
      <section className="bt-cr__side" aria-labelledby="bt-cr-msg">
        <h2 className="h-sub" id="bt-cr-msg">
          Message envoyé à {first}
        </h2>
        <DraftView paragraphs={message} label={`Message envoyé à ${x.name}`} />
        <span className="t-note muted">Envoyé sur LinkedIn {relativeDay(sentAt)}, {formatTime(sentAt)}.</span>
      </section>
    </main>
  );
}

// ---------- The candidate already chose ----------

function Chosen({ c, x, n }: { c: Campaign; x: Candidate; n: number }) {
  const { pipeline } = usePipeline();
  const interview = interviewsOf(pipeline, x.id).find((i) => i.n === n)!;
  const first = firstName(x.name);
  const done = interview.status === "done";
  return (
    <main className="bt-cr">
      <section className="bt-cr__main" aria-labelledby="bt-cr-title">
        <MobileBack c={c} x={x} />
        <div className="bt-head">
          <Kicker n={n} x={x} />
          <h1 className="t-title" id="bt-cr-title">
            {done ? `Entretien ${n} terminé` : `Entretien ${n} confirmé`}
          </h1>
        </div>
        <div className="bt-state">
          <span className="bt-state__title">
            {done ? `L’entretien a eu lieu ${formatDayLong(interview.start)}.` : `${first} a choisi ${slotLine(interview.start)}.`}
          </span>
          <span className="t-note muted">
            {done ? `Avec ${fullName(member(interview.interviewerId))}.` : `L’invitation Outlook avec le lien de la visio Speedway est envoyée. Avec ${fullName(member(interview.interviewerId))}.`}
          </span>
          <Link className="btn btn--primary btn--small" to={done ? `/entretiens/${interview.id}/compte-rendu` : `/entretiens/${interview.id}`}>
            {done ? "Voir le compte rendu" : "Préparer l’entretien"}
          </Link>
        </div>
      </section>
    </main>
  );
}

// ---------- Compose a proposal ----------

function Composer({ c, x, n }: { c: Campaign; x: Candidate; n: 1 | 2 | 3 }) {
  const { pipeline, dispatchPipeline } = usePipeline();
  const toast = useToast();
  const navigate = useNavigate();
  const first = firstName(x.name);
  const minutes = interviewMinutes(c.id);
  const previous = interviewsOf(pipeline, x.id).filter((i) => i.n < n);
  const phrase = n === 1 ? availabilityPhrase(x.conversation?.reply?.text) : undefined;
  const wishes = parseWishes(phrase);

  // The recruiter's real Outlook calendar, when connected: three weeks read at once.
  const outlook = useOutlook();
  const [range] = useState(() => {
    const days = weekDays(2);
    return { from: weekDays(0)[0], to: days[days.length - 1] + DAY };
  });
  const agenda = useOutlookBusy(outlook.session, range.from, range.to);
  const real = !!outlook.session && !!agenda.busy;
  const reading = !!outlook.session && !agenda.busy && !agenda.failed;

  const daysFor = (interviewerId: string | undefined, ownOnly: boolean, page: number) => {
    if (reading) return weekDays(page).map((day) => ({ day, slots: [] as number[] }));
    if (real) return freeSlots({ people: [RECRUITER_ID], campaignId: c.id, minutes, page, booked: bookedFor(pipeline, [RECRUITER_ID]), outlookBusy: agenda.busy });
    const people = [RECRUITER_ID, ...(interviewerId && !agendaUnreadable(interviewerId) ? [interviewerId] : [])];
    if (interviewerId && agendaUnreadable(interviewerId) && !ownOnly) return [];
    return freeSlots({ people, campaignId: c.id, minutes, page, booked: bookedFor(pipeline, people) });
  };

  const [interviewerId, setInterviewerId] = useState<string | undefined>(() => previous[previous.length - 1]?.interviewerId ?? defaultInterviewer(c.id));
  const [ownOnly, setOwnOnly] = useState(false);
  const [reconnectAsked, setReconnectAsked] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number[]>(() => assistantPick(daysFor(interviewerId, false, 0), wishes, MAX_SLOTS));
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  // ----- The message, rewritten live until the recruiter retouches a paragraph -----
  const compose = (slots: number[], interviewer: string | undefined): Segment[][] =>
    slotMessage({ candidateFirst: first, recruiterFirst: CURRENT_USER.firstName, n, minutes, interviewerId: interviewer, slots });
  const [paragraphs, setParagraphs] = useState<Segment[][]>(() => compose(selected, interviewerId));
  const [editorKey, setEditorKey] = useState(0);
  const msg = useRef({ generated: paragraphs, paragraphs, edited: [] as boolean[], frozen: false });

  const rewrite = (slots: number[], interviewer: string | undefined) => {
    const st = msg.current;
    if (st.frozen) return;
    const next = compose(slots, interviewer);
    const merged = next.map((p, i) => (st.edited[i] ? st.paragraphs[i] : p));
    st.generated = next;
    st.paragraphs = merged;
    setParagraphs(merged);
    setEditorKey((k) => k + 1);
  };

  const onEdit = (ps: Segment[][]) => {
    const st = msg.current;
    // A paragraph added or removed: the whole message is now the recruiter's.
    if (ps.length !== st.generated.length) st.frozen = true;
    ps.forEach((p, i) => {
      if (paragraphText(p) !== paragraphText(st.generated[i])) st.edited[i] = true;
    });
    st.paragraphs = ps;
    setParagraphs(ps);
  };

  // Once the real calendar is read: the selection keeps only what is free in it.
  useEffect(() => {
    if (!agenda.readAt) return;
    const free = new Set(daysFor(interviewerId, ownOnly, page).flatMap((d) => d.slots));
    const kept = selected.filter((s) => free.has(s));
    const next = kept.length ? kept : assistantPick(daysFor(interviewerId, ownOnly, 0), wishes, MAX_SLOTS);
    setSelected(next);
    rewrite(next, interviewerId);
  }, [agenda.readAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- Interviewer -----
  const unreadable = !real && !reading && !!interviewerId && agendaUnreadable(interviewerId) && !ownOnly;
  const days = daysFor(interviewerId, ownOnly, page);
  const noCommon = !unreadable && !reading && days.every((d) => d.slots.length === 0);
  const interviewer = interviewerId ? member(interviewerId) : undefined;
  const others = TEAM.filter((m) => m.role === "business_manager" && m.id !== interviewerId);

  const chooseInterviewer = (id: string) => {
    setPickerOpen(false);
    setInterviewerId(id);
    setOwnOnly(false);
    setReconnectAsked(false);
    setPage(0);
    const next = agendaUnreadable(id) ? [] : assistantPick(daysFor(id, false, 0), wishes, MAX_SLOTS);
    setSelected(next);
    rewrite(next, id);
    addRef.current?.focus();
  };

  const removeInterviewer = () => {
    setInterviewerId(undefined);
    setOwnOnly(false);
    rewrite(selected, undefined);
    addRef.current?.focus();
  };

  const continueAlone = () => {
    setOwnOnly(true);
    const next = assistantPick(daysFor(interviewerId, true, page), wishes, MAX_SLOTS);
    setSelected(next);
    rewrite(next, interviewerId);
  };

  const askReconnect = () => {
    setReconnectAsked(true);
    if (interviewer) toast({ text: `Demande de reconnexion à Outlook envoyée à ${fullName(interviewer)}.` });
  };

  const nextWeek = (preselect: boolean) => {
    const p = page + 1;
    setPage(p);
    if (preselect && selected.length === 0) {
      const next = assistantPick(daysFor(interviewerId, ownOnly, p), wishes, MAX_SLOTS);
      setSelected(next);
      rewrite(next, interviewerId);
    }
  };

  const toggle = (s: number) => {
    const next = selected.includes(s) ? selected.filter((y) => y !== s) : selected.length < MAX_SLOTS ? [...selected, s] : selected;
    if (next === selected) return;
    setSelected(next);
    rewrite(next, interviewerId);
  };

  useEffect(() => {
    if (!pickerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPickerOpen(false);
    const onClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [pickerOpen]);

  const send = () => {
    const proposal: SlotProposal = {
      id: `prop-${x.id}-${n}-${Date.now().toString(36)}`,
      campaignId: c.id,
      candidateId: x.id,
      n,
      participantIds: [RECRUITER_ID, ...(interviewerId ? [interviewerId] : [])],
      minutes,
      slots: [...selected].sort((a, b) => a - b),
      hint: phrase,
      message: paragraphs,
      status: "sent",
      sentAt: Date.now(),
      ownAgendaOnly: ownOnly || undefined,
    };
    dispatchPipeline({ type: "proposalSave", proposal });
    toast({ text: `Créneaux envoyés à ${first} sur LinkedIn.` });
    navigate(`/campagnes/${c.id}/messages/${x.id}`);
  };

  const both = interviewer && !ownOnly ? "pour vous deux" : "dans votre agenda";
  const count = selected.length;
  const countNote = count === 0 ? "Aucun créneau sélectionné · 3 maximum." : `${count} créneau${count > 1 ? "x" : ""} sélectionné${count > 1 ? "s" : ""} sur 3 maximum.`;
  const sendNote =
    count === 0
      ? `Sélectionnez de 1 à 3 créneaux à proposer à ${first}.`
      : count === 1
        ? `Le créneau reste réservé ${real ? "dans Speedway" : "dans votre agenda"} jusqu’à la réponse ${deName(first)}. Dès son choix, ${real ? "l’entretien est ajouté à votre agenda Outlook avec le lien de la visio" : "l’invitation Outlook avec le lien de la visio Speedway est envoyée"}.`
        : `Les ${countWord(count)} créneaux restent réservés ${real ? "dans Speedway" : "dans votre agenda"} jusqu’à la réponse ${deName(first)}. Dès son choix, ${real ? "l’entretien est ajouté à votre agenda Outlook avec le lien de la visio" : "l’invitation Outlook avec le lien de la visio Speedway est envoyée"} et ${
            count === 2 ? "l’autre créneau est libéré" : "les deux autres créneaux sont libérés"
          }.`;

  return (
    <main className="bt-cr">
      <section className="bt-cr__main" aria-labelledby="bt-cr-title">
        <MobileBack c={c} x={x} />
        <div className="bt-head">
          <Kicker n={n} x={x} />
          <h1 className="t-title" id="bt-cr-title">
            Proposer des créneaux
          </h1>
          <p className="muted bt-lead">
            {phrase ? (
              <>
                {first} a écrit : « <b className="ink">{phrase}</b> ». J’ai présélectionné les créneaux libres qui y correspondent {both}.
              </>
            ) : (
              <>J’ai présélectionné les premiers créneaux libres {both}.</>
            )}
          </p>
        </div>

        <div className="bt-people">
          <span className="t-note muted bt-full">Participants</span>
          <span className="bt-chip">
            <span className="bt-chip__av" aria-hidden="true">
              {memberInitials(member(RECRUITER_ID))}
            </span>
            {fullName(member(RECRUITER_ID))} · vous
          </span>
          {interviewer && (
            <span className="bt-chip">
              <span className="bt-chip__av bt-chip__av--soft" aria-hidden="true">
                {memberInitials(interviewer)}
              </span>
              {fullName(interviewer)} · {interviewer.title}
              <button className="bt-chip__x" aria-label={`Retirer ${fullName(interviewer)}`} onClick={removeInterviewer}>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="m2 2 6 6m0-6-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          )}
          <div className="bt-picker" ref={pickerRef}>
            <button ref={addRef} className="bt-dashed" aria-expanded={pickerOpen} aria-controls="bt-picker-list" onClick={() => setPickerOpen((v) => !v)}>
              + Ajouter un intervieweur
            </button>
            {pickerOpen && (
              <div className="bt-picker__menu" id="bt-picker-list">
                <span className="t-note muted">
                  Un seul intervieweur par entretien : c’est cette personne qui décide de la suite.
                  {interviewer ? ` Remplace ${fullName(interviewer)}.` : ""}
                </span>
                <ul>
                  {others.map((m) => (
                    <li key={m.id}>
                      <button className="bt-picker__opt" onClick={() => chooseInterviewer(m.id)}>
                        <span className="bt-chip__av bt-chip__av--soft" aria-hidden="true">
                          {memberInitials(m)}
                        </span>
                        <span>
                          <b>{fullName(m)}</b>
                          <span className="t-note muted"> · {m.title}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <span className="t-note muted bt-full">
            {minutes === 60 ? "1 heure" : `${minutes} minutes`} · Visio Speedway ·{" "}
            {real
              ? `créneaux libres dans votre agenda Outlook${interviewer ? ` ; celui de ${interviewer.firstName} n’est pas lu (personne fictive du POC)` : ""}`
              : ownOnly
                ? "seuls les créneaux libres dans votre agenda sont affichés"
                : "seuls les créneaux libres pour tous les participants sont affichés"}
          </span>
          {reading && (
            <span className="t-note bt-full" role="status">
              Lecture de votre agenda Outlook…
            </span>
          )}
          {agenda.failed && outlook.session && (
            <span className="t-note bt-full" role="alert">
              Agenda Outlook illisible pour le moment : les créneaux affichés sont simulés.{" "}
              <button className="link-btn" onClick={agenda.reload}>
                Réessayer
              </button>
            </span>
          )}
        </div>

        {unreadable && interviewer ? (
          <div className="bt-state" role="alert">
            <div className="bt-err">
              <IconError />
              <span className="bt-state__title">Je n’arrive pas à lire l’agenda Outlook de {interviewer.firstName}.</span>
            </div>
            <span className="t-note muted">Son autorisation a expiré. Votre agenda à vous est bien lu.</span>
            <div className="bt-actions">
              <button className="btn btn--primary btn--small" onClick={askReconnect} disabled={reconnectAsked}>
                {reconnectAsked ? `Demande envoyée à ${interviewer.firstName}` : `Demander à ${interviewer.firstName} de se reconnecter`}
              </button>
              <button className="btn btn--secondary btn--small" onClick={continueAlone}>
                Continuer avec mon agenda seul
              </button>
            </div>
          </div>
        ) : noCommon ? (
          <div className="bt-state" role="status">
            <span className="bt-state__title">
              {interviewer && !ownOnly ? `Aucun créneau libre pour vous et ${interviewer.firstName} cette semaine.` : "Aucun créneau libre dans votre agenda cette semaine."}
            </span>
            <span className="t-note muted">
              {phrase
                ? `${first} a demandé ${phrase} : ${interviewer && !ownOnly ? "vos deux agendas sont pleins" : "votre agenda est plein"} sur ces moments.`
                : `${interviewer && !ownOnly ? "Vos deux agendas sont pleins" : "Votre agenda est plein"} sur ces cinq jours.`}
            </span>
            <div className="bt-actions">
              <button className="btn btn--primary btn--small" onClick={() => nextWeek(true)}>
                Voir la semaine suivante
              </button>
              <button
                className="btn btn--secondary btn--small"
                onClick={() => {
                  setPickerOpen(true);
                  addRef.current?.focus();
                }}
              >
                Choisir un autre intervieweur
              </button>
            </div>
            {page > 0 && (
              <button className="link-btn link-btn--muted" onClick={() => setPage(page - 1)}>
                Semaine précédente
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="bt-days">
              {days.map((d, k) => (
                <div key={d.day} className="bt-day" role="group" aria-label={dayTitle(d.day)}>
                  <b className={wishes.length && !dayMatchesWishes(d.day, wishes) ? "bt-day__title muted" : "bt-day__title"}>{dayTitle(d.day)}</b>
                  {d.slots.map((s) => {
                    const on = selected.includes(s);
                    const tag = wishTag(s, wishes);
                    return (
                      <button
                        key={s}
                        className="bt-slot"
                        aria-pressed={on}
                        disabled={!on && count >= MAX_SLOTS}
                        aria-label={`${dayTitle(d.day)}, ${formatTime(s)}${tag ? ` · ${tag}, comme demandé par ${first}` : ""}`}
                        onClick={() => toggle(s)}
                      >
                        {formatTime(s)}
                        {tag && <span className="bt-slot__fit">{tag}</span>}
                      </button>
                    );
                  })}
                  {d.slots.length === 0 && <span className="t-note muted bt-day__empty">Aucun créneau libre</span>}
                  {k === days.length - 1 && (
                    <span className="bt-day__nav">
                      {page > 0 && (
                        <button className="link-btn link-btn--muted" onClick={() => setPage(page - 1)}>
                          Semaine précédente
                        </button>
                      )}
                      <button className="link-btn link-btn--muted bt-ink-link" onClick={() => nextWeek(false)}>
                        Semaine suivante
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </div>
            <span className="t-note muted" aria-live="polite">
              {countNote}
            </span>
          </>
        )}
      </section>

      <section className="bt-cr__side" aria-labelledby="bt-cr-msg">
        <h2 className="h-sub" id="bt-cr-msg">
          Message à {first}
        </h2>
        <div className="bt-msg">
          <DraftEditor key={editorKey} initial={paragraphs} label={`Message à ${x.name}`} onChange={onEdit} />
        </div>
        <button className="btn btn--primary" onClick={send} disabled={count === 0 || unreadable}>
          Envoyer à {first} sur LinkedIn
        </button>
        <span className="t-note muted">{sendNote}</span>
      </section>
    </main>
  );
}

export function Creneaux() {
  const { id, candidateId } = useParams();
  const campaign = useCampaign(id);
  const { pipeline } = usePipeline();
  const candidate = campaign?.candidates.find((x) => x.id === candidateId);
  if (!campaign || !candidate) return <Navigate to="/campagnes" replace />;

  const n = nextInterviewNumber(pipeline, candidate.id);
  const proposal = proposalOf(pipeline, candidate.id);
  const current = proposal && proposal.n === n ? proposal : undefined;
  const existing = interviewsOf(pipeline, candidate.id).find((i) => i.n === n);
  const first = firstName(candidate.name);

  let body;
  if (existing) body = <Chosen c={campaign} x={candidate} n={n} />;
  else if (current?.status === "sent") body = <Waiting c={campaign} x={candidate} p={current} />;
  else body = <Composer key={`${candidate.id}-${n}`} c={campaign} x={candidate} n={n} />;

  return (
    <AppShell mobileTitle={`Créneaux · ${first}`} header={<Bar c={campaign} x={candidate} />}>
      {body}
    </AppShell>
  );
}
