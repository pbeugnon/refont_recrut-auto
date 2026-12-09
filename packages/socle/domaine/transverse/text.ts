// Small French text helpers shared by the transverse screens (15, 16, 18, 19, 20).

const DAY_MONTH = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const NUMBER = new Intl.NumberFormat("fr-FR");

/** « a, b et c ». */
export function joinFr(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

/** « 1er octobre », « 8 octobre ». */
export function dayMonthOrdinal(ts: number): string {
  return DAY_MONTH.format(ts).replace(/^1 /, "1er ");
}

/** « 12 480 » with the French narrow space. */
export function formatNumber(n: number): string {
  return NUMBER.format(n);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return n > 1 ? many : one;
}

const FOLDED = new Map<string, string>();

/** Typographic apostrophes, folded to the one a keyboard types (« d’affaires » is found with « d'affaires »). */
const APOSTROPHE = /[‘’ʼ]/;

/**
 * Lower case without accents, typographic apostrophes as « ' », same length as the input (indexes
 * stay valid for highlighting).
 */
export function fold(s: string): string {
  // Plain ASCII folds to itself in lower case; short strings (roles, cities, skills) repeat a lot
  // when the whole base is searched, so they are remembered.
  if (/^[\x00-\x7f]*$/.test(s)) return s.toLowerCase();
  const known = FOLDED.get(s);
  if (known !== undefined) return known;
  let out = "";
  for (const ch of s) {
    if (APOSTROPHE.test(ch)) {
      out += "'";
      continue;
    }
    const f = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    out += f.length === ch.length ? f : ch;
  }
  if (s.length <= 80) {
    if (FOLDED.size > 20_000) FOLDED.clear();
    FOLDED.set(s, out);
  }
  return out;
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

/** Index of `needle` in `hay` as a whole word (both already folded), or -1. */
export function wordIndex(hay: string, needle: string, from = 0): number {
  if (!needle) return -1;
  let i = hay.indexOf(needle, from);
  while (i >= 0) {
    const before = i === 0 ? "" : hay[i - 1];
    const after = hay[i + needle.length] ?? "";
    if (!WORD_CHAR.test(before) && !WORD_CHAR.test(after)) return i;
    i = hay.indexOf(needle, i + 1);
  }
  return -1;
}

export function containsWord(hay: string, needle: string): boolean {
  return wordIndex(fold(hay), fold(needle)) >= 0;
}

export interface Piece {
  text: string;
  hit: boolean;
}

/** Splits `text` around the whole-word occurrences of `terms` (case and accents ignored). */
export function highlight(text: string, terms: string[]): Piece[] {
  const hay = fold(text);
  const ranges: [number, number][] = [];
  for (const term of terms) {
    const needle = fold(term.trim());
    if (!needle) continue;
    let i = wordIndex(hay, needle);
    while (i >= 0) {
      ranges.push([i, i + needle.length]);
      i = wordIndex(hay, needle, i + needle.length);
    }
  }
  if (!ranges.length) return [{ text, hit: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const out: Piece[] = [];
  let pos = 0;
  for (const [a, b] of merged) {
    if (a > pos) out.push({ text: text.slice(pos, a), hit: false });
    out.push({ text: text.slice(a, b), hit: true });
    pos = b;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), hit: false });
  return out;
}
