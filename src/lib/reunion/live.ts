import { GUIDE_TOPICS, type GuideTopic, type TopicId } from "../../data/meeting";
import { shownAt, type ScriptLine, type SpeakerId } from "./script";

// Speedway 01d · what the screen shows at a given second of the recording: the sentences already
// said, who is speaking, the rows of the live fiche, the guide and the point to clarify. Pure: the
// same second always gives the same screen, so a reload resumes exactly where it was.

export interface LiveFact {
  key: string;
  label: string;
  value: string;
  /** Second to listen again (the sentence that first wrote the row). */
  at: number;
  /** Second where the row was last written: the latest one is highlighted (« à l’instant »). */
  writtenAt: number;
}

export type TopicState = "done" | "next" | "todo";

export interface LiveTopic extends GuideTopic {
  state: TopicState;
}

export interface LiveState {
  /** Sentences finished, in order. */
  lines: ScriptLine[];
  /** Who speaks right now: the latest sentence started, less than a recorded minute ago. */
  speaker?: SpeakerId;
  headline?: string;
  facts: LiveFact[];
  /** The latest row written. */
  freshKey?: string;
  /** The latest marked sentence: highlighted in the transcript. */
  latestMarked?: ScriptLine;
  /** The guide as 01d shows it: covered topics, then the next one with its question, then the others. */
  topics: LiveTopic[];
  covered: number;
  /** « Point à clarifier avant la fin ». */
  conflict: boolean;
}

/** A speaker keeps the « parle » label this long after starting a sentence (recorded seconds). */
const SPEAKING_FOR = 60;

export function liveState(script: ScriptLine[], elapsed: number): LiveState {
  const lines = script.filter((l) => shownAt(l) <= elapsed);
  const latestStarted = script.filter((l) => l.at <= elapsed).at(-1);
  const facts = new Map<string, LiveFact>();
  const covered = new Set<TopicId>();
  let headline: string | undefined;
  let freshKey: string | undefined;
  let latestMarked: ScriptLine | undefined;
  let conflict = false;

  for (const line of lines) {
    const written = shownAt(line);
    for (const f of line.facts ?? []) {
      const known = facts.get(f.key);
      facts.set(f.key, { key: f.key, label: f.label, value: f.value, at: known?.at ?? f.at ?? line.at, writtenAt: written });
      freshKey = f.key;
    }
    if (line.headline) headline = line.headline;
    for (const t of line.covers ?? []) covered.add(t);
    if (line.tag) latestMarked = line;
    if (line.conflict) conflict = true;
  }

  // Rows keep the order in which they first appeared; Map preserves insertion order.
  const done = GUIDE_TOPICS.filter((t) => covered.has(t.id));
  const left = GUIDE_TOPICS.filter((t) => !covered.has(t.id));
  const topics: LiveTopic[] = [
    ...done.map((t) => ({ ...t, state: "done" as const })),
    ...left.map((t, i) => ({ ...t, state: i === 0 ? ("next" as const) : ("todo" as const) })),
  ];

  return {
    lines,
    speaker: latestStarted && elapsed - latestStarted.at < SPEAKING_FOR ? latestStarted.who : undefined,
    headline,
    facts: [...facts.values()],
    freshKey,
    latestMarked,
    topics,
    covered: done.length,
    conflict,
  };
}

/** The guide before the meeting (01c, and 01d while the recording is only planned). */
export function plainTopics(): LiveTopic[] {
  return GUIDE_TOPICS.map((t) => ({ ...t, state: "todo" as const }));
}
