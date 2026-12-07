import type { ReactNode } from "react";
import type { Interview } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { splitSummary } from "../../../../../packages/socle/domaine/beta/format";
import { IconError } from "../../../../../packages/socle/web/composants/Icons";

// The assistant's report (09 recruiter view, 09b interviewer view): written from the
// transcript, criterion by criterion. Brick = produced by the assistant.

interface Props {
  interview: Interview;
  variant: "recruiter" | "interviewer";
  /** Criteria already written while the report is being written. */
  revealed: number;
  onJump?: (at: string) => void;
  onRetry?: () => void;
  onFromNotes?: () => void;
  /** POC only: simulates a failed transcription while the report is being written. */
  onDemoFail?: () => void;
  footer?: ReactNode;
}

export function Summary({ text, emphasis }: { text: string; emphasis?: string }) {
  const { before, bold, after } = splitSummary(text, emphasis);
  return (
    <p className="bt-report__summary">
      {before}
      <b>{bold}</b>
      {after}
    </p>
  );
}

export function ReportCard({ interview, variant, revealed, onJump, onRetry, onFromNotes, onDemoFail, footer }: Props) {
  const report = interview.report;
  const minutes = interview.durationMin ?? interview.minutes;

  if (!report) {
    return (
      <div className="bt-report">
        <p className="muted" style={{ margin: 0 }}>
          Le compte rendu sera rédigé à la fin de l’entretien.
        </p>
      </div>
    );
  }

  if (report.status === "failed") {
    return (
      <div className="bt-report bt-report--plain" role="alert">
        <div className="bt-err">
          <IconError />
          <span className="bt-state__title">La transcription n’a pas pu être produite.</span>
        </div>
        {variant === "recruiter" ? (
          <>
            <span className="t-note muted">L’enregistrement est conservé, vos notes aussi.</span>
            <div className="bt-actions">
              {onRetry && (
                <button className="btn btn--primary btn--small" onClick={onRetry}>
                  Relancer la transcription
                </button>
              )}
              {onFromNotes && (
                <button className="btn btn--secondary btn--small" onClick={onFromNotes}>
                  Rédiger à partir de mes notes
                </button>
              )}
            </div>
          </>
        ) : (
          <span className="t-note muted">Le compte rendu n’est pas disponible pour l’instant. Vous pouvez décider sans attendre.</span>
        )}
        {footer}
      </div>
    );
  }

  if (report.status === "writing") {
    return (
      <div className="bt-report" role="status" aria-live="polite" aria-busy="true">
        <div className="bt-report__kicker">
          <span aria-hidden="true" className="avatar-r avatar-r--28">
            r
          </span>
          <span className="bt-state__title">Je rédige le compte rendu.</span>
        </div>
        <span className="t-note muted">
          {report.source === "notes" ? "À partir de vos notes · environ 1 minute" : `${minutes} minutes de transcription · environ 2 minutes`}
        </span>
        <div className="bt-report__rows">
          {report.items.map((it, k) =>
            k < revealed ? (
              <Row key={k} item={it} variant={variant} onJump={onJump} />
            ) : (
              <div key={k} className="bt-report__pending">
                <span className="bt-report__pending-label">{it.label}</span>
                <span className="skeleton bt-skeleton" style={{ width: `${55 + ((k * 17) % 35)}%` }} />
              </div>
            ),
          )}
        </div>
        {onDemoFail && (
          <button className="link-btn link-btn--muted bt-demo" onClick={onDemoFail}>
            Démo : simuler un échec de la transcription
          </button>
        )}
      </div>
    );
  }

  const kicker =
    variant === "interviewer"
      ? "COMPTE RENDU DE L’ASSISTANT"
      : report.source === "notes"
        ? "COMPTE RENDU RÉDIGÉ À PARTIR DE VOS NOTES"
        : "COMPTE RENDU RÉDIGÉ À PARTIR DE LA TRANSCRIPTION";
  return (
    <div className="bt-report">
      <div className="bt-report__kicker">
        <span aria-hidden="true" className="avatar-r avatar-r--28">
          r
        </span>
        <span className="kicker">{kicker}</span>
      </div>
      <Summary text={report.summary} emphasis={report.emphasis} />
      {report.items.length > 0 && (
        <div className="bt-report__rows">
          {report.items.map((it, k) => (
            <Row key={k} item={it} variant={variant} onJump={onJump} />
          ))}
        </div>
      )}
      {footer}
    </div>
  );
}

function Row({ item, variant, onJump }: { item: NonNullable<Interview["report"]>["items"][number]; variant: Props["variant"]; onJump?: (at: string) => void }) {
  if (variant === "interviewer") {
    return (
      <div className="bt-report__row bt-report__row--compact">
        <b>{item.label}</b>
        <span>
          {item.text.replace(/\.$/, "")}
          {item.verdict === "Correspond en partie" ? ` · ${item.verdict.toLowerCase()}` : ""}
        </span>
      </div>
    );
  }
  return (
    <div className="bt-report__row">
      <b>{item.label}</b>
      <span className="bt-report__cell">
        <span>
          {item.text}{" "}
          {item.at &&
            (onJump ? (
              <button className="bt-ts" onClick={() => onJump(item.at!)} aria-label={`Lire le passage à ${item.at} dans la transcription`}>
                {item.at}
              </button>
            ) : (
              <span className="bt-ts bt-ts--static">{item.at}</span>
            ))}
        </span>
        {item.verdict && <span className="bt-report__verdict">{item.verdict}</span>}
      </span>
    </div>
  );
}
