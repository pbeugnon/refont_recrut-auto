import { useCallback, useRef } from "react";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { newId, useStore } from "../../../../packages/socle/web/data/store";
import type { Campaign, Message, RefineSuggestion } from "../../../../packages/socle/domaine/data/types";
import type { FiltersResponse } from "../../domaine/base/types";
import { parseRefine, previewEffect } from "../../domaine/refine";
import { askAdvice, isAdviceQuestion, type AdviceTurn } from "../../domaine/refineAdvice";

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
    (text: string, filters?: FiltersResponse) => {
      const c = ref.current;
      if (!c || !text.trim()) return;
      const replyId = newId("r");
      // A question about the filters (« je n’ai pas assez de résultats ») is answered from the base.
      if (isAdviceQuestion(text)) {
        dispatch({ type: "refineAsk", campaignId: c.id, userId: newId("u"), replyId, text, mode: "advice" });
        const started = Date.now();
        const answer = filters
          ? askAdvice(c, text, filters, adviceHistory(c))
          : Promise.resolve({ text: "Je n’arrive pas à compter vos filtres dans la base pour l’instant. Réessayez dans un moment.", source: "local" as const });
        void answer.then(async (advice) => {
          // The dots stay a moment, as for a change, even when the numbers answer at once.
          await new Promise((r) => setTimeout(r, Math.max(0, 700 - (Date.now() - started))));
          dispatch({ type: "refineAdvised", campaignId: c.id, replyId, advice });
        });
        return;
      }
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

  /** « Préparer cette modification » under an answer: the suggested change, with its effect, waits for confirmation. */
  const propose = useCallback(
    (adviceId: string, suggestion: RefineSuggestion) => {
      const c = ref.current;
      if (!c) return;
      dispatch({ type: "refinePropose", campaignId: c.id, adviceId, replyId: newId("r"), change: suggestion.change, effect: previewEffect(c, suggestion.change, { opening: true }) });
    },
    [dispatch],
  );

  const cancel = useCallback(
    (replyId: string) => {
      const c = ref.current;
      if (c) dispatch({ type: "refineCancel", campaignId: c.id, replyId });
    },
    [dispatch],
  );

  const busy = !!campaign?.messages.some((m) => m.role === "assistant" && m.kind === "refine" && m.status === "reading");
  return { ask, apply, cancel, undo, propose, busy };
}

/** The questions about the filters asked so far, and the answers (for Groq to follow the thread). */
function adviceHistory(c: Campaign): AdviceTurn[] {
  const out: AdviceTurn[] = [];
  c.messages.forEach((m, i) => {
    const before = c.messages[i - 1];
    if (m.role === "assistant" && m.kind === "refine" && m.advice && before?.role === "user") {
      out.push({ role: "user", text: before.text }, { role: "assistant", text: m.advice.text });
    }
  });
  return out.slice(-6);
}
