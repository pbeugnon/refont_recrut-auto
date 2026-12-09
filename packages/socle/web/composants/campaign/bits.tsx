import { CANDIDATE_STATUS_LABEL, SCORE_LABEL, SCORE_LONG_LABEL } from "../../../domaine/data/campaign";
import type { Candidate, Score } from "../../../domaine/data/types";
import { initials } from "../../../../../modules/scoring/domaine/candidates";

// Statuses are always written in words, never colour alone (Système · Statuts).

export function CandidateStatusPill({ x, short }: { x: Candidate; short?: boolean }) {
  if (x.score === "C") return <span className="pill pill--c">{SCORE_LABEL.C}</span>;
  const label = short && x.status === "sent" ? "Envoyé" : CANDIDATE_STATUS_LABEL[x.status];
  return <span className={`pill pill--${x.status}`}>{label}</span>;
}

export function ScorePill({ score, long }: { score: Score; long?: boolean }) {
  return <span className={`pill pill--score-${score}`}>{long ? SCORE_LONG_LABEL[score] : SCORE_LABEL[score]}</span>;
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span className="cand-avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: size >= 64 ? 26 : 12 }}>
      {initials(name)}
    </span>
  );
}

export function NewTag() {
  return <span className="pill pill--new">Nouveau</span>;
}
