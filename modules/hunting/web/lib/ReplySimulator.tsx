import { useCallback, useEffect, useRef } from "react";
import { useStore } from "../../../../packages/socle/web/data/store";
import type { Candidate } from "../../../../packages/socle/domaine/data/types";
import { makeReply, readReply } from "../../domaine/replies";

// Simulates LinkedIn replies to messages sent during this session, then the assistant's
// reading (porte 1), which applies by itself. Replaced by real webhooks later.

const SESSION_START = Date.now();
const READING_MS = 1800;

export function useSimulateReply() {
  const { dispatch } = useStore();
  return useCallback(
    (campaignId: string, x: Candidate, seed = 0) => {
      const { text, intent } = makeReply(x, seed);
      dispatch({ type: "replyArrived", campaignId, candidateId: x.id, text });
      setTimeout(() => {
        const { reading, score } = readReply(x, text, intent);
        dispatch({ type: "readingDone", campaignId, candidateId: x.id, reading, score });
      }, READING_MS);
    },
    [dispatch],
  );
}

export function ReplySimulator() {
  const { campaigns } = useStore();
  const simulate = useSimulateReply();
  const ref = useRef(campaigns);
  ref.current = campaigns;

  useEffect(() => {
    const timer = setInterval(() => {
      for (const c of ref.current) {
        for (const x of c.candidates) {
          const sentAt = x.conversation?.sentAt ?? 0;
          if (x.status !== "sent" || sentAt < SESSION_START || Date.now() - sentAt < 20_000) continue;
          if (Math.random() < 0.12) simulate(c.id, x);
        }
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [simulate]);

  return null;
}
