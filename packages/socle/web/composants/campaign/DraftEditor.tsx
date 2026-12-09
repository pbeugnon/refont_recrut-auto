import { useMemo, useRef } from "react";
import type { Segment } from "../../../domaine/data/types";

// Approach draft editor (04). The assistant's text stays highlighted until the recruiter
// retouches it; the recruiter's words are plain ink. The editable DOM is left to the browser
// (uncontrolled) and serialised back into segments on every input.

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function toHtml(paragraphs: Segment[][]): string {
  return paragraphs
    .map(
      (p) =>
        `<p>${p
          .map((s) => {
            const text = escapeHtml(s.text).replace(/\n/g, "<br>");
            return s.ai ? `<span class="hl-ai" data-ai="1" data-orig="${escapeHtml(s.text)}">${text}</span>` : text;
          })
          .join("")}</p>`,
    )
    .join("");
}

function collect(node: Node, ai: boolean, out: Segment[]) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    if (text) out.push({ text, ai });
    return;
  }
  if (!(node instanceof HTMLElement)) return;
  if (node.tagName === "BR") {
    out.push({ text: "\n", ai: false });
    return;
  }
  const isAi = ai || node.dataset.ai === "1";
  node.childNodes.forEach((child) => collect(child, isAi, out));
}

function merge(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segments) {
    const last = out[out.length - 1];
    if (last && last.ai === s.ai) last.text += s.text;
    else out.push({ ...s });
  }
  // A trailing <br> added by the browser is not content.
  if (out.length && out[out.length - 1].text.endsWith("\n")) out[out.length - 1].text = out[out.length - 1].text.replace(/\n$/, "");
  return out.filter((s) => s.text);
}

export function fromDom(root: HTMLElement): Segment[][] {
  const paragraphs: Segment[][] = [];
  root.childNodes.forEach((node) => {
    const segs: Segment[] = [];
    collect(node, false, segs);
    const merged = merge(segs);
    if (merged.length || node instanceof HTMLElement) paragraphs.push(merged);
  });
  return paragraphs.filter((p, i, all) => p.length || i < all.length - 1);
}

interface Props {
  initial: Segment[][];
  label: string;
  onChange: (paragraphs: Segment[][]) => void;
}

export function DraftEditor({ initial, label, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Rendered once per candidate (the parent keys this component by candidate id).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => toHtml(initial), []);

  const onInput = () => {
    const el = ref.current;
    if (!el) return;
    // Retouched assistant text goes back to ink: it is now the recruiter's.
    el.querySelectorAll<HTMLElement>("span[data-ai='1']").forEach((span) => {
      if (span.textContent !== span.dataset.orig) {
        span.removeAttribute("data-ai");
        span.className = "";
      }
    });
    onChange(fromDom(el));
  };

  return (
    <div
      ref={ref}
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      className="draft-editor"
      onInput={onInput}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** Read-only rendering of a draft (writing in progress, or sent). */
export function DraftView({ paragraphs, caret, label }: { paragraphs: Segment[][]; caret?: boolean; label: string }) {
  return (
    <div role="textbox" aria-multiline="true" aria-readonly="true" aria-label={label} aria-busy={caret} className="draft-editor draft-editor--readonly">
      {paragraphs.map((p, i) => (
        <p key={i}>
          {p.map((s, j) =>
            s.ai ? (
              <span key={j} className="hl-ai">
                {s.text}
              </span>
            ) : (
              <span key={j} style={{ whiteSpace: "pre-line" }}>
                {s.text}
              </span>
            ),
          )}
          {caret && i === paragraphs.length - 1 && <span className="caret" aria-hidden="true" />}
        </p>
      ))}
    </div>
  );
}
