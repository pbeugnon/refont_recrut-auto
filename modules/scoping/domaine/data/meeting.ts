// Speedway · réunion de cadrage (01c préparer → 01d enregistrement → 01e fiche pré-remplie).
// Reference: .reference/speedway/dc/11-01c…, 12-01d…, 13-01e….
//
// A campaign started from a meeting keeps the state of its recording in `Campaign.meeting`. This
// file holds that state, the agenda (meetings found in Outlook, simulated), the guide of the eight
// topics of a good scoping and small time helpers. The scripted transcript of the demo meeting and
// the simulation of the recording live in src/lib/reunion/.

import { dayAt } from "../../../../packages/socle/domaine/data/seed";

export type MeetingStatus = "planned" | "live" | "paused" | "done";

/**
 * How the meeting is captured (01c): Speedway in the Teams call, the app on a phone on the table, an
 * imported recording, or « live »: a real meeting recorded by this computer's microphone and
 * transcribed as it goes (the test of 06/12, src/pages/speedway/ReunionDirect.tsx).
 */
export type MeetingMode = "teams" | "inPerson" | "import" | "live";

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
  /** Teams when absent. */
  mode?: MeetingMode;
  /** 01c « Programmer l’enregistrement »: when Speedway joins the meeting. */
  scheduledAt?: number;
  /** A real meeting recorded live (mode « live »): who is there, what was said, what was noted. */
  live?: LiveMeeting;
}

// ---------- A real meeting, recorded live (test) ----------

export interface LiveMeeting {
  title: string;
  client?: string;
  /** Without the recruiter (« me »), who is always there. */
  participants: MeetingPerson[];
  /** What was said, as Whisper wrote it (REC-212); the audio itself is never kept. */
  transcript: LiveLine[];
  /** What Speedway retained so far (server/reunion.ts), from the lines before `upTo`. */
  notes: LiveNotes;
}

export interface LiveLine {
  /** Second of the recording where the sentence starts. */
  at: number;
  /** A participant id, « me », or « ? » when nobody was picked as speaking. */
  who: string;
  text: string;
}

export interface LiveNote {
  key: string;
  label: string;
  value: string;
  /** Second of the sentence it comes from (« Réécouter »). */
  at: number;
}

export interface LiveNotes {
  headline?: string;
  facts: LiveNote[];
  covers: TopicId[];
  /** Contradictions or open points heard (« Point à clarifier »). */
  clarify: { text: string; ask?: string; at: number[] }[];
  /** Lines of the transcript already read for these notes. */
  upTo: number;
}

/** The meeting of a run: the agenda one, or the one typed in 01c for a live recording. */
export function meetingOf(run: MeetingRun | undefined): AgendaMeeting | undefined {
  if (!run) return undefined;
  if (run.live) {
    return {
      id: run.meetingId,
      title: run.live.title,
      campaignName: run.live.title,
      client: run.live.client?.trim() ?? "",
      start: run.startedAt ?? Date.now(),
      channel: "Sur place",
      participants: run.live.participants,
    };
  }
  return agendaMeeting(run.meetingId);
}

// ---------- Agenda (Outlook, simulated) ----------

export interface MeetingPerson {
  /** Speaker id in the transcript (src/lib/reunion/script.ts). */
  id: string;
  name: string;
  /** « DSI adjointe », « responsable data ». */
  role?: string;
  /** Organisation of a colleague (« Diametral »). */
  org?: string;
  /** The colleague is a member of the team (data/team.ts): « vous et Marc ». */
  memberId?: string;
  /** A participant of the client, asked for consent before anything is recorded. */
  external?: boolean;
  /** The client's lead: the fiche is sent to them for validation (01e). */
  lead?: boolean;
}

export interface AgendaMeeting {
  id: string;
  /** « Cadrage mission data · Caisse Rhodanienne ». */
  title: string;
  /** Name of the campaign started from this meeting (« Mission data · Caisse Rhodanienne »). */
  campaignName: string;
  client: string;
  start: number;
  durationMin?: number;
  /** « Microsoft Teams » on the first meeting of the mockup, « Teams » on the next one. */
  channel: string;
  /** « trouvée dans votre agenda Outlook ». */
  fromOutlook?: boolean;
  /** Without the recruiter, who is always there. */
  participants: MeetingPerson[];
  /**
   * 01c « Ce que l’on sait déjà du client » when the Speedway base does not answer, fact by fact
   * (a fact the base lacks is taken from here). Absent: a first scoping with this client.
   */
  known?: ClientFacts;
}

/** What the agency already knows about a client (01c), from the base or from the demo agenda. */
export interface ClientFacts {
  /** « banque régionale ». */
  sector?: string;
  /** Year: « client depuis 2023 ». */
  clientSince?: number;
  /** « 2 missions passées avec Diametral, dont une migration de reporting en 2025 ». */
  missions?: { count: number; highlight?: string; year?: number };
  /** « Dernier cadrage : mars 2026, avec Hélène Vasseur ». */
  lastScoping?: { at: number; with?: string };
}

/** The 10th of the month `months` months before `now`: dates of the demo stay true over time. */
function monthsAgo(months: number, now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth() - months, 10, 10, 0).getTime();
}

