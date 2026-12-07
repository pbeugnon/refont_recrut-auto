import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ReportCard } from "../composants/beta/ReportCard";
import { TranscriptList } from "../composants/beta/TranscriptList";
import { IconBack } from "../../../../packages/socle/web/composants/Icons";
import { displayTitle } from "../../../../packages/socle/web/composants/portrait/Portrait";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { firstName } from "../../../../packages/socle/domaine/data/campaign";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import type { Interview, InterviewDecision } from "../../../../packages/socle/domaine/data/pipeline/types";
import { useSession } from "../../../../packages/socle/web/data/session";
import { useStore } from "../../../../packages/socle/web/data/store";
import { fullName, member } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { formatDayLong, formatWhen, relativeDay, untilLabel } from "../../../../packages/socle/domaine/dates";
import { replyBody, slotRange } from "../../../../packages/socle/domaine/beta/format";
import { useDecide, useReportWriter } from "../lib/beta/interviews";
import { DECISION_LABEL } from "../../domaine/beta/journey";

// 09b · Décision de l’intervieweur. The interviewer's own view (Q11): their interviews only.
// They read the assistant's report, give their opinion (required) and decide at porte 2 (Q14).

const RECRUITER = member("pierre");

interface Row {
  i: Interview;
  c: Campaign;
  x: Candidate;
}

function ListItem({ r, current, sub }: { r: Row; current: boolean; sub: string }) {
  return (
    <Link to={`/mes-entretiens/${r.i.id}`} className={current ? "bt-me-item is-current" : "bt-me-item"} aria-current={current ? "true" : undefined}>
      <span className="bt-me-item__row">
        <b>{r.x.name}</b>
        <span className="t-note muted">{sub}</span>
      </span>
      <span className="t-note muted">
        Entretien {r.i.n} · {displayTitle(r.c.title) ?? "Sans titre"}
      </span>
    </Link>
  );
}

function Lead({ r }: { r: Row }) {
  return (
    <span className="muted">
      {r.x.role} · {r.x.company} · entretien {r.i.n} du {formatDayLong(r.i.start)} avec {fullName(RECRUITER)} · poste {displayTitle(r.c.title) ?? "sans titre"}
    </span>
  );
}

function TranscriptToggle({ r }: { r: Row }) {
  const [open, setOpen] = useState(false);
  const first = firstName(r.x.name);
  if (!r.i.transcript.length)
    return (
      <span className="t-note muted bt-report__more">
        {r.i.consentRefused ? `Pas de transcription : ${first} n’a pas accepté l’enregistrement.` : "Pas de transcription pour cet entretien."}
      </span>
    );
  return (
    <div className="bt-report__more">
      <button className="link-btn bt-strong-link" aria-expanded={open} aria-controls={`bt-me-t-${r.i.id}`} onClick={() => setOpen((v) => !v)}>
        {open ? "Masquer la transcription" : `Lire la transcription complète · ${r.i.durationMin ?? r.i.minutes} min`}
      </button>
      {open && (
        <div id={`bt-me-t-${r.i.id}`} className="bt-me-transcript">
          <TranscriptList lines={r.i.transcript} prefix={`bt-me-t-${r.i.id}`} label={`Transcription de l’entretien ${r.i.n}`} />
        </div>
      )}
    </div>
  );
}

function Report({ r }: { r: Row }) {
  const revealed = useReportWriter(r.i);
  return (
    <section aria-label="Compte rendu" className="bt-me-report">
      <ReportCard interview={r.i} variant="interviewer" revealed={revealed} footer={<TranscriptToggle r={r} />} />
    </section>
  );
}

interface Option {
  kind: InterviewDecision;
  title: string;
  sub: string;
}

