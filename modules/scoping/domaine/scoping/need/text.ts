// Small text helpers of the need assistant (Speedway 01), shared by the local mock and the Groq
// server (server/scoping.ts): no React, no browser API.

/** Lowercase, without accents, apostrophes unified, spaces collapsed: for matching only. */
export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Same text, accent- and case-blind containment (« Que migre-t-on exactement ? » in a reply). */
export function contains(haystack: string, needle: string): boolean {
  return !!needle && norm(stripMarks(haystack)).includes(norm(stripMarks(needle)));
}

/** First letter in capital (« une banque » → « Une banque »). */
export function cap(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase("fr") + s.slice(1) : s;
}

/** First letter in lowercase, unless the word is an acronym or a proper noun (« PO », « Banque Saône »). */
export function lowerFirst(s: string): string {
  if (!s) return s;
  const word = s.split(/[\s,]/)[0];
  if (/^[A-ZÀ-Ý0-9]{2,}/.test(word) || /^[A-ZÀ-Ý][a-zà-ÿ]+(\s+[A-ZÀ-Ý])/.test(s)) return s;
  return s.charAt(0).toLocaleLowerCase("fr") + s.slice(1);
}

/** « a, b et c ». */
export function joinFr(items: string[], last = "et"): string {
  const list = items.filter(Boolean);
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} ${last} ${list[list.length - 1]}`;
}

const NUMBER_WORDS = ["Zéro", "Un", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf", "Dix"];

/** « Quatre » for a sentence start; digits above ten. */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

const WORD_NUMBERS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, cent: 100,
};

/** « six » → 6, « 12 » → 12. */
export function parseNumber(s: string): number | undefined {
  const n = Number(s.replace(/\s/g, ""));
  if (Number.isFinite(n) && s.trim() !== "") return n;
  return WORD_NUMBERS[norm(s)];
}

/** ascii-lowercase-hyphen (line keys, ids). */
export function slug(s: string): string {
  return norm(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const MARKS = /\*\*(.+?)\*\*|\*(.+?)\*/g;

/** The text without its **bold** and *italic* marks. */
export function stripMarks(text: string): string {
  return text.replace(MARKS, (_, b: string | undefined, i: string | undefined) => b ?? i ?? "");
}

/** Trims a clause copied from the recruiter's words: spaces, final punctuation, wrapping quotes. */
export function clean(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/^[\s«"“'-]+|[\s»"”]+$/g, "")
    .replace(/[\s.,;:!]+$/u, "")
    .trim();
}

/** « Je ne sais pas » and its variants: an answer, never a reason to ask again. */
export function isUnknown(text: string): boolean {
  const t = norm(text);
  return (
    /\b(je ne sais pas|je sais pas|j'en sais rien|ne sais pas|sais pas|aucune idee|pas d'idee|pas certaine?|a verifier|je dois (demander|verifier)|je vais (demander|verifier)|je (lui|leur) demande|a demander|on ne sait pas|on sait pas|pas encore decide|aucune info|nsp|inconnu|je ne suis pas sure?)\b/.test(t) ||
    /\bpas sure?( de| que|[.!]*$)/.test(t)
  );
}

/** A message that answers nothing: a greeting, a thanks, a hesitation. */
export function isFiller(text: string): boolean {
  return /^(ok|okay|d'accord|merci( beaucoup)?|bonjour|bonsoir|salut|hello|coucou|hmm+|hum+|euh+|bof|super|parfait|top|cool|tres bien|bien|ah|oh|voila|bref|test)[\s.!…]*$/.test(norm(text));
}

/** The recruiter asks the assistant something instead of answering. */
export function isQuestion(text: string): boolean {
  const t = text.trim();
  return t.endsWith("?") || /^(pourquoi|comment|c'est quoi|qu'est-ce|que veut dire|tu peux|vous pouvez|est-ce que)\b/.test(norm(t));
}

/** Sentences of a text (for job postings and long descriptions). */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
