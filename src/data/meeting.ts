// Speedway · réunion de cadrage (01c préparer → 01d enregistrement → 01e fiche pré-remplie).
// Reference: .reference/speedway/dc/11-01c…, 12-01d…, 13-01e….
//
// A campaign started from a meeting keeps the state of its recording in `Campaign.meeting`. The
// agenda (meetings found in Outlook), the scripted transcript and the simulation live in this file.

export type MeetingStatus = "planned" | "live" | "paused" | "done";

export interface MeetingRun {
  /** The agenda meeting being recorded. */
  meetingId: string;
  status: MeetingStatus;
  /** Position of the recording, in seconds (« 24:18 »). */
  elapsed: number;
  startedAt?: number;
  endedAt?: number;
  /** When the external participants accepted the recording (01d banner). */
  consentAt?: number;
  /** 01e « Envoyer la fiche à … pour validation ». */
  sentForValidationAt?: number;
}