function DecisionForm({ r }: { r: Row }) {
  const { me } = useSession();
  const decide = useDecide();
  const toast = useToast();
  const [opinion, setOpinion] = useState(r.i.opinion?.text ?? "");
  const [kind, setKind] = useState<InterviewDecision>();
  const first = firstName(r.x.name);
  const recruiterFirst = RECRUITER.firstName;
  const options: Option[] = [
    r.i.n < 3
      ? { kind: "next", title: `Entretien ${r.i.n + 1}`, sub: `${recruiterFirst} propose des créneaux à ${first}` }
      : { kind: "offer", title: "Passer à l’offre", sub: `${recruiterFirst} rédige l’offre pour ${first}` },
    { kind: "aside", title: "Mettre de côté", sub: "Intéressant·e, mais pas maintenant : relances automatiques jusqu’à la date de reprise" },
    { kind: "end", title: "Mettre fin à la relation", sub: `${first} sort du parcours de ce projet` },
  ];
  const ready = opinion.trim().length > 0 && !!kind;

  return (
    <form
      className="bt-me-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || !kind) return;
        decide(r.i, kind, me.id, opinion);
        toast({ text: `${fullName(RECRUITER)} sera prévenu.` });
      }}
    >
      <div className="bt-notes">
        <label htmlFor="bt-me-avis" className="h-sub">
          Votre avis <span className="t-note muted bt-req">· obligatoire</span>
        </label>
        <textarea id="bt-me-avis" className="field-input bt-textarea" rows={4} value={opinion} required aria-required="true" onChange={(e) => setOpinion(e.target.value)} />
      </div>

      <fieldset className="bt-fieldset">
        <legend className="h-sub">La suite</legend>
        {options.map((o) => (
          <label key={o.kind} className={kind === o.kind ? "bt-opt is-on" : "bt-opt"}>
            <input type="radio" name={`bt-next-${r.i.id}`} value={o.kind} checked={kind === o.kind} onChange={() => setKind(o.kind)} />
            <span>
              <b>{o.title}</b>
              <span className="t-note muted">{o.sub}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="bt-actions bt-actions--center">
        <button type="submit" className="btn btn--primary" disabled={!ready}>
          Valider ma décision
        </button>
        <span className="t-note muted">{fullName(RECRUITER)} sera prévenu.</span>
      </div>
    </form>
  );
}

function Decided({ r }: { r: Row }) {
  const d = r.i.decision!;
  const label = d.kind === "next" ? `Entretien ${r.i.n + 1}` : d.kind === "aside" ? "Mettre de côté" : d.kind === "end" ? "Mettre fin à la relation" : DECISION_LABEL.offer;
  return (
    <div className="bt-me-form">
      <div className="bt-block">
        <h2 className="h-sub">Votre avis</h2>
        <blockquote className="bt-opinion">
          <span className="bt-pre">{r.i.opinion?.text ?? "—"}</span>
        </blockquote>
      </div>
      <div className="bt-block">
        <h2 className="h-sub">La suite</h2>
        <span>
          <b>{label}</b> · décidé {relativeDay(d.at)}
        </span>
        <span className="t-note muted">{fullName(RECRUITER)} a été prévenu.</span>
      </div>
    </div>
  );
}

function Upcoming({ r }: { r: Row }) {
  const reply = r.x.conversation?.reply?.text;
  return (
    <div className="bt-me-cols">
      <section aria-labelledby="bt-me-trame" className="bt-me-upcoming">
        <div className="bt-trame-head">
          <h2 className="h-sub" id="bt-me-trame">
            Trame d’entretien
          </h2>
          <span className="t-note muted">Proposée par l’assistant à partir du portrait</span>
        </div>
        <ol className="bt-me-qs">
          {r.i.questions.map((q, k) => (
            <li key={q.id} className="bt-q bt-q--read">
              <span className="bt-q__n" aria-hidden="true">
                {k + 1}
              </span>
              <span>{q.text}</span>
              <span className="bt-q__tag">{q.tag}</span>
            </li>
          ))}
        </ol>
        <span className="t-note muted">Après l’entretien, le compte rendu de l’assistant apparaît ici, avec votre décision à prendre.</span>
      </section>
      {reply && (
        <div className="bt-block bt-me-reply">
          <h2 className="h-sub">Sa réponse</h2>
          <blockquote className="bt-quote">« {replyBody(reply)} »</blockquote>
        </div>
      )}
    </div>
  );
}

function Detail({ r }: { r: Row }) {
  const done = r.i.status === "done";
  const kicker = !done ? `ENTRETIEN À VENIR · ${untilLabel(r.i.start).toLocaleUpperCase("fr")}` : r.i.decision ? "DÉCISION ENVOYÉE" : "VOTRE DÉCISION EST ATTENDUE";
  return (
    <section className="bt-me-detail" aria-labelledby="bt-me-name">
      <Link to="/mes-entretiens" className="back-link back-link--mobile">
        <IconBack /> Mes entretiens
      </Link>
      <div className="bt-head">
        <span className="kicker">{kicker}</span>
        <h1 className="t-title" id="bt-me-name">
          {r.x.name}
        </h1>
        {done ? (
          <Lead r={r} />
        ) : (
          <span className="muted">
            {r.x.role} · {r.x.company} · entretien {r.i.n} · <b className="ink">{slotRange(r.i.start, r.i.minutes)}</b> · Microsoft Teams · avec {fullName(RECRUITER)}
          </span>
        )}
      </div>
      {done ? (
        <div className="bt-me-cols">
          <Report r={r} />
          {r.i.decision ? <Decided r={r} /> : <DecisionForm key={r.i.id} r={r} />}
        </div>
      ) : (
        <Upcoming r={r} />
      )}
    </section>
  );
}

export function MesEntretiens() {
  const { interviewId } = useParams();
  const { me } = useSession();
  const { pipeline } = usePipeline();
  const { campaigns } = useStore();

  const rows: Row[] = pipeline.interviews
    .filter((i) => i.interviewerId === me.id)
    .map((i) => {
      const c = campaigns.find((y) => y.id === i.campaignId);
      const x = c?.candidates.find((y) => y.id === i.candidateId);
      return c && x ? { i, c, x } : undefined;
    })
    .filter((r): r is Row => !!r);
  const awaiting = rows.filter((r) => r.i.status === "done" && !r.i.decision).sort((a, b) => b.i.start - a.i.start);
  const upcoming = rows.filter((r) => r.i.status !== "done").sort((a, b) => a.i.start - b.i.start);
  const decided = rows
    .filter((r) => r.i.status === "done" && r.i.decision)
    .sort((a, b) => (b.i.decision?.at ?? 0) - (a.i.decision?.at ?? 0))
    .slice(0, 5);
  const selected = interviewId ? rows.find((r) => r.i.id === interviewId) : (awaiting[0] ?? upcoming[0]);

  return (
    <AppShell mobileTitle="Mes entretiens">
      {rows.length === 0 ? (
        <main className="page">
          <div className="page__inner">
            <h1 className="t-title">Mes entretiens</h1>
            <section className="empty-state" style={{ margin: 0 }}>
              <p className="t-phrase empty-state__title">Aucun entretien à votre nom pour l’instant.</p>
              <p className="muted" style={{ margin: 0 }}>
                Les entretiens où vous êtes intervieweur apparaîtront ici, avec le compte rendu de l’assistant et votre décision à prendre.
              </p>
            </section>
          </div>
        </main>
      ) : (
        <main className={interviewId ? "bt-me has-selection" : "bt-me"}>
          <nav className="bt-me-list" aria-label="Mes entretiens">
            <h1 className="sr-only">Mes entretiens</h1>
            <div className="bt-me-list__label">DÉCISION ATTENDUE · {awaiting.length}</div>
            {awaiting.map((r) => (
              <ListItem key={r.i.id} r={r} current={r.i.id === selected?.i.id} sub={`terminé ${relativeDay(r.i.start)}`} />
            ))}
            {awaiting.length === 0 && <p className="t-note muted bt-me-list__empty">Aucune décision en attente.</p>}
            <div className="bt-me-list__label">À VENIR · {upcoming.length}</div>
            {upcoming.map((r) => (
              <ListItem key={r.i.id} r={r} current={r.i.id === selected?.i.id} sub={formatWhen(r.i.start)} />
            ))}
            {upcoming.length === 0 && <p className="t-note muted bt-me-list__empty">Aucun entretien prévu.</p>}
            {decided.length > 0 && (
              <>
                <div className="bt-me-list__label">DÉCIDÉS</div>
                {decided.map((r) => (
                  <ListItem key={r.i.id} r={r} current={r.i.id === selected?.i.id} sub={`décidé ${relativeDay(r.i.decision!.at)}`} />
                ))}
              </>
            )}
          </nav>
          {selected ? (
            <Detail key={selected.i.id} r={selected} />
          ) : (
            <section className="bt-me-detail">
              <p className="muted">{interviewId ? "Cet entretien n’est pas à votre nom." : "Choisissez un entretien dans la liste."}</p>
            </section>
          )}
        </main>
      )}
    </AppShell>
  );
}
