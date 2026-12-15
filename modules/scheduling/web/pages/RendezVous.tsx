import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { IconBack, IconNext } from "../../../../packages/socle/web/composants/Icons";
import {
  dayTimeShort,
  durationLabel,
  firstSlot,
  nextInterview,
  pastInterviews,
  pendingProposals,
  proposalInterviewerId,
  slotsShort,
  sortedSlots,
  upcomingInterviews,
  weekDiff,
  weekStart,
  type AgendaScope,
} from "../composants/relations/agenda";
import { relativeTime } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { Interview, SlotProposal } from "../../../../packages/socle/domaine/data/pipeline/types";
import { useSession } from "../../../../packages/socle/web/data/session";
import { useStore } from "../../../../packages/socle/web/data/store";
import { TEAM, fullName, member, memberInitials, type TeamMember } from "../../../../packages/socle/domaine/data/team";
import type { Candidate } from "../../../../packages/socle/domaine/data/types";
import { dayDiff, formatDayLong, formatDayMonth, formatDayMonthShort, formatDayShort, formatTime, formatTimeShort, untilLabel } from "../../../../packages/socle/domaine/dates";

// 17 · Rendez-vous. Interviews and slot proposals, as synchronised with Outlook (simulated).
// The next appointment leads to 08 (Préparer) and 08b (Démarrer l’entretien).

const MIN = 60_000;

