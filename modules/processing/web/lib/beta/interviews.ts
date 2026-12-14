import { useCallback, useEffect, useState } from "react";
import { firstName } from "../../../../../packages/socle/domaine/data/campaign";
import { interviewsOf, usePipeline, type PipelineState } from "../../../../../packages/socle/web/data/pipeline";
import { defaultSteps } from "../../../../farming/contrat";
import type { Interview, InterviewDecision, InterviewReport, SlotProposal } from "../../../../../packages/socle/domaine/data/pipeline/types";
import { DAY } from "../../../../../packages/socle/domaine/data/seed";
import { useStore } from "../../../../../packages/socle/web/data/store";
import { member, type TeamMember } from "../../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../../packages/socle/domaine/data/types";
import { generateQuestions } from "../../../domaine/beta/questions";
import { newRoomName } from "../../../domaine/visio/salle";
import { RECRUITER_ID } from "../../../../scheduling/contrat";

// Shared data access and actions for the interview screens (07 → 09b).

export interface InterviewContext {
  interview?: Interview;
  campaign?: Campaign;
  candidate?: Candidate;
  interviewer?: TeamMember;
  /** Every interview of this candidate, interview 1 first. */
  all: Interview[];
  /** Interviews before this one. */
  previous: Interview[];
}

export function useInterviewContext(interviewId: string | undefined): InterviewContext {
  const { pipeline } = usePipeline();
  const { campaigns } = useStore();
  const interview = pipeline.interviews.find((i) => i.id === interviewId);
  if (!interview) return { all: [], previous: [] };
  const campaign = campaigns.find((c) => c.id === interview.campaignId);
  const candidate = campaign?.candidates.find((x) => x.id === interview.candidateId);
  const all = interviewsOf(pipeline, interview.candidateId);
  return { interview, campaign, candidate, interviewer: member(interview.interviewerId), all, previous: all.filter((i) => i.n < interview.n) };
}

/** Number of the interview to organise for this candidate (1 to 3). */
export function nextInterviewNumber(pipeline: PipelineState, candidateId: string): 1 | 2 | 3 {
  const done = interviewsOf(pipeline, candidateId).filter((i) => i.status === "done" && i.decision?.kind === "next");
  const last = done[done.length - 1];
  return (last ? Math.min(3, last.n + 1) : 1) as 1 | 2 | 3;
}

/** The interview created when the candidate picks one of the proposed slots. */
export function interviewFromProposal(pipeline: PipelineState, p: SlotProposal, chosen: number, c: Campaign, x: Candidate): Interview {
  const previous = interviewsOf(pipeline, x.id).filter((i) => i.n < p.n);
  let id = `int-${x.id}-${p.n}`;
  if (pipeline.interviews.some((i) => i.id === id)) id = `${id}-${Date.now().toString(36)}`;
  return {
    id,
    campaignId: c.id,
    candidateId: x.id,
    n: p.n,
    interviewerId: p.participantIds.find((pid) => pid !== RECRUITER_ID) ?? RECRUITER_ID,
    start: chosen,
    minutes: p.minutes,
    status: "confirmed",
    questions: generateQuestions(c, x, p.n, previous),
    notes: "",
    transcript: [],
    // The video room exists from the booking: its link goes in the Outlook event (07).
    salle: newRoomName(id),
  };
}

function inMonths(months: number): number {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

function isoIn(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

/** The interviewer's decision at porte 2 (09b), with what follows from it. */
export function useDecide() {
  const { dispatchPipeline } = usePipeline();
  const { campaigns } = useStore();
  return useCallback(
    (i: Interview, kind: InterviewDecision, by: string, opinion: string) => {
      dispatchPipeline({ type: "interviewDecide", id: i.id, kind, by, opinion });
      const c = campaigns.find((y) => y.id === i.campaignId);
      const x = c?.candidates.find((y) => y.id === i.candidateId);
      if (!c || !x) return;
      if (kind === "aside") {
        const resumeAt = inMonths(3);
        dispatchPipeline({
          type: "relationCreate",
          relation: {
            id: `rel-${x.id}-${Date.now().toString(36)}`,
            campaignId: c.id,
            candidateId: x.id,
            since: Date.now(),
            resumeAt,
            origin: `retour après l’entretien ${i.n}`,
            steps: defaultSteps(firstName(x.name), resumeAt, c.title ?? "", c.fields.location ?? ""),
            status: "active",
          },
        });
      }
      if (kind === "offer") {
        dispatchPipeline({
          type: "offerCreate",
          offer: {
            id: `off-${x.id}`,
            campaignId: c.id,
            candidateId: x.id,
            status: "draft",
            conditions: { poste: c.title ?? "", contrat: c.fields.contract ?? "CDI", lieu: c.fields.location ?? "", deadline: isoIn(7) },
            validatorId: i.interviewerId,
            history: [{ at: Date.now(), label: "Offre en rédaction" }],
          },
        });
      }
    },
    [campaigns, dispatchPipeline],
  );
}

/** How long the assistant takes to write a report in the demo. */
export const REPORT_WRITING_MS = 8000;

/**
 * Finishes a report being written (« writing » → « ready ») a few seconds after it started,
 * whichever screen is open. Returns how many criteria are already written, for the progressive display.
 */
export function useReportWriter(interview: Interview | undefined): number {
  const { dispatchPipeline } = usePipeline();
  const report = interview?.report;
  const writing = report?.status === "writing";
  const startedAt = report?.startedAt ?? 0;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!interview || !report || !writing) return;
    const ready: InterviewReport = { ...report, status: "ready" };
    const id = interview.id;
    const tick = setInterval(() => setNow(Date.now()), 400);
    const done = setTimeout(() => dispatchPipeline({ type: "interviewUpdate", id, patch: { report: ready } }), Math.max(0, startedAt + REPORT_WRITING_MS - Date.now()));
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
    // The report is only replaced by this effect while it is being written.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interview?.id, writing, startedAt, dispatchPipeline]);

  if (!report || !writing) return report?.items.length ?? 0;
  const step = REPORT_WRITING_MS / (report.items.length + 1);
  return Math.max(0, Math.min(report.items.length, Math.floor((now - startedAt) / step)));
}
