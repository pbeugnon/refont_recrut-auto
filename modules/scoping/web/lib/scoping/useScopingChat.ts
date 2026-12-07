import { useCallback, useEffect, useRef } from "react";
import type { FieldKey } from "../../../../../packages/socle/domaine/data/fields";
import { newId, useStore } from "../../../../../packages/socle/web/data/store";
import { dropOwnQuestion, keepOwnQuestion } from "../../../domaine/data/myQuestions";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { groqTransport } from "../../../domaine/scoping/groqTransport";
import type { ScopingEvent } from "../../../domaine/scoping/protocol";

// Runs one exchange at a time and feeds every streamed event into the store as it arrives,
// so the thread and the portrait update together, mid-reply.

/**
 * The exchange each reply is being written by. A reply taken over by another screen (the voice
 * version retries the exchange the written one left) belongs to the new exchange: the old one,
 * aborted, must not mark it as failed.
 */
const running = new Map<string, AbortController>();

export function useScopingChat(campaign: Campaign | undefined, options?: { voice?: boolean }) {
  const { dispatch } = useStore();
  const campaignRef = useRef(campaign);
  campaignRef.current = campaign;
  const voice = !!options?.voice;
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(
    async (replyId: string, text: string, focus?: FieldKey[]) => {
      const c = campaignRef.current;
      if (!c) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      running.set(replyId, controller);
      const emit = (event: ScopingEvent) => dispatch({ type: "scopingEvent", campaignId: c.id, replyId, event });
      let ended = false;
      try {
        const stream = groqTransport.send(
          { text, fields: c.fields, title: c.title, history: c.messages, focus: focus ?? c.focusKeys, need: c.need, voice },
          controller.signal,
        );
        for await (const event of stream) {
          if (controller.signal.aborted) break;
          // The recruiter's own questions live with the recruiter, not with this campaign.
          if (event.type === "own.keep") {
            keepOwnQuestion(event.question);
            continue;
          }
          if (event.type === "own.drop") {
            dropOwnQuestion(event.ask);
            continue;
          }
          emit(event);
          if (event.type === "done" || event.type === "error") ended = true;
        }
        // A stream that stops without a word of the end (connection cut): a reply to retry.
        if (!ended && !controller.signal.aborted) {
          ended = true;
          emit({ type: "error", message: "Réponse incomplète" });
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError" && !controller.signal.aborted) {
          ended = true;
          emit({ type: "error", message: String(err) });
        }
      } finally {
        if (running.get(replyId) === controller) {
          running.delete(replyId);
          // Stopped before its end (screen left, another exchange started): a reply to retry, not dots that never end.
          if (!ended) emit({ type: "error", message: "interrompu" });
        }
      }
    },
    [dispatch, voice],
  );

  const send = useCallback(
    (text: string) => {
      const c = campaignRef.current;
      if (!c || !text.trim()) return;
      const userId = newId("u");
      const replyId = newId("a");
      dispatch({ type: "userMessage", campaignId: c.id, userId, replyId, text });
      void run(replyId, text);
    },
    [dispatch, run],
  );

  const retry = useCallback(
    (replyId: string, text: string) => {
      const c = campaignRef.current;
      if (!c) return;
      dispatch({ type: "retry", campaignId: c.id, replyId });
      void run(replyId, text);
    },
    [dispatch, run],
  );

  const askFields = useCallback(
    (keys: FieldKey[]) => {
      const c = campaignRef.current;
      if (!c || keys.length === 0) return;
      const replyId = newId("a");
      dispatch({ type: "askFields", campaignId: c.id, replyId, keys });
      void run(replyId, "", keys);
    },
    [dispatch, run],
  );

  const busy = campaign?.messages.some(
    (m) => m.role === "assistant" && m.kind === "reply" && (m.status === "reading" || m.status === "streaming"),
  );

  return { send, retry, askFields, busy: !!busy };
}
