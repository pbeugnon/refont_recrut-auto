import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ScorePill } from "../../../../packages/socle/web/composants/campaign/bits";
import { DraftEditor } from "../../../../packages/socle/web/composants/campaign/DraftEditor";
import { IconBack, IconNext } from "../../../../packages/socle/web/composants/Icons";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { usePipeline } from "../../../../packages/socle/web/data/pipeline";
import { excerpt, followUpParagraphs, paragraphsText } from "../../domaine/data/pipeline/relations";
import type { FollowUp, Relation } from "../../../../packages/socle/domaine/data/pipeline/types";
import { useStore } from "../../../../packages/socle/web/data/store";
import type { Candidate } from "../../../../packages/socle/domaine/data/types";
import { dayDiff, formatDayLong, formatDayMonth, formatTime, formatTimeShort, relativeDay } from "../../../../packages/socle/domaine/dates";

// 10 · À reprendre. Candidates interested but not available yet, with the follow-ups the
// assistant proposed. Follow-ups leave automatically at their date (Q13), editable until then.

const MONTH = new Intl.DateTimeFormat("fr-FR", { month: "long" });

interface Row {
  r: Relation;
  x?: Candidate;
  name: string;
  campaignTitle: string;
}

function useRows(): Row[] {
  const { pipeline } = usePipeline();
  const { campaigns } = useStore();
  return pipeline.relations.map((r) => {
    const c = campaigns.find((k) => k.id === r.campaignId);
    const x = c?.candidates.find((k) => k.id === r.candidateId);
    return { r, x, name: x?.name ?? "Profil introuvable", campaignTitle: c?.title ?? "Projet sans titre" };
  });
}

/** « Reprise demain », « Reprise jeudi », « Reprise aujourd’hui ». */
function soonLabel(ts: number): string {
  return dayDiff(ts) < -6 ? `Reprise le ${formatDayMonth(ts)}` : `Reprise ${relativeDay(ts)}`;
}

/** « 5 janvier », or the month alone on the 1st (« mars »). */
function laterLabel(ts: number): string {
  return new Date(ts).getDate() === 1 ? MONTH.format(ts) : formatDayMonth(ts);
}

/** « demain », « jeudi », « le 5 janvier ». */
function whenPhrase(ts: number): string {
  const d = dayDiff(ts);
  return d >= 0 && d < 7 ? relativeDay(ts) : `le ${formatDayMonth(ts)}`;
}

function sentLabel(at: number | undefined): string {
  if (!at) return "Envoyée";
  return dayDiff(at) === 0 ? `Envoyée aujourd’hui à ${formatTime(at)}` : `Envoyée le ${formatDayMonth(at)}`;
}

function closedAt(r: Relation): number {
  if (r.status === "stopped") return r.stoppedAt ?? r.since;
  if (r.status === "ended") return r.endedAt ?? r.since;
  return r.resumedAt ?? r.since;
}

function closedLabel(r: Relation): string {
  if (r.status === "stopped") return "Relances arrêtées";
  if (r.status === "ended") return "Relation terminée";
  return "Contact repris";
}

function toInputDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The chosen day, at the time of the previous resume date (9 h by default). */
function fromInputDate(value: string, previous: number): number | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const prev = new Date(previous);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), prev.getHours(), prev.getMinutes());
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function tomorrowStart(): number {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// ---------- List ----------

function RelationItem({ w, current, label, soon }: { w: Row; current: boolean; label: string; soon?: boolean }) {
  return (
    <Link to={`/a-reprendre/${w.r.id}`} className={current ? "rl-item is-current" : "rl-item"} aria-current={current ? "true" : undefined}>
      <b>{w.name}</b>
      <span className={soon ? "rl-item__date is-soon" : "rl-item__date"}>{label}</span>
      <span className="rl-item__meta">
        {w.campaignTitle} · {w.r.origin}
      </span>
    </Link>
  );
}

function ClosedGroup({ rows, currentId }: { rows: Row[]; currentId?: string }) {
  const holdsCurrent = rows.some((w) => w.r.id === currentId);
  const [open, setOpen] = useState(holdsCurrent);
  useEffect(() => {
    if (holdsCurrent) setOpen(true);
  }, [holdsCurrent]);
  return (
    <>
      <h2 className="rl-k rl-k--group">
        <button className="rl-k__toggle" aria-expanded={open} aria-controls="rl-closed" onClick={() => setOpen((v) => !v)}>
          <IconNext />
          Relances arrêtées · {rows.length}
        </button>
      </h2>
      {open && (
        <div id="rl-closed" className="rl-closed">
          {rows.map((w) => (
            <RelationItem key={w.r.id} w={w} current={w.r.id === currentId} label={closedLabel(w.r)} />
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Follow-ups ----------

function ScheduledStep({ r, s, name }: { r: Relation; s: FollowUp; name: string }) {
  const { dispatchPipeline } = usePipeline();
  const toast = useToast();
  const at = s.at ?? r.resumeAt;
  const [empty, setEmpty] = useState(() => !paragraphsText(followUpParagraphs(s)).trim());

  const send = () => {
    dispatchPipeline({ type: "followUpSendNow", id: r.id, stepId: s.id });
    toast({ text: `Relance envoyée à ${name}.` });
  };

  return (
    <li className="rl-step">
      <span className="rl-dot rl-dot--ai" aria-hidden="true" />
      <div className="rl-step__body rl-step__body--open">
        <div className="rl-step__row">
          <b>{s.label}</b>
          <span className="rl-auto">Envoi automatique · {formatDayLong(at)}</span>
        </div>
        <DraftEditor
          key={`${r.id}-${s.id}`}
          initial={followUpParagraphs(s)}
          label={`Relance à ${name}`}
          onChange={(paragraphs) => {
            const text = paragraphsText(paragraphs);
            setEmpty(!text.trim());
            dispatchPipeline({ type: "followUpUpdate", id: r.id, stepId: s.id, patch: { draft: paragraphs, text } });
          }}
        />
        <div className="rl-step__actions">
          <button className="btn btn--primary btn--small rl-send" disabled={empty} onClick={send}>
            Envoyer maintenant
          </button>
          <span className="t-note muted">
            Partira automatiquement {whenPhrase(at)} à {formatTimeShort(at)}. Vous pouvez la modifier jusque-là.
          </span>
        </div>
      </div>
    </li>
  );
}

function Step({ r, s, name }: { r: Relation; s: FollowUp; name: string }) {
  const active = r.status === "active";
  if (s.status === "sent") {
    return (
      <li className="rl-step">
        <span className="rl-dot rl-dot--sent" aria-hidden="true" />
        <div className="rl-step__body">
          <div className="rl-step__row">
            <b>{s.label}</b>
            <span className="t-note muted">{sentLabel(s.at)}</span>
          </div>
          {s.text && <span className="t-note muted">« {excerpt(s.text)} »</span>}
        </div>
      </li>
    );
  }
  if (s.status === "scheduled" && active) return <ScheduledStep r={r} s={s} name={name} />;
  return (
    <li className="rl-step">
      <span className="rl-dot rl-dot--later" aria-hidden="true" />
      <div className="rl-step__body">
        <div className="rl-step__row">
          <b className="is-muted">{s.label}</b>
          <span className="t-note muted">{active ? (s.rule ?? "Automatique, sans réponse") : "Ne partira pas"}</span>
        </div>
        {s.status === "scheduled" && s.text ? (
          <span className="t-note muted">« {excerpt(s.text)} »</span>
        ) : (
          active && <span className="t-note muted">Rédigée au moment voulu, à partir de la réponse précédente.</span>
        )}
      </div>
    </li>
  );
}

// ---------- Detail ----------

function ResumeDate({ r }: { r: Relation }) {
  const { dispatchPipeline } = usePipeline();
  const [value, setValue] = useState(() => toInputDate(r.resumeAt));
  useEffect(() => setValue(toInputDate(r.resumeAt)), [r.resumeAt]);

  return (
    <label className="rl-date">
      <span className="t-note muted">Date de reprise</span>
      <input
        type="date"
        className="field-input"
        value={value}
        min={toInputDate(tomorrowStart())}
        onChange={(e) => {
          setValue(e.target.value);
          const ts = fromInputDate(e.target.value, r.resumeAt);
          // Partial typing (« 0002-10-09 ») and past days are kept in the field only.
          if (ts !== null && ts >= tomorrowStart() && ts !== r.resumeAt) dispatchPipeline({ type: "relationReschedule", id: r.id, resumeAt: ts });
        }}
        onBlur={() => setValue(toInputDate(r.resumeAt))}
      />
    </label>
  );
}

function StateNote({ r, name }: { r: Relation; name: string }) {
  const { dispatchPipeline } = usePipeline();
  const toast = useToast();
  const when = formatDayMonth(closedAt(r));
  if (r.status === "stopped") {
    return (
      <div className="rl-state" role="status">
        <b>Relances arrêtées le {when}.</b>
        <span className="t-note muted">Aucune relance ne partira.</span>
        <button
          className="link-btn link-btn--muted"
          onClick={() => {
            dispatchPipeline({ type: "relationUpdate", id: r.id, patch: { status: "active", stoppedAt: undefined } });
            toast({ text: `Relances reprises pour ${name}.` });
          }}
        >
          Reprendre les relances
        </button>
      </div>
    );
  }
  if (r.status === "ended") {
    return (
      <div className="rl-state" role="status">
        <b>Relation terminée le {when}.</b>
        <span className="t-note muted">Aucune relance ne partira.</span>
      </div>
    );
  }
  return (
    <div className="rl-state" role="status">
      <b>Contact repris le {when}.</b>
      <span className="t-note muted">Les relances prévues ne partiront pas.</span>
    </div>
  );
}

function RelationDetail({ row }: { row: Row }) {
  const { r, x, name } = row;
  const { dispatchPipeline } = usePipeline();
  const toast = useToast();
  const navigate = useNavigate();
  const active = r.status === "active";
  const quote = r.quote ?? x?.conversation?.reply?.text;
  const update = (patch: Partial<Relation>) => dispatchPipeline({ type: "relationUpdate", id: r.id, patch });

  const resumeNow = () => {
    const previous = { status: r.status, resumedAt: r.resumedAt };
    update({ status: "resumed", resumedAt: Date.now() });
    toast({ text: `Contact repris avec ${name}.`, action: { label: "Annuler", onClick: () => update(previous) } });
    navigate(`/campagnes/${r.campaignId}/messages/${r.candidateId}`);
  };
  const stop = () => {
    update({ status: "stopped", stoppedAt: Date.now() });
    toast({ text: `Relances arrêtées pour ${name}.`, action: { label: "Annuler", onClick: () => update({ status: "active", stoppedAt: undefined }) } });
  };
  const end = () => {
    const previous = { status: r.status, endedAt: r.endedAt };
    update({ status: "ended", endedAt: Date.now() });
    toast({ text: `Relation terminée avec ${name}.`, action: { label: "Annuler", onClick: () => update(previous) } });
  };

  const sub = [x?.role, x?.location, `projet ${row.campaignTitle}`, `mis·e de côté le ${formatDayMonth(r.since)}`].filter(Boolean).join(" · ");

  return (
    <section aria-label={name} className="rl-detail">
      <Link to="/a-reprendre" className="back-link rl-back">
        <IconBack /> À reprendre
      </Link>

      <div className="rl-head">
        <div className="rl-head__id">
          <div className="rl-head__name">
            <h2 className="t-section">{name}</h2>
            {x?.score && <ScorePill score={x.score} />}
          </div>
          <span className="t-note muted">{sub}</span>
        </div>
        {(active || r.status === "stopped") && (
          <button className="btn btn--primary" onClick={resumeNow}>
            Reprendre maintenant
          </button>
        )}
        {r.status === "resumed" && (
          <Link to={`/campagnes/${r.campaignId}/messages/${r.candidateId}`} className="btn btn--secondary">
            Ouvrir la conversation
          </Link>
        )}
      </div>

      <div className="rl-fields">
        {active ? <ResumeDate r={r} /> : <StateNote r={r} name={name} />}
        {quote && (
          <div className="rl-quote">
            <span className="t-note muted" id={`rl-quote-${r.id}`}>
              Sa réponse
            </span>
            <blockquote aria-labelledby={`rl-quote-${r.id}`}>« {quote.trim()} »</blockquote>
          </div>
        )}
      </div>

      <section className="rl-steps" aria-labelledby={`rl-steps-${r.id}`}>
        <div className="rl-steps__head">
          <h3 className="h-sub" id={`rl-steps-${r.id}`}>
            Relances
          </h3>
          <span className="t-note muted">{active ? "Proposées par l’assistant · modifiables" : "Proposées par l’assistant"}</span>
        </div>
        <ol className="rl-timeline">
          {r.steps.map((s) => (
            <Step key={s.id} r={r} s={s} name={name} />
          ))}
        </ol>
      </section>

      {(active || r.status === "stopped") && (
        <div className="rl-foot">
          {active && (
            <button className="link-btn link-btn--muted" onClick={stop}>
              Arrêter les relances
            </button>
          )}
          <button className="link-btn link-btn--muted" onClick={end}>
            Mettre fin à la relation
          </button>
        </div>
      )}
    </section>
  );
}

// ---------- Page ----------

export function AReprendre() {
  const { relationId } = useParams();
  const { pipeline, dispatchPipeline } = usePipeline();
  const rows = useRows();

  // Follow-ups leave by themselves at their date (Q13): the POC sends the overdue ones on display.
  useEffect(() => {
    const now = Date.now();
    for (const r of pipeline.relations) {
      if (r.status !== "active") continue;
      for (const s of r.steps) {
        if (s.status === "scheduled" && s.at !== undefined && s.at <= now) {
          dispatchPipeline({ type: "followUpUpdate", id: r.id, stepId: s.id, patch: { status: "sent" } });
        }
      }
    }
  }, [pipeline.relations, dispatchPipeline]);

  const active = rows.filter((w) => w.r.status === "active").sort((a, b) => a.r.resumeAt - b.r.resumeAt);
  const soon = active.filter((w) => dayDiff(w.r.resumeAt) <= 6);
  const later = active.filter((w) => dayDiff(w.r.resumeAt) > 6);
  const closed = rows.filter((w) => w.r.status !== "active").sort((a, b) => closedAt(b.r) - closedAt(a.r));
  const current = relationId ? rows.find((w) => w.r.id === relationId) : active[0];
  const solo = !current && !relationId;

  return (
    <AppShell mobileTitle="À reprendre">
      <main className={["rl", relationId ? "has-selection" : "", solo ? "rl--solo" : ""].filter(Boolean).join(" ")}>
        <section aria-label="Candidats mis de côté" className="rl-list">
          <div className="rl-intro">
            <h1 className="t-title">À reprendre</h1>
            <p className="muted">Des candidats intéressés mais pas disponibles tout de suite. Ils reviennent à la date prévue.</p>
          </div>

          {active.length === 0 && (
            <div className="rl-empty">
              <p className="t-phrase rl-empty__title">Personne à reprendre pour l’instant.</p>
              <p className="muted">
                Les personnes qui répondent « Plus tard », ou mises de côté après un entretien, apparaissent ici avec leur date de reprise et leurs relances.
              </p>
            </div>
          )}

          {soon.length > 0 && (
            <>
              <h2 className="rl-k">Cette semaine · {soon.length}</h2>
              {soon.map((w) => (
                <RelationItem key={w.r.id} w={w} current={w.r.id === current?.r.id} label={soonLabel(w.r.resumeAt)} soon={dayDiff(w.r.resumeAt) <= 1} />
              ))}
            </>
          )}

          {later.length > 0 && (
            <>
              <h2 className="rl-k">Plus tard · {later.length}</h2>
              {later.map((w) => (
                <RelationItem key={w.r.id} w={w} current={w.r.id === current?.r.id} label={laterLabel(w.r.resumeAt)} />
              ))}
            </>
          )}

          {closed.length > 0 && <ClosedGroup rows={closed} currentId={current?.r.id} />}
        </section>

        {current ? (
          <RelationDetail key={current.r.id} row={current} />
        ) : (
          relationId && (
            <section className="rl-detail">
              <Link to="/a-reprendre" className="back-link rl-back">
                <IconBack /> À reprendre
              </Link>
              <p className="muted">Cette relation n’existe plus.</p>
            </section>
          )
        )}
      </main>
    </AppShell>
  );
}
