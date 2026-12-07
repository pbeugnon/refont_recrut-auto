import { useLayoutEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { HOLE_LABEL, type LetterParagraph, type LetterPart } from "../../../domaine/omega/letter";

// The offer letter (11, 12, 13). The assistant's text stays highlighted (.hl-ai) until the
// recruiter retouches the paragraph; conditions not filled yet are dashed tokens. Each paragraph
// is its own editable block so untouched ones keep following the conditions while another is
// being edited. Edited paragraphs are serialised as text with `{{key}}` markers for the tokens.

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function holeLabel(key: keyof typeof HOLE_LABEL): string {
  return HOLE_LABEL[key];
}

function paragraphHtml(p: LetterParagraph): string {
  return p.parts
    .map((part) => {
      if ("hole" in part) {
        return `<span class="om-ph" contenteditable="false" data-hole="${part.hole}"><span class="sr-only">à compléter : </span>${escapeHtml(holeLabel(part.hole))}</span>`;
      }
      const text = escapeHtml(part.text).replace(/\n/g, "<br>");
      return p.ai ? `<span class="hl-ai">${text}</span>` : text;
    })
    .join("");
}

function serialize(node: Node): string {
  let out = "";
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      out += child.textContent ?? "";
      return;
    }
    if (!(child instanceof HTMLElement)) return;
    if (child.dataset.hole) out += `{{${child.dataset.hole}}}`;
    else if (child.tagName === "BR") out += "\n";
    else if (child.tagName === "DIV" || child.tagName === "P") out += (out && !out.endsWith("\n") ? "\n" : "") + serialize(child);
    else out += serialize(child);
  });
  return out;
}

function EditableParagraph({ p, label, onEdit }: { p: LetterParagraph; label: string; onEdit: (id: number, text: string) => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const html = paragraphHtml(p);
  const latest = useRef(html);
  latest.current = html;

  // Follow the conditions, but never rewrite a paragraph while it is being typed in.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || document.activeElement === el) return;
    if (el.innerHTML !== html) el.innerHTML = html;
  }, [html]);

  const onInput = () => {
    const el = ref.current;
    if (!el) return;
    // Retouched: the paragraph is now the recruiter's, in ink.
    el.querySelectorAll(".hl-ai").forEach((span) => span.classList.remove("hl-ai"));
    onEdit(p.id, serialize(el).replace(/\n$/, ""));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLParagraphElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      document.execCommand("insertLineBreak");
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLParagraphElement>) => {
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  };

  return (
    <p
      ref={ref}
      className={p.role === "greeting" ? "om-sheet__p" : "om-sheet__p om-sheet__body"}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      spellCheck
      onInput={onInput}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onBlur={() => {
        const el = ref.current;
        if (el && el.innerHTML !== latest.current) el.innerHTML = latest.current;
      }}
    />
  );
}

function Part({ part, ai }: { part: LetterPart; ai: boolean }) {
  if ("hole" in part) {
    return (
      <span className="om-ph">
        <span className="sr-only">à compléter : </span>
        {holeLabel(part.hole)}
      </span>
    );
  }
  return ai ? <span className="hl-ai">{part.text}</span> : <>{part.text}</>;
}

function StaticParagraph({ p, highlight }: { p: LetterParagraph; highlight: boolean }) {
  if (p.role === "date") {
    return (
      <span className="t-note muted">
        {p.parts.map((part, i) => (
          <Part key={i} part={part} ai={false} />
        ))}
      </span>
    );
  }
  return (
    <p className="om-sheet__p">
      {p.parts.map((part, i) => (
        <Part key={i} part={part} ai={highlight && p.ai} />
      ))}
    </p>
  );
}

/** Editable letter (11). */
export function LetterEditor({ paragraphs, label, onEdit }: { paragraphs: LetterParagraph[]; label: string; onEdit: (id: number, text: string) => void }) {
  let n = 0;
  return (
    <div className="om-sheet" role="group" aria-label={label}>
      {paragraphs.map((p) => {
        if (!p.editable) return <StaticParagraph key={p.id} p={p} highlight />;
        n += 1;
        return <EditableParagraph key={p.id} p={p} label={`${label}, paragraphe ${n}`} onEdit={onEdit} />;
      })}
    </div>
  );
}

/** Read-only letter: while the assistant writes it, for the validator, or as sent. */
export function LetterView({
  paragraphs,
  label,
  highlight = false,
  writing,
  flat,
}: {
  paragraphs: LetterParagraph[];
  label: string;
  highlight?: boolean;
  /** Paragraphs still to write (skeleton lines). */
  writing?: number;
  /** Without the paper sheet (inside a modal or a bordered box). */
  flat?: boolean;
}) {
  return (
    <div className={flat ? "om-sheet om-sheet--flat" : "om-sheet"} role="document" aria-label={label} aria-busy={writing ? true : undefined}>
      {paragraphs.map((p) => (
        <StaticParagraph key={p.id} p={p} highlight={highlight} />
      ))}
      {writing ? (
        <>
          {Array.from({ length: writing }, (_, i) => (
            <span key={i} className="om-sheet__skeleton" aria-hidden="true">
              <span className="skeleton" style={{ width: "95%" }} />
              <span className="skeleton" style={{ width: i % 2 ? "70%" : "85%" }} />
            </span>
          ))}
        </>
      ) : null}
    </div>
  );
}
