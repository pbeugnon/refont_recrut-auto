import { useCallback, useEffect, useRef } from "react";
import type { FieldKey } from "../../data/fields";
import { newId, useStore } from "../../data/store";
import type { Campaign } from "../../data/types";
import { mockTransport } from "./mockTransport";

// Runs one exchange at a time and feeds every streamed event into the store as it arrives,
// so the thread and the portrait update together, mid-reply.

export function useScopingChat(campaign: Campaign | undefined) {
  const { dispatch } = useStore();
  const campaignRef = useRef(campaign);
  campaignRef.current = campaign;
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(
    async (replyId: string, text: string, focus?: FieldKey[]) => {
      const c = campaignRef.current;
      if (!c) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const stream = mockTransport.send(
          { text, fields: c.fields, title: c.title, history: c.messages, focus: focus ?? c.focusKeys },
          controller.signal,
        );
        for await (const event of stream) {
          dispatch({ type: "scopingEvent", campaignId: c.id, replyId, event });
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        dispatch({ type: "scopingEvent", campaignId: c.id, replyId, event: { type: "error", message: String(err) } });
      }
    },
    [dispatch],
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