/** Re-renders every `every` ms so « dans 25 min » and « il y a 2 min » stay true. */
function useNow(every = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

interface Who {
  x?: Candidate;
  name: string;
  title: string;
}

function useLookup(): (campaignId: string, candidateId: string) => Who {
  const { campaigns } = useStore();
  return (campaignId, candidateId) => {
    const c = campaigns.find((k) => k.id === campaignId);
    const x = c?.candidates.find((k) => k.id === candidateId);
    return { x, name: x?.name ?? "Profil introuvable", title: c?.title ?? "Projet sans titre" };
  };
}

type Item = { kind: "interview"; at: number; i: Interview } | { kind: "proposal"; at: number; p: SlotProposal };
type Mode = "day" | "week" | "later";

interface Bucket {
  key: string;
  label: string;
  mode: Mode;
  items: Item[];
}

function bucketOf(ts: number, now: number): Omit<Bucket, "items"> {
  const d = dayDiff(ts, now);
  const day = formatDayLong(ts);
  if (d === 0) return { key: "d0", label: `Aujourd’hui · ${day}`, mode: "day" };
  if (d === 1) return { key: "d1", label: `Demain · ${day}`, mode: "day" };
  if (d === -1) return { key: "d-1", label: `Hier · ${day}`, mode: "day" };
  const w = weekDiff(ts, now);
  if (w <= 0) return { key: `d${d}`, label: day, mode: "day" };
  if (w === 1) return { key: "w1", label: "Semaine prochaine", mode: "week" };
  return { key: "later", label: "Plus tard", mode: "later" };
}

function bucketize(items: Item[], now: number): Bucket[] {
  const out: Bucket[] = [];
  for (const item of [...items].sort((a, b) => a.at - b.at)) {
    const b = bucketOf(item.at, now);
    const existing = out.find((x) => x.key === b.key);
    if (existing) existing.items.push(item);
    else out.push({ ...b, items: [item] });
  }
  return out;
}

/** Time column: « 14 h 00 » on a day, « lun. 10 h » within next week, « 12 nov. » beyond. */
function timeCell(ts: number, minutes: number, mode: Mode): { main: string; sub: string } {
  if (mode === "week") return { main: dayTimeShort(ts), sub: durationLabel(minutes) };
  if (mode === "later") return { main: formatDayMonthShort(ts), sub: `${formatTimeShort(ts)} · ${durationLabel(minutes)}` };
  return { main: formatTime(ts), sub: durationLabel(minutes) };
}

function Person({ id }: { id: string }) {
  const m = member(id);
  return (
    <span className="rv-person">
      <span className="rv-av" aria-hidden="true">
        {memberInitials(m)}
      </span>
      {fullName(m)}
    </span>
  );
}

function CandidateCell({ campaignId, candidateId, n, who, resumed }: { campaignId: string; candidateId: string; n: number; who: Who; resumed?: boolean }) {
  const detail = [`Entretien ${n} sur 3`, resumed ? "repris après mise de côté" : who.x?.score].filter(Boolean).join(" · ");
  return (
    <span role="cell" className="rv-c rv-c--cand">
      <Link to={`/campagnes/${campaignId}/candidats/${candidateId}`} className="rv-name">
        {who.name}
      </Link>
      <span className="t-note muted">{detail}</span>
    </span>
  );
}

// ---------- Next appointment ----------

function NextCard({ i, who, me }: { i: Interview; who: Who; me: TeamMember }) {
  const live = i.status === "live";
  // From the interviewer's seat, the other person in the room is the recruiter.
  const recruiter = TEAM.find((m) => m.role === "recruteur") ?? member("pierre");
  const other = me.id === i.interviewerId ? recruiter : member(i.interviewerId);
  return (
    <section aria-label="Prochain rendez-vous" className="rv-next">
      <div className="rv-next__when">
        <span className="kicker rv-next__kicker">{live ? "En cours" : untilLabel(i.start)}</span>
        <span className="rv-next__time">{formatTime(i.start)}</span>
      </div>
      <div className="rv-next__what">
        <span className="rv-next__title">
          {who.name} · Entretien {i.n}
        </span>
        <span className="muted">
          {who.title} · avec {fullName(other)} · {durationLabel(i.minutes)} · visio dans Speedway
        </span>
      </div>
      <div className="rv-next__actions">
        <Link to={`/entretiens/${i.id}`} className="btn btn--secondary">
          Préparer
        </Link>
        <Link to={`/entretiens/${i.id}/${live ? "en-cours" : "sas"}`} className="btn btn--primary">
          <span className="rv-rec" aria-hidden="true" />
          {live ? "Rejoindre l’entretien" : "Démarrer l’entretien"}
        </Link>
      </div>
    </section>
  );
}

// ---------- List ----------

function InterviewRow({ i, mode, isNext, who, resumed }: { i: Interview; mode: Mode; isNext: boolean; who: Who; resumed: boolean }) {
  const time = timeCell(i.start, i.minutes, mode);
  const live = i.status === "live";
  return (
    <div role="row" className={isNext ? "rv-r is-next" : "rv-r"}>
      <span role="cell" className="rv-c rv-c--time">
        <span className="rv-t">{time.main}</span>
        <span className="t-note muted">{time.sub}</span>
      </span>
      <CandidateCell campaignId={i.campaignId} candidateId={i.candidateId} n={i.n} who={who} resumed={resumed} />
      <span role="cell" className="rv-c rv-c--camp t-note muted">
        {who.title}
      </span>
      <span role="cell" className="rv-c rv-c--who">
        <Person id={i.interviewerId} />
      </span>
      <span role="cell" className="rv-c rv-c--status">
        <span className="pill pill--active">{live ? "En cours" : "Confirmé"}</span>
      </span>
      <span role="cell" className="rv-c rv-c--act">
        {live ? (
          <Link to={`/entretiens/${i.id}/en-cours`} className="row-btn row-btn--primary">
            Rejoindre
          </Link>
        ) : (
          <Link to={`/entretiens/${i.id}`} className="row-btn" aria-label={`Préparer l’entretien avec ${who.name}`}>
            Préparer
          </Link>
        )}
      </span>
    </div>
  );
}

function ProposalRow({ p, who }: { p: SlotProposal; who: Who }) {
  const n = p.slots.length;
  return (
    <div role="row" className="rv-r">
      <span role="cell" className="rv-c rv-c--time">
        <span className="rv-t rv-t--muted">
          {n} créneau{n > 1 ? "x" : ""}
        </span>
        <span className="t-note muted">{slotsShort(p)}</span>
      </span>
      <CandidateCell campaignId={p.campaignId} candidateId={p.candidateId} n={p.n} who={who} />
      <span role="cell" className="rv-c rv-c--camp t-note muted">
        {who.title}
      </span>
      <span role="cell" className="rv-c rv-c--who">
        <Person id={proposalInterviewerId(p)} />
      </span>
      <span role="cell" className="rv-c rv-c--status">
        <span className="pill rv-pill-wait">Attend son choix</span>
      </span>
      <span role="cell" className="rv-c rv-c--act">
        <Link to={`/campagnes/${p.campaignId}/creneaux/${p.candidateId}`} className="row-btn rv-btn-soft" aria-label={`Voir les créneaux proposés à ${who.name}`}>
          Voir les créneaux
        </Link>
      </span>
    </div>
  );
}

function HeadRow() {
  return (
    <div role="rowgroup">
      <div role="row" className="rv-r rv-r--head">
        <span role="columnheader">Heure</span>
        <span role="columnheader">Candidat</span>
        <span role="columnheader">Projet</span>
        <span role="columnheader">Intervieweur</span>
        <span role="columnheader">Statut</span>
        <span role="columnheader">
          <span className="sr-only">Action</span>
        </span>
      </div>
    </div>
  );
}

function PastList({ interviews, lookup }: { interviews: Interview[]; lookup: (a: string, b: string) => Who }) {
  if (interviews.length === 0) return <p className="muted rv-past-empty">Aucun rendez-vous passé pour l’instant.</p>;
  return (
    <div className="rv-scroll">
      <div role="table" aria-label="Rendez-vous passés" className="rv-table">
        <HeadRow />
        <div role="rowgroup">
          {interviews.map((i) => {
            const who = lookup(i.campaignId, i.candidateId);
            return (
              <div role="row" className="rv-r" key={i.id}>
                <span role="cell" className="rv-c rv-c--time">
                  <span className="rv-t rv-t--sm">{formatDayShort(i.start)}</span>
                  <span className="t-note muted">
                    {formatTime(i.start)} · {durationLabel(i.durationMin ?? i.minutes)}
                  </span>
                </span>
                <CandidateCell campaignId={i.campaignId} candidateId={i.candidateId} n={i.n} who={who} />
                <span role="cell" className="rv-c rv-c--camp t-note muted">
                  {who.title}
                </span>
                <span role="cell" className="rv-c rv-c--who">
                  <Person id={i.interviewerId} />
                </span>
                <span role="cell" className="rv-c rv-c--status">
                  <span className="pill pill--outline">Terminé</span>
                </span>
                <span role="cell" className="rv-c rv-c--act">
                  <Link to={`/entretiens/${i.id}/compte-rendu`} className="row-btn" aria-label={`Compte rendu de l’entretien avec ${who.name}`}>
                    Compte rendu
                  </Link>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- Week ----------

const H0 = 8;
const H1 = 20;
const ROW = 56;

interface WeekEvent {
  key: string;
  start: number;
  end: number;
  kind: "confirmed" | "slot" | "done";
  to: string;
  line1: string;
  line2: string;
  lane?: number;
}

function dayStartOf(base: number, offsetDays: number): number {
  const d = new Date(base);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function WeekView({ events, now }: { events: WeekEvent[]; now: number }) {
  const [offset, setOffset] = useState(0);
  const today = new Date(now).getDay();
  // On a weekend, the useful week is the next one.
  const base = dayStartOf(weekStart(now), (today === 0 || today === 6 ? 7 : 0) + offset * 7);
  const days = [0, 1, 2, 3, 4].map((k) => dayStartOf(base, k));
  const hours = Array.from({ length: H1 - H0 }, (_, k) => H0 + k);
  const height = (H1 - H0) * ROW;
  const total = events.filter((e) => e.start >= days[0] && e.start < dayStartOf(days[4], 1)).length;

  return (
    <section className="rv-week" aria-label={`Semaine du ${formatDayMonth(days[0])}`}>
      <div className="rv-week__bar">
        <button className="icon-btn icon-btn--44" aria-label="Semaine précédente" onClick={() => setOffset((v) => v - 1)}>
          <IconBack />
        </button>
        <span className="rv-week__label">Semaine du {formatDayMonth(days[0])}</span>
        <button className="icon-btn icon-btn--44" aria-label="Semaine suivante" onClick={() => setOffset((v) => v + 1)}>
          <IconNext />
        </button>
        {offset !== 0 && (
          <button className="link-btn link-btn--muted rv-week__now" onClick={() => setOffset(0)}>
            Revenir à cette semaine
          </button>
        )}
        {total === 0 && <span className="t-note muted">Aucun rendez-vous cette semaine.</span>}
      </div>
      <div className="rv-week__scroll">
        <div className="rv-week__grid">
          <span aria-hidden="true" />
          {days.map((d) => (
            <span key={d} aria-hidden="true" className={dayDiff(d, now) === 0 ? "rv-week__dayhead is-today" : "rv-week__dayhead"}>
              {formatDayShort(d)}
              {dayDiff(d, now) === 0 && <span className="rv-week__today">Aujourd’hui</span>}
            </span>
          ))}
          <div className="rv-week__hours" aria-hidden="true" style={{ height }}>
            {hours.map((h) => (
              <span key={h} style={{ top: (h - H0) * ROW }}>
                {h} h
              </span>
            ))}
          </div>
          {days.map((d) => {
            const end = dayStartOf(d, 1);
            const list = events.filter((e) => e.start >= d && e.start < end).sort((a, b) => a.start - b.start);
            const lanes: number[] = [];
            const placed = list.map((e) => {
              let lane = lanes.findIndex((laneEnd) => laneEnd <= e.start);
              if (lane === -1) {
                lane = lanes.length;
                lanes.push(e.end);
              } else lanes[lane] = e.end;
              return { ...e, lane };
            });
            const n = Math.max(1, lanes.length);
            return (
              <section
                key={d}
                className={dayDiff(d, now) === 0 ? "rv-week__day is-today" : "rv-week__day"}
                style={{ height }}
                aria-label={`${formatDayLong(d)}${dayDiff(d, now) === 0 ? ", aujourd’hui" : ""} : ${list.length ? `${list.length} rendez-vous` : "aucun rendez-vous"}`}
              >
                {placed.length > 0 && (
                  <ul>
                    {placed.map((e) => {
                      const s = new Date(e.start);
                      const top = Math.min(Math.max(0, (s.getHours() + s.getMinutes() / 60 - H0) * ROW), height - 40);
                      const h = Math.max(40, ((e.end - e.start) / 3_600_000) * ROW - 2);
                      return (
                        <li
                          key={e.key}
                          className={`rv-ev rv-ev--${e.kind}`}
                          style={{ top, height: h, left: `calc(${(e.lane * 100) / n}% + 3px)`, width: `calc(${100 / n}% - 6px)` }}
                        >
                          <Link to={e.to}>
                            <b>{e.line1}</b>
                            <span>{e.line2}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------- Page ----------

export function RendezVous() {
  const { pipeline } = usePipeline();
  const { me } = useSession();
  const lookup = useLookup();
  const now = useNow();
  const [scope, setScope] = useState<AgendaScope>("mine");
  const [view, setView] = useState<"list" | "week">("list");
  const [showPast, setShowPast] = useState(false);
  // Outlook sync (simulated): refreshed every 5 minutes.
  const [syncedAt, setSyncedAt] = useState(() => Date.now() - 2 * MIN);
  useEffect(() => {
    if (now - syncedAt > 5 * MIN) setSyncedAt(now);
  }, [now, syncedAt]);

  const interviews = upcomingInterviews(pipeline, me, scope);
  const proposals = pendingProposals(pipeline, me, scope);
  const past = pastInterviews(pipeline, me, scope);
  const next = nextInterview(interviews, now);
  const teamHasSome = upcomingInterviews(pipeline, me, "team").length + pendingProposals(pipeline, me, "team").length > 0;
  const resumedIds = new Set(pipeline.relations.filter((r) => r.status === "resumed").map((r) => r.candidateId));

  const buckets = bucketize(
    [
      ...interviews.map((i): Item => ({ kind: "interview", at: i.start, i })),
      ...proposals.map((p): Item => ({ kind: "proposal", at: firstSlot(p, now), p })),
    ],
    now,
  );

  const n = interviews.length;
  const m = proposals.length;
  const summary = [
    n === 0 ? "Aucun entretien à venir" : `${n} entretien${n > 1 ? "s" : ""} à venir`,
    m > 0 ? `${m} en attente du choix ${m > 1 ? "des candidats" : "du candidat"}` : null,
    `synchronisé avec Outlook ${relativeTime(syncedAt)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const weekEvents: WeekEvent[] = [
    ...[...interviews, ...past].map((i): WeekEvent => {
      const who = lookup(i.campaignId, i.candidateId);
      const done = i.status === "done";
      return {
        key: i.id,
        start: i.start,
        end: i.start + (i.durationMin ?? i.minutes) * MIN,
        kind: done ? "done" : "confirmed",
        to: done ? `/entretiens/${i.id}/compte-rendu` : `/entretiens/${i.id}`,
        line1: `${formatTime(i.start)} · ${who.name}`,
        line2: `Entretien ${i.n} · ${done ? "Terminé" : i.status === "live" ? "En cours" : "Confirmé"}`,
      };
    }),
    ...proposals.flatMap((p) => {
      const who = lookup(p.campaignId, p.candidateId);
      return sortedSlots(p).map(
        (s, k): WeekEvent => ({
          key: `${p.id}-${k}`,
          start: s,
          end: s + p.minutes * MIN,
          kind: "slot",
          to: `/campagnes/${p.campaignId}/creneaux/${p.candidateId}`,
          line1: `${formatTime(s)} · ${who.name}`,
          line2: "Créneau proposé · attend son choix",
        }),
      );
    }),
  ];

  const empty = interviews.length === 0 && proposals.length === 0;

  return (
    <AppShell mobileTitle="Rendez-vous">
      <main className="page">
        <div className="rv">
          <div className="rv-head">
            <div className="rv-head__title">
              <h1 className="t-title">Rendez-vous</h1>
              <span className="t-note muted">{summary}</span>
            </div>
            <div className="rv-head__filters">
              <div role="group" aria-label="Qui" className="segmented">
                <button aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>
                  Mes rendez-vous
                </button>
                <button aria-pressed={scope === "team"} onClick={() => setScope("team")}>
                  Toute l’équipe
                </button>
              </div>
              <div role="group" aria-label="Vue" className="segmented">
                <button aria-pressed={view === "list"} onClick={() => setView("list")}>
                  Liste
                </button>
                <button aria-pressed={view === "week"} onClick={() => setView("week")}>
                  Semaine
                </button>
              </div>
            </div>
          </div>

          {next && <NextCard i={next} who={lookup(next.campaignId, next.candidateId)} me={me} />}

          {view === "week" ? (
            <WeekView events={weekEvents} now={now} />
          ) : empty ? (
            <section className="empty-state rv-empty">
              <p className="t-phrase empty-state__title">Aucun rendez-vous à venir.</p>
              <p className="muted" style={{ margin: 0 }}>
                Les entretiens confirmés et les créneaux proposés aux candidats apparaissent ici, synchronisés avec votre agenda Outlook.
              </p>
              {scope === "mine" && teamHasSome && (
                <button className="btn btn--secondary btn--small" onClick={() => setScope("team")}>
                  Voir les rendez-vous de toute l’équipe
                </button>
              )}
            </section>
          ) : (
            <div className="rv-scroll">
              <div role="table" aria-label="Rendez-vous à venir" className="rv-table">
                <HeadRow />
                {buckets.map((b) => (
                  <div role="rowgroup" key={b.key} aria-labelledby={`rv-g-${b.key}`}>
                    <div role="row" className="rv-k-row">
                      <span role="cell" aria-colspan={6} id={`rv-g-${b.key}`} className="rv-k">
                        {b.label}
                      </span>
                    </div>
                    {b.items.map((item) =>
                      item.kind === "interview" ? (
                        <InterviewRow
                          key={item.i.id}
                          i={item.i}
                          mode={b.mode}
                          isNext={item.i.id === next?.id}
                          who={lookup(item.i.campaignId, item.i.candidateId)}
                          resumed={resumedIds.has(item.i.candidateId)}
                        />
                      ) : (
                        <ProposalRow key={item.p.id} p={item.p} who={lookup(item.p.campaignId, item.p.candidateId)} />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rv-foot">
            <span className="t-note muted">Les rendez-vous passés et leurs comptes rendus restent accessibles depuis chaque candidat.</span>
            <button className="link-btn link-btn--muted rv-foot__toggle" aria-expanded={showPast} aria-controls="rv-past" onClick={() => setShowPast((v) => !v)}>
              {showPast ? "Masquer les rendez-vous passés" : "Voir les rendez-vous passés"}
            </button>
          </div>
          {showPast && (
            <section id="rv-past" aria-label="Rendez-vous passés" className="rv-past">
              <PastList interviews={past} lookup={lookup} />
            </section>
          )}
        </div>
      </main>
    </AppShell>
  );
}
