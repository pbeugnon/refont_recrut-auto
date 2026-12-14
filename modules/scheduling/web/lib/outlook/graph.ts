import { accessToken } from "./auth";

// Microsoft Graph, called from the recruiter's browser with their own token (Calendars.ReadWrite):
// what is already in their calendar, and the interview event once the candidate has chosen.

const GRAPH = "https://graph.microsoft.com/v1.0";

export interface BusyRange {
  start: number;
  end: number;
}

export class OutlookExpired extends Error {
  constructor() {
    super("outlook-expire");
  }
}

async function graph(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await accessToken();
  if (!token) throw new OutlookExpired();
  const res = await fetch(`${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="UTC"', ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (res.status === 401) throw new OutlookExpired();
  if (!res.ok) throw new Error(`graph ${res.status}`);
  return res;
}

/** Graph returns UTC times without a zone (« 2026-12-15T09:00:00.0000000 ») when asked for UTC. */
const utc = (dateTime: string) => Date.parse(/z$|[+-]\d\d:\d\d$/i.test(dateTime) ? dateTime : `${dateTime}Z`);

/** Everything that makes the recruiter unavailable between `from` and `to` (free and cancelled events excluded). */
export async function busyBetween(from: number, to: number): Promise<BusyRange[]> {
  const q = new URLSearchParams({
    startDateTime: new Date(from).toISOString(),
    endDateTime: new Date(to).toISOString(),
    $select: "start,end,showAs,isCancelled",
    $top: "500",
  });
  const out: BusyRange[] = [];
  let next: string | undefined = `/me/calendarView?${q}`;
  for (let page = 0; next && page < 5; page++) {
    const data = (await (await graph(next)).json()) as {
      value: { start: { dateTime: string }; end: { dateTime: string }; showAs?: string; isCancelled?: boolean }[];
      "@odata.nextLink"?: string;
    };
    for (const e of data.value) {
      if (e.isCancelled || e.showAs === "free") continue;
      out.push({ start: utc(e.start.dateTime), end: utc(e.end.dateTime) });
    }
    next = data["@odata.nextLink"]?.replace(GRAPH, "");
  }
  return out;
}

export interface InterviewEvent {
  subject: string;
  start: number;
  minutes: number;
  /** HTML body: the candidate's link and the recruiter's screen. */
  body: string;
  /** The video room the candidate joins. */
  link: string;
}

/**
 * Creates the interview in the recruiter's calendar. No attendee is added in the POC: the
 * candidates are fictitious, Outlook would send them a real e-mail.
 */
export async function createInterviewEvent(e: InterviewEvent): Promise<string> {
  const res = await graph("/me/events", {
    method: "POST",
    body: JSON.stringify({
      subject: e.subject,
      body: { contentType: "HTML", content: e.body },
      start: { dateTime: new Date(e.start).toISOString().slice(0, 19), timeZone: "UTC" },
      end: { dateTime: new Date(e.start + e.minutes * 60_000).toISOString().slice(0, 19), timeZone: "UTC" },
      location: { displayName: "Visio Speedway", locationUri: e.link },
      showAs: "busy",
      isReminderOn: true,
      reminderMinutesBeforeStart: 10,
    }),
  });
  const data = (await res.json()) as { webLink?: string };
  return data.webLink ?? "";
}
