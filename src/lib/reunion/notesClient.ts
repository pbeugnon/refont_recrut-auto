import type { LiveMeeting } from "../../data/meeting";
import { mergeNotes, type NotesPatch } from "./liveNotes";

// The page side of /api/reunion/notes (server/reunion.ts): 01d asks during the meeting, 01e can read a
// whole transcript again when the fiche stayed empty (quota of the free Groq tier, network).

/** Sentences sent in one ask (the server keeps 40). */
const CHUNK = 40;

export type NotesAnswer = { notes: NotesPatch } | { quota: number } | { failed: true };

/** The notes of transcript[from, upTo), with the 4 sentences before for context. */
export async function requestNotes(live: LiveMeeting, from: number, upTo: number, signal?: AbortSignal): Promise<NotesAnswer> {
  try {
    const res = await fetch("/api/reunion/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        title: live.title,
        client: live.client,
        participants: live.participants,
        notes: live.notes,
        before: live.transcript.slice(Math.max(0, from - 4), from),
        lines: live.transcript.slice(from, upTo),
      }),
    });
    if (res.status === 429) {
      const body = (await res.json().catch(() => ({}))) as { retryAfter?: number };
      return { quota: Math.max(5, Number(body.retryAfter) || 60) };
    }
    if (!res.ok) return { failed: true };
    return (await res.json()) as { notes: NotesPatch };
  } catch {
    return { failed: true };
  }
}

/**
 * Reads what the notes have not read yet, 40 sentences at a time. Stops at the first refusal: what was
 * read is kept (`live`), `quota` says how long the models rest.
 */
export async function readRest(live: LiveMeeting, signal?: AbortSignal): Promise<{ live: LiveMeeting; quota?: number; failed?: boolean }> {
  let current = live;
  while (current.notes.upTo < current.transcript.length) {
    const from = current.notes.upTo;
    const upTo = Math.min(current.transcript.length, from + CHUNK);
    const answer = await requestNotes(current, from, upTo, signal);
    if ("quota" in answer) return { live: current, quota: answer.quota };
    if ("failed" in answer) return { live: current, failed: true };
    current = { ...current, notes: mergeNotes(current.notes, answer.notes, upTo) };
  }
  return { live: current };
}

/** « dans 4 min », « dans 40 s ». */
export function inAbout(seconds: number): string {
  return seconds >= 90 ? `dans ${Math.ceil(seconds / 60)} min` : `dans ${Math.max(5, Math.round(seconds / 5) * 5)} s`;
}
