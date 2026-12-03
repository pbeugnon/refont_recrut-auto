import { getSettings } from "../../data/settings";
import { mockTransport, type MockRequest } from "./mockTransport";
import type { ScopingEvent, ScopingTransport } from "./protocol";

// The scoping assistant backed by Groq (server/scoping.ts, behind the Vite dev server).
// Same events as the mock, in SSE. Falls back to the mock when the server has no key or cannot
// be reached before the first event, so the demo never breaks. The demo triggers (« #erreur »)
// and the questions asked from the launch screen (02, no text to read) stay on the mock.

let groqAvailable: boolean | undefined;
/** Lost on reload: the server then reads the history instead. */
const askedTopics = new Map<string, string[]>();

/** Turns the thread into the short history the model reads. */
function historyOf(request: MockRequest): { role: "user" | "assistant"; text: string }[] {
  return request.history.flatMap((m): { role: "user" | "assistant"; text: string }[] => {
    if (m.role === "user") return [{ role: "user", text: m.text }];
    if (m.role === "assistant" && m.kind === "reply" && m.status === "done" && m.text) return [{ role: "assistant", text: m.text }];
    return [];
  });
}

async function* parseSse(body: ReadableStream<Uint8Array>, signal: AbortSignal): AsyncGenerator<ScopingEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const stop = () => reader.cancel().catch(() => {});
  signal.addEventListener("abort", stop);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let cut: number;
      while ((cut = buffer.indexOf("\n\n")) >= 0) {
        const chunk = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const data = chunk.replace(/^data: ?/gm, "");
        if (data) yield JSON.parse(data) as ScopingEvent;
      }
    }
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

export const groqTransport: ScopingTransport & {
  send(request: MockRequest, signal: AbortSignal): AsyncIterable<ScopingEvent>;
} = {
  async *send(request: MockRequest, signal: AbortSignal) {
    if (groqAvailable === false || !request.text || /#erreur/i.test(request.text)) {
      yield* mockTransport.send(request, signal);
      return;
    }

    // Topics already asked in this conversation (context, environment…), keyed by its first message.
    const key = request.history[0]?.id ?? "";
    const asked = askedTopics.get(key);

    let res: Response;
    try {
      res = await fetch("/api/scoping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          text: request.text,
          fields: request.fields,
          title: request.title,
          focus: request.focus,
          history: historyOf(request),
          asked,
          company: { name: getSettings().company.displayName, sector: getSettings().company.sector },
        }),
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") throw err;
      res = new Response(null, { status: 599 });
    }

    if (!res.ok || !res.body) {
      // 503 = no key on this machine: stop asking for the rest of the session.
      if (res.status === 503 || res.status === 404) groqAvailable = false;
      console.warn(`[scoping] Groq indisponible (${res.status}), réponse simulée.`);
      yield* mockTransport.send(request, signal);
      return;
    }
    groqAvailable = true;
    for await (const event of parseSse(res.body, signal)) {
      if (event.type === "done" && event.topic) askedTopics.set(key, [...(asked ?? []), event.topic]);
      yield event;
    }
  },
};