/** The meeting of the demo, scripted in src/lib/reunion/script.ts. */
export const DEMO_MEETING_ID = "cadrage-caisse-rhodanienne";
export const AZUR_MEETING_ID = "point-besoin-groupe-azur";

/** « Speedway · prise de notes »: the name under which Speedway joins the call. */
export const NOTE_TAKER = "Speedway · prise de notes";

const QUARTER = 15;

/** The next quarter hour after `now`, today (10 h 03 → 10 h 15). */
export function nextQuarterHour(now = Date.now()): number {
  const d = new Date(now);
  const minutes = d.getHours() * 60 + d.getMinutes() + 1;
  return dayAt(0, 0, Math.ceil(minutes / QUARTER) * QUARTER);
}

/** `n` working days after today (Saturday and Sunday skipped), at the given time. */
export function workingDaysFrom(n: number, hour: number, minute = 0, now = Date.now()): number {
  const day = new Date(now);
  let offset = 0;
  let left = n;
  while (left > 0) {
    offset += 1;
    const next = new Date(day);
    next.setDate(day.getDate() + offset);
    const weekday = next.getDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return dayAt(offset, hour, minute);
}

/** The meetings Speedway found in the recruiter's Outlook agenda (01c « Quelle réunion ? »). */
export function agenda(now = Date.now()): AgendaMeeting[] {
  const year = new Date(now).getFullYear();
  return [
    {
      id: DEMO_MEETING_ID,
      title: "Cadrage mission data · Caisse Rhodanienne",
      campaignName: "Mission data · Caisse Rhodanienne",
      client: "Caisse Rhodanienne",
      start: nextQuarterHour(now),
      durationMin: 45,
      channel: "Microsoft Teams",
      fromOutlook: true,
      participants: [
        { id: "hv", name: "Hélène Vasseur", role: "DSI adjointe", external: true, lead: true },
        { id: "tr", name: "Thomas Roux", role: "responsable data", external: true },
        { id: "md", name: "Marc Dupuis", org: "Diametral", memberId: "marc" },
      ],
      // The mockup, written on 24 November 2026: client since 2023, a mission in 2025, scoped in March.
      known: {
        sector: "banque régionale",
        clientSince: year - 3,
        missions: { count: 2, highlight: "une migration de reporting", year: year - 1 },
        lastScoping: { at: monthsAgo(9, now), with: "Hélène Vasseur" },
      },
    },
    {
      id: AZUR_MEETING_ID,
      title: "Point besoin · Groupe Azur",
      campaignName: "Besoin · Groupe Azur",
      client: "Groupe Azur",
      start: workingDaysFrom(2, 14, 30, now),
      channel: "Teams",
      participants: [],
    },
  ];
}

export function agendaMeeting(id: string | undefined, now = Date.now()): AgendaMeeting | undefined {
  return id ? agenda(now).find((m) => m.id === id) : undefined;
}

// ---------- Guide de cadrage (01c, 01d) ----------

export type TopicId = "mission" | "equipe" | "reussite" | "nonNegociable" | "budget" | "demarrage" | "envie" | "processus";

export interface GuideTopic {
  id: TopicId;
  /** As in the guide of 01c, and in 01d while the topic is not covered. */
  label: string;
  /** 01d once covered, when shorter (« Budget », « Démarrage, durée »). */
  doneLabel?: string;
  /** 01d « À poser : « … » » when it is the next topic to cover. */
  question: string;
}

/** « Les 8 sujets qui font un bon cadrage », in the order of the guide. */
export const GUIDE_TOPICS: GuideTopic[] = [
  { id: "mission", label: "La mission et ce qu’elle doit livrer", question: "Concrètement, qu’est-ce que la mission doit livrer ?" },
  { id: "equipe", label: "L’équipe en place et ce qui manque", question: "Qui travaille déjà sur le projet, et qu’est-ce qui vous manque ?" },
  { id: "reussite", label: "À quoi ressemble une réussite à 6 mois", question: "Dans six mois, qu’est-ce qui vous fera dire que c’était le bon choix ?" },
  { id: "nonNegociable", label: "Ce qui est non négociable", question: "Qu’est-ce qui est indispensable dans le parcours de la personne ?" },
  { id: "budget", label: "Budget : salaire ou taux journalier", doneLabel: "Budget", question: "Quel budget avez-vous prévu : un salaire, ou un taux journalier ?" },
  {
    id: "demarrage",
    label: "Démarrage, durée, rythme sur site",
    doneLabel: "Démarrage, durée",
    question: "Quand la personne doit-elle démarrer, pour combien de temps, et combien de jours sur site ?",
  },
  { id: "envie", label: "Ce qui donnera envie au candidat", question: "Qu’est-ce qui donnera envie à un très bon profil de vous rejoindre ?" },
  { id: "processus", label: "Le processus de sélection côté client", question: "Comment se passera la sélection de votre côté, et qui décidera ?" },
];

// ---------- Time ----------

/** « 24:18 » from seconds; hours are folded into minutes, as in a recording (« 42:00 »). */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Length of a recorded meeting, in whole minutes (01e « 42 min »). */
export function meetingMinutes(run: MeetingRun): number {
  return Math.max(1, Math.round(run.elapsed / 60));
}

/** Initials of a name (« Hélène Vasseur » → « HV »). */
export function initialsOf(name: string): string {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toLocaleUpperCase("fr") ?? "")
    .join("");
}
