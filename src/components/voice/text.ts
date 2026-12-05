import { paragraphsOf, stripMarks } from "../../lib/marks";

// Speedway 01 · version vocale (08, 09): how a reply of the assistant becomes captions, a line of
// the transcript and speech, and how what the microphone heard is told apart from the assistant's
// own voice coming back through the speakers. Pure functions, no DOM.

/** First words of the assistant on an empty thread (01·0 « Parler à l’assistant »). */
export const OPENER = "Parlez-moi de la mission, pas seulement du poste.";

/** 09 « Je n’ai pas bien compris »: the line before the reformulated question. */
export const MISHEARD_LEAD = "Je n’ai pas bien compris.";

/** One alternative of a recognised chunk, as the browser returns it. */
export interface HeardAlternative {
  transcript: string;
  /** 0 to 1; 0 when the engine does not say. */
  confidence: number;
}

/** A chunk of what the microphone heard: interim while the recruiter speaks, then final. */
export interface HeardChunk {
  final: boolean;
  alternatives: HeardAlternative[];
}

/** Raw sentences of a text, stress marks kept. A sentence ends with . ! ? or … (a closing mark or quote stays with it). */
export function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?…](?:\*{1,2})?[»”)]?)\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Index of the whitespace before the last « : » of a sentence, -1 without one. */
function lastColon(sentence: string): number {
  let at = -1;
  for (const m of sentence.matchAll(/\s:\s/gu)) at = m.index ?? at;
  return at;
}

/** Closes a stress mark left open by a cut (« **Dernier point : » → « **Dernier point :** »). */
function balanced(text: string): string {
  let out = text;
  if ((out.match(/\*\*/g) ?? []).length % 2 === 1) out += "**";
  if ((out.replace(/\*\*/g, "").match(/\*/g) ?? []).length % 2 === 1) out += "*";
  return out;
}

function capitalized(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("fr-FR") + text.slice(1) : text;
}

/** Text without marks nor stray asterisks, on one line. */
export function plainText(text: string): string {
  return stripMarks(text).replace(/\*+/g, "").replace(/\s*\n+\s*/g, " ").trim();
}

export interface CaptionParts {
  /** Paragraphs said before the main line, stress marks kept (rendered with renderMarks). */
  lead: string[];
  /** The line shown large (08: the question). Plain text. */
  main?: string;
}

/**
 * Captions of a finished reply (08): what comes before in small type, the question in large type.
 * The main line is the last sentence; when it opens with a lead-in (« Dernier point : … »), the
 * lead-in stays at the end of the small text so that no word of the reply is lost.
 */
export function captionParts(text: string): CaptionParts {
  const paragraphs = paragraphsOf(text);
  const last = paragraphs.at(-1);
  if (!last) return { lead: [] };
  const sentences = sentencesOf(last);
  const final = sentences.at(-1) ?? last;
  const colon = lastColon(final);
  const head = colon >= 0 ? final.slice(0, colon + 2) : "";
  const main = capitalized(plainText(colon >= 0 ? final.slice(colon + 3) : final));
  if (!main) return { lead: paragraphs.map(balanced) };
  const tail = [...sentences.slice(0, -1), head].filter(Boolean).join(" ").trim();
  return { lead: [...paragraphs.slice(0, -1), ...(tail ? [tail] : [])].map(balanced), main };
}

/** Captions of a reply still being written: everything in small type, marks closed. */
export function streamingParts(text: string): CaptionParts {
  return { lead: paragraphsOf(text).map(balanced) };
}

/** The line the assistant says again when the conversation starts on a thread already begun. */
export function openingLine(text: string): string {
  return captionParts(text).main ?? plainText(text);
}

/**
 * A reply of the assistant as a line of the transcript (08): its opening words, then the question.
 * « Un PO classique risque de ne pas suffire… Qui tranche les choix techniques côté client aujourd’hui ? »
 */
