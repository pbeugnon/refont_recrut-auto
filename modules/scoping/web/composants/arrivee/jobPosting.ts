// Speedway 01 · 0 « Partir d’une fiche de poste »: a file joined or dropped on the page.
// Plain text (.txt, .md) is read in the browser. A PDF or a Word file is not read by this demo:
// its name is kept and the recruiter is asked to paste the text, nothing pretends otherwise.

export type JobPostingFile =
  | { kind: "text"; text: string }
  | { kind: "unread" }
  | { kind: "empty" }
  | { kind: "tooLong" }
  | { kind: "unsupported" };

/** What the file input offers (a drop is not filtered by the browser: `readJobPosting` sorts it out). */
export const JOB_POSTING_ACCEPT = ".txt,.md,.markdown,.pdf,.doc,.docx,.odt,.rtf,text/plain,text/markdown";

const TEXT_NAME = /\.(txt|text|md|markdown)$/i;
const TEXT_TYPES = new Set(["text/plain", "text/markdown", "text/x-markdown"]);
const DOCUMENT_NAME = /\.(pdf|doc|docx|odt|rtf|pages)$/i;
const DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.oasis.opendocument.text",
  "application/rtf",
]);

/** A job posting is a few pages at most: beyond 1 MB the file is something else. */
const MAX_TEXT_BYTES = 1_000_000;

export async function readJobPosting(file: File): Promise<JobPostingFile> {
  if (TEXT_NAME.test(file.name) || TEXT_TYPES.has(file.type)) {
    if (file.size > MAX_TEXT_BYTES) return { kind: "tooLong" };
    try {
      const text = await file.text();
      return text.trim() ? { kind: "text", text } : { kind: "empty" };
    } catch {
      return { kind: "unsupported" };
    }
  }
  if (DOCUMENT_NAME.test(file.name) || DOCUMENT_TYPES.has(file.type)) return { kind: "unread" };
  return { kind: "unsupported" };
}
