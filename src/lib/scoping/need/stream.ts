// Plays a plan of the need assistant (engine.ts, or Groq through server/scoping.ts) as the events of
// the protocol, at the pace of the mockup: what was understood lands in the sheet first, line by
// line, then the reply is written word by word, then the one-click answers come (REC-215).

import type { NeedLine } from "../../../data/need";
import type { ScopingEvent } from "../protocol";
import { cap } from "./text";
import type { Plan } from "./types";

/** The reply as stored in the thread: the lead, then the question in bold (« Dernier point : … » inside). */
export function replyText(plan: Plan): string {
  const lead = plan.lead.trim();
  const q = plan.question?.trim();
  if (!q) return lead;
  if (plan.questionLead && /^dernier point/i.test(plan.questionLead)) return `${lead} **${plan.questionLead} ${q}**`.trim();
  if (plan.questionLead) return `${lead}\n\n${plan.questionLead} **${q}**`.trim();
  return `${lead} **${cap(q)}**`.trim();
}

/** The events of a plan, in the order of the mockup, without timing. */
export function planEvents(plan: Plan): ScopingEvent[] {
  const events: ScopingEvent[] = [];
  if (plan.name) events.push({ type: "need.name", value: plan.name });
  if (plan.headline) events.push({ type: "need.headline", value: plan.headline });
  for (const l of plan.lines) {
    const needLine: NeedLine = { key: l.key, label: l.label, value: l.value, provenance: l.provenance, section: l.section ?? "mission" };
    events.push({ type: "need.line", line: needLine });
  }
  if (plan.experience) events.push({ type: "need.experience", range: plan.experience });
  if (plan.targets) events.push({ type: "need.targets", targets: plan.targets });
  if (plan.patch && Object.keys(plan.patch).length) events.push({ type: "need.patch", patch: plan.patch });
  if (plan.challenge) events.push({ type: "challenge" });
  if (plan.keep) events.push({ type: "own.keep", question: plan.keep });
  if (plan.drop) events.push({ type: "own.drop", ask: plan.drop });
  for (const token of replyText(plan).match(/\S+\s*|\s+/g) ?? []) events.push({ type: "text.delta", text: token });
  if (plan.choices?.length) events.push({ type: "choices", choices: plan.choices });
  events.push({ type: "done", ...(plan.topic ? { topic: plan.topic } : {}) });
  return events;
}

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const t = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    function stop() {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal.addEventListener("abort", stop, { once: true });
  });
}

/** Pause after an event: a line takes its time to land, a word is typed. */
function pause(event: ScopingEvent): number {
  switch (event.type) {
    case "need.line":
      return 260;
    case "need.name":
    case "need.headline":
    case "need.experience":
    case "need.targets":
    case "need.patch":
      return 160;
    case "text.delta":
      return 28 + Math.random() * 40;
    default:
      return 0;
  }
}

/** The events of a plan, paced. The reading time (« Je lis votre message ») is the caller's. */
export async function* playPlan(plan: Plan, signal: AbortSignal): AsyncGenerator<ScopingEvent> {
  for (const event of planEvents(plan)) {
    yield event;
    const ms = pause(event);
    if (ms) await sleep(ms, signal);
  }
}
