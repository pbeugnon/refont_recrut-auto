import { useMemo } from "react";
import { agendaMeeting, type AgendaMeeting, type MeetingMode, type MeetingRun } from "../../data/meeting";
import { newId, useStore } from "../../data/store";
import type { Campaign } from "../../data/types";
import { meetingNeed, startNeed } from "./need";
import { DEMO_DURATION, scriptFor } from "./script";

// Speedway 01c → 01e · what the meeting screens change in the store. `campaignPatch` replaces the
// whole `meeting` object: every change spreads the meeting of the campaign as last rendered.

const MIN = 60_000;

export function useMeetingActions() {
  const { dispatch } = useStore();
  // The same functions on every render (they only use dispatch): effects can depend on them.
  return useMemo(() => meetingActions(dispatch), [dispatch]);
}

function meetingActions(dispatch: ReturnType<typeof useStore>["dispatch"]) {
  /** A campaign started from a meeting of the agenda (01c), with its recording in the given state. */
  const create = (meeting: AgendaMeeting, run: Omit<MeetingRun, "meetingId">, filled = false): string => {
    const id = newId("c");
    dispatch({ type: "create", id, title: meeting.campaignName, need: filled ? meetingNeed(meeting) : startNeed(meeting) });
    dispatch({ type: "campaignPatch", campaignId: id, patch: { meeting: { meetingId: meeting.id, ...run } } });
    return id;
  };

  /** 01c « Programmer l’enregistrement »: Speedway joins at the start of the meeting. */
  const schedule = (meeting: AgendaMeeting): string => create(meeting, { status: "planned", elapsed: 0, scheduledAt: meeting.start, mode: "teams" });

  /** 01c « Démarrer maintenant » (Teams, or the phone on the table): the externals accept at once in the demo. */
  const startNow = (meeting: AgendaMeeting, mode: MeetingMode): string => {
    const now = Date.now();
    return create(meeting, { status: "live", elapsed: 0, startedAt: now, consentAt: now, mode });
  };

  /** 01c « Réunion déjà passée »: the imported recording is the whole meeting; the fiche is ready. */
  const importPast = (meeting: AgendaMeeting): string => {
    const now = Date.now();
    const startedAt = now - Math.round(DEMO_DURATION / 60) * MIN;
    return create(meeting, { status: "done", elapsed: DEMO_DURATION, startedAt, consentAt: startedAt, endedAt: now, mode: "import" }, true);
  };

  /** Changes the recording of a campaign (the rest of `meeting` is kept). */
  const patchMeeting = (campaign: Campaign, patch: Partial<MeetingRun>) => {
    if (!campaign.meeting) return;
    dispatch({ type: "campaignPatch", campaignId: campaign.id, patch: { meeting: { ...campaign.meeting, ...patch } } });
  };

  /** 01d, a programmed meeting: « Démarrer maintenant ». */
  const begin = (campaign: Campaign) => {
    const now = Date.now();
    patchMeeting(campaign, { status: "live", elapsed: 0, startedAt: now, consentAt: now });
  };

  /** Writes the need the recorded meeting gives (the whole script); false when the demo has no script for it. */
  const fillNeed = (campaign: Campaign): boolean => {
    const meeting = agendaMeeting(campaign.meeting?.meetingId);
    if (!meeting || !scriptFor(meeting.id)) return false;
    dispatch({ type: "needPatch", campaignId: campaign.id, patch: meetingNeed(meeting) });
    return true;
  };

  /** 01d « Terminer et préparer la fiche »: the script is complete, the need is written, the meeting is over. */
  const finish = (campaign: Campaign) => {
    if (!campaign.meeting) return;
    fillNeed(campaign);
    patchMeeting(campaign, { status: "done", elapsed: DEMO_DURATION, endedAt: Date.now() });
  };

  /** 01e « Envoyer la fiche à … pour validation ». */
  const sendForValidation = (campaign: Campaign) => patchMeeting(campaign, { sentForValidationAt: Date.now() });

  return { schedule, startNow, importPast, patchMeeting, begin, fillNeed, finish, sendForValidation };
}