export function condensed(text: string): string {
  const flat = plainText(text);
  const sentences = sentencesOf(flat);
  if (sentences.length < 2 || (sentences.length === 2 && flat.length <= 140)) return flat;
  const first = sentences[0];
  const colon = first.search(/\s:\s/u);
  const opening = (colon >= 0 ? first.slice(0, colon) : first).replace(/[\s.!?…]+$/u, "");
  return `${opening}… ${openingLine(sentences.at(-1)!)}`;
}

/** What the recruiter said in a run of chunks (the best alternative of each). */
export function transcriptOf(chunks: HeardChunk[]): string {
  return chunks
    .map((c) => c.alternatives[0]?.transcript.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * The chunks of a turn without the first `skip` words of the first one: when the assistant stops
 * talking, the chunk still open holds the end of its own voice, and the recruiter's first words
 * may follow in the same chunk.
 */
export function withoutEcho(chunks: HeardChunk[], skip: number): HeardChunk[] {
  if (skip <= 0 || chunks.length === 0) return chunks;
  const [first, ...rest] = chunks;
  const cut = (s: string) => s.split(/\s+/).filter(Boolean).slice(skip).join(" ");
  const trimmed: HeardChunk = { ...first, alternatives: first.alternatives.map((a) => ({ ...a, transcript: cut(a.transcript) })) };
  return trimmed.alternatives[0]?.transcript ? [trimmed, ...rest] : rest;
}

const MAX_UTTERANCE = 180;

/** The feminine of an inclusive form (« Développeur·se » → « développeuse », « Chef·fe » → « cheffe »). */
function feminine(root: string, end: string): string {
  const r = root.toLocaleLowerCase("fr");
  if (end === "se" && r.endsWith("eur")) return `${r.slice(0, -1)}se`;
  if (end === "rice" && r.endsWith("teur")) return `${r.slice(0, -3)}rice`;
  if (end === "ve" && r.endsWith("f")) return `${r.slice(0, -1)}ve`;
  return `${r}${end}`;
}

/**
 * A reply cut into utterances for the speech synthesis: marks removed, sentence by sentence (a
 * pause can resume at the sentence it stopped, and Chrome cuts utterances longer than ~15 s).
 */
export function speechChunks(text: string): string[] {
  const spoken = plainText(text)
    .replace(/(\d)ᵉ/gu, "$1e")
    // « Développeur·se » is said « développeur ou développeuse », never « développeurse ».
    .replace(/(\p{L}+)·(\p{L}+)(?:·s)?/gu, (_m, root: string, end: string) => `${root} ou ${feminine(root, end)}`)
    .replace(/\s·\s/gu, ", ")
    .replace(/~\s?(?=\d)/gu, "environ ")
    .replace(/\s+/gu, " ")
    .trim();
  const out: string[] = [];
  for (const sentence of sentencesOf(spoken)) {
    let rest = sentence;
    while (rest.length > MAX_UTTERANCE) {
      const head = rest.slice(0, MAX_UTTERANCE);
      const comma = Math.max(head.lastIndexOf(", "), head.lastIndexOf(" : "), head.lastIndexOf(" ; "));
      const space = head.lastIndexOf(" ");
      const at = comma > 40 ? comma + 1 : space > 40 ? space : MAX_UTTERANCE;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

/** Accent-, case- and punctuation-blind form, to compare what was heard with what was said. */
export function normalized(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * While the assistant speaks, the microphone also hears it. What was heard is the recruiter
 * talking over it (and interrupts it) only when it holds words the assistant is not saying.
 */
export function isBargeIn(heard: string, spoken: string): boolean {
  const words = normalized(heard)
    .split(" ")
    .filter((w) => w.length >= 3);
  if (words.length === 0) return false;
  const said = normalized(spoken);
  const known = new Set(said.split(" "));
  const joined = said.replace(/ /g, "");
  const unknown = words.filter((w) => !known.has(w) && !joined.includes(w));
  return unknown.length >= 2 || unknown.length / words.length >= 0.5;
}

/** The words that differ between two readings of the same sentence (« Snowflake » / « Snowpark »). */
export function differingParts(a: string, b: string): [string, string] {
  const wa = a.split(/\s+/).filter(Boolean);
  const wb = b.split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < wa.length && i < wb.length && normalized(wa[i]) === normalized(wb[i])) i++;
  let j = 0;
  while (j < wa.length - i && j < wb.length - i && normalized(wa[wa.length - 1 - j]) === normalized(wb[wb.length - 1 - j])) j++;
  return [wa.slice(i, wa.length - j).join(" "), wb.slice(i, wb.length - j).join(" ")];
}

/**
 * Readings of a turn heard with low confidence: the weakest final chunk swapped with each of its
 * alternatives (two at most, all different). Undefined when the turn was heard clearly.
 */
export function doubtfulReadings(chunks: HeardChunk[], threshold: number): string[] | undefined {
  const confidence = (c: HeardChunk) => c.alternatives[0]?.confidence ?? 0;
  let weakest: HeardChunk | undefined;
  for (const c of chunks) {
    const value = confidence(c);
    // 0 = the engine does not say: trusted.
    if (c.final && value > 0 && value < threshold && (!weakest || value < confidence(weakest))) weakest = c;
  }
  if (!weakest) return undefined;
  const seen = new Set<string>();
  const readings: string[] = [];
  for (const alternative of weakest.alternatives) {
    const reading = chunks
      .map((c) => (c === weakest ? alternative.transcript : (c.alternatives[0]?.transcript ?? "")).trim())
      .filter(Boolean)
      .join(" ");
    const key = normalized(reading);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    readings.push(reading);
    if (readings.length === 2) break;
  }
  return readings;
}

export interface MisheardOption {
  /** Shown in « » on the button. */
  label: string;
  /** Sent as the recruiter's answer. Absent for « Je reformule », « Je répète », « J’écris plutôt ». */
  text?: string;
  /** Words that pick this option when said again (the part that differs). */
  key?: string;
  /** Without `text`: listen again, or open the field to write. */
  action?: "again" | "write";
}

/** 09 « Je n’ai pas bien compris »: the assistant reformulates and offers two answers to touch. */
export interface Misheard {
  question: string;
  options: MisheardOption[];
}

export function misheardFor(readings: string[]): Misheard {
  const [a, b] = readings;
  if (a && b) {
    const [da, db] = differingParts(a, b);
    const short = !!da && !!db && da.split(" ").length <= 4 && db.split(" ").length <= 4;
    return {
      question: short ? `Vous avez dit ${da} ou ${db} ?` : `Vous avez dit « ${a} » ou « ${b} » ?`,
      options: [
        { label: a.length <= 48 || !da ? a : da, text: a, key: da || a },
        { label: b.length <= 48 || !db ? b : db, text: b, key: db || b },
      ],
    };
  }
  if (a) {
    return {
      question: `Vous avez dit « ${a} » ?`,
      options: [
        { label: a, text: a, key: a },
        { label: "Je reformule", action: "again" },
      ],
    };
  }
  return {
    question: "Pouvez-vous répéter ?",
    options: [
      { label: "Je répète", action: "again" },
      { label: "J’écris plutôt", action: "write" },
    ],
  };
}

/** The option the recruiter picked by saying it again (« Snowflake »), if any. */
export function pickOption(misheard: Misheard, said: string): MisheardOption | undefined {
  const heard = normalized(said);
  if (!heard) return undefined;
  const padded = ` ${heard} `;
  return misheard.options.find((o) => {
    if (!o.text) return false;
    const key = o.key ? normalized(o.key) : "";
    return normalized(o.text) === heard || (!!key && padded.includes(` ${key} `));
  });
}

/** « 3 min 12 » (header of 08). */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`;
}
