import { getSettings } from "../../../../../packages/socle/web/data/settings";
import { mockTransport, needReply, planNeed, type MockRequest } from "../../../domaine/scoping/mockTransport";
import { FIELD_BY_KEY } from "../../../../../packages/socle/domaine/data/fields";
import type { Need, ProbeQuestion } from "../../../domaine/data/need";
import { probeActive, probeRequest, probeStartRequest, validateProbes, type ProbeRequest } from "../../../domaine/scoping/need/probe";
import type { Exchange, MessageReading, PendingQuestion } from "../../../domaine/scoping/need/converse";
import { pendingOf } from "../../../domaine/scoping/need/engine";
import { challengeRequest, validateChallenge, type GroqChallenge, type GroqKind } from "../../../domaine/scoping/need/groqChallenge";
import { planEvents, replyText, sleep } from "../../../domaine/scoping/need/stream";
import { stripMarks } from "../../../domaine/scoping/need/text";
import type { Plan } from "../../../domaine/scoping/need/types";
import type { ScopingEvent, ScopingRequest, ScopingTransport } from "../../../domaine/scoping/protocol";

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
/** Read again after an await: another exchange may have learnt that the server has no key. */
const offline = () => groqAvailable === false;
/** Lost on reload: the server then reads the history instead. */
const askedTopics = new Map<string, string[]>();

/** Groq may take this long before the local challenge is played instead. */
const CHALLENGE_WAIT_MS = 9000;
/** The reading of a message (« Je lis votre message ») and the wording of the reply: then the planner alone. */
const READ_WAIT_MS = 5000;
const SAY_WAIT_MS = 8000;
/** The questions on the mission (need/probe.ts): then the planner’s own. */
const PROBE_WAIT_MS = 10000;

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

// ---------- Speedway 01: the conversation (need/converse.ts) ----------

