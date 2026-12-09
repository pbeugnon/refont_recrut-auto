import type { FieldKey, FieldValues } from "../../../../packages/socle/domaine/data/fields";
import type { ExperienceRange, Need, NeedLine, TargetProfile } from "../data/need";
import type { Message } from "../../../../packages/socle/domaine/data/types";
import type { OwnQuestion } from "../data/myQuestions";
import type { MessageReading } from "./need/converse";

/**
 * Events streamed by the scoping assistant during one exchange.
 * Order follows the mockup: what was understood first (it lands in the fiche on the right),
 * then the reply text word by word, then the one-click answers. The fiche is therefore
 * updated within the same exchange, before the reply ends (REC-215).
 *
 * Speedway (01 « Le besoin challengé »): the assistant fills a mission need (`need.*`) and
 * challenges it; the legacy `field.*` events still feed the 11-field fiche used after launch.
 */
export type ScopingEvent =
  | { type: "title"; value: string }
  | { type: "field.extracting"; key: FieldKey }
  | { type: "field.understood"; key: FieldKey; value: string }
  /** Short campaign name (« Mission migration cloud »). */
  | { type: "need.name"; value: string }
  /** « Le besoin, tel que je le comprends » headline. */
  | { type: "need.headline"; value: string }
  /** A line of « La mission » or « Conditions », inserted or replaced by key. */
  | { type: "need.line"; line: NeedLine }
  /** The ranked target profiles. Ids already known keep the recruiter's checkbox. */
  | { type: "need.targets"; targets: TargetProfile[] }
  /** Experience range proposed by the assistant (ignored once the recruiter moved a handle). */
  | { type: "need.experience"; range: ExperienceRange }
  /** Anything else of the need (tasks, evolution, common points, budget…), merged. */
  | { type: "need.patch"; patch: Partial<Omit<Need, "lines" | "targets">> }
  /** The reply is a « Je challenge le besoin » card. */
  | { type: "challenge" }
  /** One-click answers offered under the reply. */
  | { type: "choices"; choices: string[] }
  /** How the recruiter's message was read (Speedway 01, need/converse.ts): kept on that message. */
  | { type: "reading"; reading: MessageReading }
  | { type: "text.delta"; text: string }
  | {
      type: "done";
      /** Topic the reply asked about (Groq only): the next exchange does not ask it again. */
      topic?: string;
      /** The planner's reply when the one written was reworded: what the planner reads back. */
      canon?: string;
    }
  | { type: "error"; message: string }
  /** The recruiter keeps a question for their next briefs, or drops one (data/myQuestions.ts). */
  | { type: "own.keep"; question: OwnQuestion }
  | { type: "own.drop"; ask: string };

export interface ScopingRequest {
  /** The recruiter's new message, exactly as typed. */
  text: string;
  /** Fields already understood: the assistant never asks for them again (REC-214). */
  fields: FieldValues;
  title?: string;
  history: Message[];
  /** Speedway: the need understood so far (01). */
  need?: Need;
  /** The reply will be said aloud (the voice version of 01): shorter, nothing to read. */
  voice?: boolean;
}

/**
 * Anything that can answer a scoping message as a stream of events.
 * The POC ships a local mock; a real LLM transport (SSE from a server) plugs in here
 * without touching the UI.
 */
export interface ScopingTransport {
  send(request: ScopingRequest, signal: AbortSignal): AsyncIterable<ScopingEvent>;
}
