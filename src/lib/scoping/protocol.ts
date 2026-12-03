import type { FieldKey, FieldValues } from "../../data/fields";
import type { Message } from "../../data/types";

/**
 * Events streamed by the scoping assistant during one exchange.
 * Order follows the mockup: fields first (they land in the portrait and in the recap
 * chips), then the reply text word by word. The portrait is therefore updated within
 * the same exchange, before the reply ends (REC-215).
 */
export type ScopingEvent =
  | { type: "title"; value: string }
  | { type: "field.extracting"; key: FieldKey }
  | { type: "field.understood"; key: FieldKey; value: string }
  | { type: "text.delta"; text: string }
  | { type: "done"; /** Topic the reply asked about (Groq only): the next exchange does not ask it again. */ topic?: string }
  | { type: "error"; message: string };

export interface ScopingRequest {
  /** The recruiter's new message, exactly as typed. */
  text: string;
  /** Fields already understood: the assistant never asks for them again (REC-214). */
  fields: FieldValues;
  title?: string;
  history: Message[];
}

/**
 * Anything that can answer a scoping message as a stream of events.
 * The POC ships a local mock; a real LLM transport (SSE from a server) plugs in here
 * without touching the UI.
 */
export interface ScopingTransport {
  send(request: ScopingRequest, signal: AbortSignal): AsyncIterable<ScopingEvent>;
}
