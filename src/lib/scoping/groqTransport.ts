import { getSettings } from "../../data/settings";
import { mockTransport, needReply, planNeed, type MockRequest } from "./mockTransport";
import { challengeRequest, validateChallenge, type GroqChallenge, type GroqKind } from "./need/groqChallenge";
import { playPlan, sleep } from "./need/stream";
import type { Plan } from "./need/types";
import type { ScopingEvent, ScopingRequest, ScopingTransport } from "./protocol";

// The scoping assistant backed by Groq (server/scoping.ts, behind the Vite dev server).
// Same events as the mock, in SSE. Falls back to the mock when the server has no key or cannot
// be reached before the first event, so the demo never breaks. The demo triggers (« #erreur »)
// and the questions asked from the launch screen (02, no text to read) stay on the mock.
//
// Speedway 01 (a request that carries the need): the need assistant plans every exchange locally
// (need/engine.ts). Groq is asked one thing only, what the catalogue does not know: the challenge of
// a mission outside its domains (four target profiles from the base, the reason, the tasks). It is
// asked during the reading time; whatever goes wrong (no key, slow, refused, invalid), the local
// challenge is played instead.

let groqAvailable: boolean | undefined;
/** Lost on reload: the server then reads the history instead. */
const askedTopics = new Map<string, string[]>();

/** Groq may take this long before the local challenge is played instead. */
const CHALLENGE_WAIT_MS = 9000;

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

// ---------- Speedway 01: the need ----------

/** The kind of mission of a challenge outside the catalogue (« generic.projet.decide »): the one exchange Groq writes. */
function groqKind(plan: Plan): GroqKind | undefined {
  if (plan.stage !== "challenge" || plan.confident) return undefined;
  const m = plan.topic?.match(/^generic\.(projet|renfort|encadrer)\.decide$/);
  return m ? (m[1] as GroqKind) : undefined;
}

/** What Groq reads: the recruiter's messages as typed, and the sheet as it will be after this exchange. */
function challengeBody(request: ScopingRequest, plan: Plan, kind: GroqKind) {
  const users = request.history.filter((m) => m.role === "user").map((m) => m.text.replace(/\s*#erreur\b/giu, ""));
  // A message being retried is already in the thread.
  if (users.length && users[users.length - 1].trim() === request.text.trim()) users.pop();
  const lines = new Map((request.need?.lines ?? []).map((l) => [l.key, l]));
  for (const l of plan.lines) lines.set(l.key, { ...l, section: l.section ?? "mission" });
  const sheet = [...lines.values()].filter((l) => l.provenance !== "asking").map((l) => `${l.label} : ${l.value}`);
  return challengeRequest(kind, [...users, request.text], sheet);
}

/** The challenge written by Groq, checked; undefined on any failure. Throws only when the exchange is aborted. */
async function askChallenge(request: ScopingRequest, plan: Plan, kind: GroqKind, signal: AbortSignal): Promise<GroqChallenge | undefined> {
  const giveUp = new AbortController();
  const stop = () => giveUp.abort();
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, CHALLENGE_WAIT_MS);
  try {
    const res = await fetch("/api/scoping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: giveUp.signal,
      body: JSON.stringify(challengeBody(request, plan, kind)),
    });
    if (!res.ok) {
      // No key on this machine, or no server (a static build): stop asking for the rest of the session.
      if (res.status === 503 || res.status === 404 || res.status === 405) groqAvailable = false;
      console.warn(`[scoping] Groq indisponible (${res.status}), challenge local.`);
      return undefined;
    }
    groqAvailable = true;
    const data = (await res.json()) as { challenge?: unknown };
    const challenge = validateChallenge(data.challenge);
    if (!challenge) console.warn("[scoping] challenge de Groq écarté, challenge local.");
    return challenge;
  } catch {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    console.warn("[scoping] Groq trop lent ou injoignable, challenge local.");
    return undefined;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

async function* needExchange(request: ScopingRequest, signal: AbortSignal): AsyncGenerator<ScopingEvent> {
  const plan = planNeed(request);
  const kind = groqAvailable === false || /#erreur/i.test(request.text) ? undefined : groqKind(plan);
  if (!kind) {
    yield* needReply(request, signal, plan);
    return;
  }
  // Groq writes while « Je lis votre message » shows (0.6 s at least).
  const [challenge] = await Promise.all([askChallenge(request, plan, kind, signal), sleep(600, signal)]);
  yield* playPlan(challenge ? planNeed(request, challenge) : plan, signal);
}

export const groqTransport: ScopingTransport & {
  send(request: MockRequest, signal: AbortSignal): AsyncIterable<ScopingEvent>;
} = {
  async *send(request: MockRequest, signal: AbortSignal) {
    if (request.need && request.text.trim()) {
      yield* needExchange(request, signal);
      return;
    }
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
