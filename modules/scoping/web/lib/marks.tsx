import { Fragment, type ReactNode } from "react";

// The assistant's texts of Speedway (replies of 01, the need, 01b « Comment le besoin a évolué »…)
// stress a few words with **bold** and, rarely, *italic*. Nothing else is interpreted: no HTML.

const MARKS = /\*\*(.+?)\*\*|\*(.+?)\*/g;

/** One paragraph with its stress marks rendered as <b> and <i>. */
export function renderMarks(text: string): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKS)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    out.push(m[1] !== undefined ? <b>{m[1]}</b> : <i>{m[2]}</i>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.map((node, i) => <Fragment key={i}>{node}</Fragment>);
}

/** Paragraphs are separated by a blank line. */
export function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The same text without its marks (aria-label, title, CSV, speech synthesis). */
export function stripMarks(text: string): string {
  return text.replace(MARKS, (_, b: string | undefined, i: string | undefined) => b ?? i ?? "");
}
