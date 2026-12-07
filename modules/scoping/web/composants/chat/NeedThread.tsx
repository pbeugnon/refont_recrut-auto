import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Message } from "../../../../../packages/socle/domaine/data/types";
import { paragraphsOf, renderMarks, stripMarks } from "../../lib/marks";
import { IconError } from "../../../../../packages/socle/web/composants/Icons";
import { latestReply, type Reply } from "../need/fresh";
import { Recap } from "./Chat";

// Speedway 01 · the conversation of « Le besoin challengé » (02-01): the recruiter's bubbles exactly
// as typed (REC-212), the assistant's replies without bubble next to its « r » mark with its
// **stressed** words, the « Je challenge le besoin » card, and one-click answers under the replies
// (only those of the latest reply are active; a click sends the answer's text). A reply being
// written shows the dots; a reply that failed offers « Réessayer ».

const IconChallenge = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path
      d="M7 1.5v3M7 9.5v3M1.5 7h3M9.5 7h3M3.2 3.2l1.6 1.6M9.2 9.2l1.6 1.6M10.8 3.2 9.2 4.8M4.8 9.2l-1.6 1.6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

function Dots({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label} className="dots">
      <span />
      <span />
      <span />
    </span>
  );
}

/** While a reply streams, a stress mark may still be open: hide it until it closes (no stray asterisks). */
function settleMarks(text: string): string {
  let t = text;
  if (t.endsWith("*") && !t.endsWith("**")) t = t.slice(0, -1);
  if ((t.split("**").length - 1) % 2 === 1) {
    const i = t.lastIndexOf("**");
    t = t.slice(0, i) + t.slice(i + 2);
  }
  return t;
}

function Mark() {
  return (
    <span aria-hidden="true" className="avatar-r nd-av">
      r
    </span>
  );
}

interface ReplyProps {
  message: Reply;
  /** A conversation started before Speedway keeps its recap chips (REC-214). */
  legacy: boolean;
  /** The latest reply of the thread: its one-click answers are active. */
  latest: boolean;
  busy: boolean;
  onChoice: (text: string) => void;
  onRetry?: () => void;
}

function NeedReply({ message, legacy, latest, busy, onChoice, onRetry }: ReplyProps) {
  const { status, text, challenge, choices, recap } = message;
  const writing = status === "reading" || status === "streaming";
  const body = paragraphsOf(writing ? settleMarks(text) : text).map((p, i) => <p key={i}>{renderMarks(p)}</p>);
  const pending = writing ? (
    status === "reading" && !text.trim() ? (
      <span className="nd-reading">
        <Dots label="L’assistant lit votre message" />
        <span className="nd-note">Je lis votre message</span>
      </span>
    ) : (
      <Dots label="L’assistant écrit" />
    )
  ) : null;

  return (
    <>
      <div className="nd-ai">
        <Mark />
        <div className="nd-ai__body">
          {legacy && <Recap items={recap} />}
          {challenge ? (
            <div className="nd-challenge">
              <span className="nd-challenge__title">
                <IconChallenge />
                Je challenge le besoin
              </span>
              {body}
              {pending}
            </div>
          ) : (
            <>
              {body}
              {pending}
            </>
          )}
          {status === "error" && (
            <div className="nd-error" role="alert">
              <IconError />
              <div className="nd-error__body">
                <span>
                  <b>Je n’ai pas pu lire ce message.</b> Rien n’est perdu : votre texte et la fiche sont conservés.
                </span>
                {onRetry && (
                  <button type="button" className="btn btn--primary btn--small" disabled={busy} onClick={onRetry}>
                    Réessayer
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {choices && choices.length > 0 && status !== "error" && (
        <div className="nd-choices" role="group" aria-label="Réponses en un clic">
          {choices.map((choice) => (
            <button key={choice} type="button" className="nd-choice" disabled={!latest || busy} onClick={() => onChoice(choice)}>
              {choice}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

interface Props {
  messages: Message[];
  busy: boolean;
  /** Sends the text of a one-click answer as the recruiter's message. */
  onChoice: (text: string) => void;
  onRetry: (replyId: string, text: string) => void;
  /**
   * First words of the assistant, kept at the head of the thread (« Je repars du besoin… » says why
   * the sheet is already filled). Without it, « Parlez-moi de la mission… » while the thread is empty.
   */
  intro?: ReactNode;
}

const OPENING = "Parlez-moi de la mission, pas seulement du poste.";

export function NeedThread({ messages, busy, onChoice, onRetry, intro }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const first = messages[0];
  const legacy = first?.role === "assistant" && first.kind === "greeting";
  const latest = latestReply(messages);
  const opening = intro ?? (messages.length === 0 ? OPENING : undefined);
  const userText = (id: string) => {
    const m = messages.find((x) => x.id === id);
    return m && m.role === "user" ? m.text : "";
  };

  return (
    <div
      ref={ref}
      className="nd-thread"
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
    >
      {opening && (
        <div className="nd-ai">
          <Mark />
          <div className="nd-ai__body">
            <p>{opening}</p>
          </div>
        </div>
      )}
      {messages.map((m) => {
        if (m.role === "user")
          return (
            <div key={m.id} className="nd-me">
              {m.text}
            </div>
          );
        if (m.kind === "greeting")
          return (
            <div key={m.id} className="nd-ai">
              <Mark />
              <div className="nd-ai__body">
                {/* REC-213: never a literal template; « Bonjour. » alone without a first name. */}
                <p>{m.firstName ? `Bonjour ${m.firstName}.` : "Bonjour."}</p>
              </div>
            </div>
          );
        // Refinements of a launched campaign are shown in the « Affiner » panel only.
        if (m.kind === "refine") return null;
        return (
          <NeedReply
            key={m.id}
            message={m}
            legacy={legacy}
            latest={m.id === latest?.id}
            busy={busy}
            onChoice={onChoice}
            onRetry={m.replyTo ? () => onRetry(m.id, userText(m.replyTo)) : undefined}
          />
        );
      })}
    </div>
  );
}

/**
 * Screen readers hear each reply once it is complete (not word by word while it streams),
 * with its one-click answers.
 */
export function ReplyAnnouncer({ messages }: { messages: Message[] }) {
  const last = latestReply(messages);
  let text = "";
  if (last && last.status === "done" && last.text) {
    text = `${last.challenge ? "Je challenge le besoin. " : ""}${stripMarks(last.text).replace(/\s+/g, " ").trim()}`;
    if (last.choices?.length) text += ` Réponses en un clic : ${last.choices.join(", ")}.`;
  }
  return (
    <div className="sr-only" aria-live="polite">
      {text}
    </div>
  );
}