/** The thread as the models read it: the recruiter's words and the replies as shown. */
function exchangesOf(request: ScopingRequest): Exchange[] {
  const out: Exchange[] = [];
  for (const m of request.history) {
    if (m.role === "user") out.push({ role: "user", text: m.text.replace(/\s*#erreur\b/giu, "") });
    else if (m.role === "assistant" && m.kind === "reply" && m.status === "done" && m.text) out.push({ role: "assistant", text: stripMarks(m.text) });
  }
  // The message being answered is sent apart.
  const last = out[out.length - 1];
  if (last?.role === "user" && last.text.trim() === request.text.trim()) out.pop();
  return out;
}

/** The answer was one click on a button of the last reply: nothing to read. */
function clicked(request: ScopingRequest): boolean {
  const last = [...request.history].reverse().find((m) => m.role === "assistant" && m.kind === "reply" && m.status === "done");
  return !!last && last.role === "assistant" && last.kind === "reply" && !!last.choices?.some((c) => c.trim() === request.text.trim());
}

function criteriaSheet(need: Need | undefined): string[] {
  return (need?.criteria?.items ?? []).map((c) => `${FIELD_BY_KEY[c.key].label} : ${c.value}${c.state === "deduced" ? " (déduit, à confirmer)" : ""}`);
}

async function postJson<T>(body: object, ms: number, signal: AbortSignal): Promise<T | undefined> {
  const giveUp = new AbortController();
  const stop = () => giveUp.abort();
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, ms);
  try {
    const res = await fetch("/api/scoping", { method: "POST", headers: { "Content-Type": "application/json" }, signal: giveUp.signal, body: JSON.stringify(body) });
    if (!res.ok) {
      if (res.status === 503 || res.status === 404 || res.status === 405) groqAvailable = false;
      return undefined;
    }
    groqAvailable = true;
    return (await res.json()) as T;
  } catch {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return undefined;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

/** The recruiter’s messages as typed, the new one last. */
function saidOf(request: ScopingRequest): string[] {
  const users = request.history.filter((m) => m.role === "user").map((m) => m.text.replace(/\s*#erreur\b/giu, ""));
  if (users.length && users[users.length - 1].trim() === request.text.trim()) users.pop();
  return [...users, request.text.replace(/\s*#erreur\b/giu, "")];
}

/** The next questions on this mission, written by the model and checked again here; undefined on any failure. */
async function askProbes(body: ProbeRequest, signal: AbortSignal): Promise<ProbeQuestion[] | undefined> {
  const data = await postJson<{ questions?: unknown }>({ mode: "probe", ...body }, PROBE_WAIT_MS, signal);
  if (!data) {
    console.warn("[scoping] questions de mission indisponibles, celles du planificateur.");
    return undefined;
  }
  return validateProbes({ questions: data.questions }, body.asked.map((a) => a.ask), body.left);
}

/** The need as it will be once `plan` is played: what the questions are written from. */
function needWith(need: Need, plan: Plan): Need {
  const lines = new Map(need.lines.map((l) => [l.key, l]));
  for (const l of plan.lines) lines.set(l.key, { ...l, section: l.section ?? "mission" });
  return { ...need, lines: [...lines.values()], targets: plan.targets ?? need.targets };
}

/** How the message reads, or undefined (the planner then reads it with its patterns). */
async function readMessage(request: ScopingRequest, signal: AbortSignal): Promise<{ reading?: MessageReading; pending: PendingQuestion }> {
  const pending = pendingOf({ text: request.text, history: request.history, need: request.need });
  const body = { mode: "read", text: request.text.replace(/\s*#erreur\b/giu, ""), history: exchangesOf(request), pending, sheet: criteriaSheet(request.need) };
  const data = await postJson<{ reading?: MessageReading }>(body, READ_WAIT_MS, signal);
  if (!data?.reading) console.warn("[scoping] lecture indisponible, le planificateur lit seul.");
  return { reading: data?.reading, pending };
}

/** What this exchange writes in the sheet, in words, for the reply to acknowledge it. */
function notedOf(request: ScopingRequest, plan: Plan): string[] {
  const lines = [
    ...plan.lines.filter((l) => l.provenance === "said" || l.provenance === "deduced").map((l) => `${l.label} : ${l.value}`),
    // A quality said without an example (Mom Test): the reply says it is to be made concrete.
    ...plan.lines.filter((l) => l.key.startsWith("flou:")).map((l) => `${l.label} : à traduire en situation concrète avec le client (question dans la fiche)`),
  ];
  const before = new Map((request.need?.criteria?.items ?? []).map((c) => [c.key, `${c.value}|${c.state}`]));
  const after = plan.patch?.criteria?.items ?? [];
  const criteria = after
    .filter((c) => before.get(c.key) !== `${c.value}|${c.state}`)
    .map((c) => `${FIELD_BY_KEY[c.key].label} : ${c.state === "any" ? "peu importe" : c.state === "toCheck" ? "à vérifier avec le client" : c.value}${c.state === "deduced" ? " (déduit, à faire confirmer)" : ""}`);
  return [...lines, ...criteria].slice(0, 10);
}

/** The planner's reply said as a recruiter would, or undefined (its own words are played). */
async function sayReply(request: ScopingRequest, plan: Plan, reading: MessageReading | undefined, pending: PendingQuestion | undefined, signal: AbortSignal): Promise<string | undefined> {
  const canon = replyText(plan);
  const body = {
    mode: "say",
    text: request.text.replace(/\s*#erreur\b/giu, ""),
    history: exchangesOf(request),
    canon,
    ...(plan.question ? { question: plan.question } : {}),
    choices: plan.choices ?? [],
    noted: notedOf(request, plan),
    vague: (reading?.vague ?? []).map((v) => v.said),
    ...(reading?.asks ? { asks: reading.asks } : {}),
    ...(pending?.why ? { why: pending.why } : {}),
    // The need just completed, then the first question on the mission: said as the qualification starts.
    stage: plan.challenge ? "challenge" : plan.stage === "final" && plan.topic?.startsWith("probe.") ? "probeStart" : plan.stage,
    voice: request.voice ?? request.need?.origin === "voice",
    profiles: (plan.targets ?? request.need?.targets ?? []).filter((t) => t.checked).map((t) => t.title),
  };
  const data = await postJson<{ reply?: string }>(body, SAY_WAIT_MS, signal);
  if (!data?.reply) console.warn("[scoping] reformulation indisponible, réponse du planificateur.");
  return data?.reply;
}

/** The need, the challenge card, the reply (reworded when it could be), the buttons. */
async function* playConversation(plan: Plan, said: Promise<string | undefined>, signal: AbortSignal): AsyncGenerator<ScopingEvent> {
  const events = planEvents(plan);
  // The sheet fills while the reply is being written.
  for (const event of events) {
    if (event.type === "text.delta" || event.type === "choices" || event.type === "done") continue;
    yield event;
    await sleep(event.type === "need.line" ? 260 : event.type === "challenge" ? 0 : 160, signal);
  }
  const reworded = await said;
  const text = reworded ?? replyText(plan);
  for (const token of text.match(/\S+\s*|\s+/g) ?? []) {
    yield { type: "text.delta", text: token };
    await sleep(22 + Math.random() * 30, signal);
  }
  if (plan.choices?.length) yield { type: "choices", choices: plan.choices };
  yield { type: "done", ...(plan.topic ? { topic: plan.topic } : {}), ...(reworded ? { canon: replyText(plan) } : {}) };
}

async function* needExchange(request: ScopingRequest, signal: AbortSignal): AsyncGenerator<ScopingEvent> {
  const demo = /#erreur/i.test(request.text);
  if (groqAvailable === false || demo) {
    yield* needReply(request, signal, planNeed(request));
    return;
  }
  // « Je lis votre message »: the model reads it (a click on a button needs no reading). An answer to a
  // question on the mission: the next questions are rewritten meanwhile, from this answer.
  const started = Date.now();
  const probing = request.need && probeActive(request.need) ? probeRequest(request.need, saidOf(request), request.text) : undefined;
  const rewritten = probing ? askProbes(probing, signal) : undefined;
  const { reading, pending } = clicked(request) ? { reading: undefined, pending: undefined } : await readMessage(request, signal);
  // No key on this machine (the reading said so): the planner alone, as without a server.
  if (offline()) {
    yield* needReply(request, signal, planNeed(request));
    return;
  }
  if (reading) yield { type: "reading", reading };
  let plan = planNeed(request, undefined, reading);
  let challenge: GroqChallenge | undefined;
  const kind = groqKind(plan);
  if (kind) {
    challenge = await askChallenge(request, plan, kind, signal);
    if (challenge) plan = planNeed(request, challenge, reading);
  }
  if (rewritten) {
    const probes = await rewritten;
    if (probes) plan = planNeed(request, challenge, reading, probes);
  } else if (plan.topic?.startsWith("probe.") && request.need && !request.need.probe) {
    // The mission qualification starts: its questions, written for this mission.
    const probes = await askProbes(probeStartRequest(needWith(request.need, plan), saidOf(request)), signal);
    if (probes?.length) plan = planNeed(request, challenge, reading, probes);
  }
  const said = sayReply(request, plan, reading, pending, signal);
  const waited = Date.now() - started;
  if (waited < 600) await sleep(600 - waited, signal);
  yield* playConversation(plan, said, signal);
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
