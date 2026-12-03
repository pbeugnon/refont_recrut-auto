import { useCallback, useRef } from "react";
import { useToast } from "../components/Toast";
import { newId, useStore } from "../data/store";
import type { Campaign, Message } from "../data/types";
import { parseRefine, previewEffect } from "./refine";

type Refine = Extract<Message, { kind: "refine" }>;

/** The proposal waiting for « Mettre à jour la recherche », if any. */
export function pendingRefine(c: Campaign | undefined): Refine | undefined {
  return c?.messages.find((m): m is Refine => m.role === "assistant" && m.kind === "refine" && m.status === "pending");
}

// Same thread and same rules as the scoping conversation (REC-212, REC-214): the request is
// read, one change is proposed with its effect, nothing applies before the recruiter confirms.
export function useRefine(campaign: Campaign | undefined) {
  const { dispatch } = useStore();
  const toast = useToast();
  const ref = useRef(campaign);
  ref.current = campaign;

  const ask = useCallback(
    (text: string) => {
      const c = ref.current;
      if (!c || !text.trim()) return;
      const replyId = newId("r");
      dispatch({ type: "refineAsk", campaignId: c.id, userId: newId("u"), replyId, text });
      setTimeout(() => {
        const change = parseRefine(text, c);
        const effect = change ? previewEffect(c, change) : undefined;
        dispatch({ type: "refineResult", campaignId: c.id, replyId, change, effect });
      }, 1100);
    },
    [dispatch],
  );

  const apply = useCallback(
    (replyId: string) => {
      const c = ref.current;
      if (!c) return;
      const msg = c.messages.find((m): m is Refine => m.id === replyId && m.role === "assistant" && m.kind === "refine");
      dispatch({ type: "refineApply", campaignId: c.id, replyId });
      const arrived = msg?.effect?.arrivals.length ?? 0;
      toast({
        text: `Recherche mise à jour : ${arrived} A Player${arrived > 1 ? "s" : ""} ${arrived > 1 ? "arrivent" : "arrive"}.`,
        action: { label: "Annuler", onClick: () => dispatch({ type: "refineUndo", campaignId: c.id }) },
      });
    },
    [dispatch, toast],
  );

  const undo = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    dispatch({ type: "refineUndo", campaignId: c.id });
    toast({ text: "Modification annulée : le portrait revient à la version précédente." });
  }, [dispatch, toast]);

  const cancel = useCallback(
    (replyId: string) => {
      const c = ref.current;
      if (c) dispatch({ type: "refineCancel", campaignId: c.id, replyId });
    },
    [dispatch],
  );

  const busy = !!campaign?.messages.some((m) => m.role === "assistant" && m.kind === "refine" && m.status === "reading");
  return { ask, apply, cancel, undo, busy };
}
