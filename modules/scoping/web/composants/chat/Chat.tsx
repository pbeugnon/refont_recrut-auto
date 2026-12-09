import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { FIELD_BY_KEY } from "../../../../../packages/socle/domaine/data/fields";
import type { Message } from "../../../../../packages/socle/domaine/data/types";
import { IconError, IconSend } from "../../../../../packages/socle/web/composants/Icons";

type Reply = Extract<Message, { kind: "reply" }>;

function Dots({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label} className="dots">
      <span />
      <span />
      <span />
    </span>
  );
}

export function Greeting({ firstName, compact }: { firstName?: string; compact?: boolean }) {
  return (
    <div className="msg-assistant">
      <span aria-hidden="true" className="avatar-r">
        r
      </span>
      <div className="msg-assistant__body">
        {/* REC-213: never a literal template; "Bonjour." alone without a first name. */}
        <p className="t-section">{firstName ? `Bonjour ${firstName}.` : "Bonjour."}</p>
        {!compact && (
          <p className="muted" style={{ margin: 0 }}>
            Racontez-moi la personne que vous cherchez, avec vos mots. J’écris son portrait{" "}
            <span className="only-wide">à droite</span>
            <span className="only-narrow">au-dessus</span> pendant que vous parlez.
          </p>
        )}
      </div>
    </div>
  );
}

export function UserBubble({ text }: { text: string }) {
  return <div className="msg-user">{text}</div>;
}

/** The recap of understood fields is a message of the thread, in chips (REC-214). Also shown in the
 * Speedway thread for conversations started before Speedway (components/chat/NeedThread.tsx). */
export function Recap({ items }: { items: Reply["recap"] }) {
  if (items.length === 0) return null;
  return (
    <div className="recap">
      <span className="t-note muted">J’ai noté</span>
      {items.map((r) => (
        <span key={r.key} className="recap__chip">
          <b>{FIELD_BY_KEY[r.key].label}</b> {r.value}
        </span>
      ))}
    </div>
  );
}

export function AssistantReply({ message, onRetry }: { message: Reply; onRetry?: () => void }) {
  const { status, text, recap } = message;
  return (
    <div className="msg-assistant">
      <span aria-hidden="true" className="avatar-r">
        r
      </span>
      <div className="msg-assistant__body" style={{ gap: 10 }}>
        <Recap items={recap} />
        {status === "reading" && recap.length === 0 && (
          <span className="reading">
            <Dots label="L’assistant lit votre message" />
            <span className="t-note muted">Je lis votre message</span>
          </span>
        )}
        {text && <p style={{ margin: 0 }}>{text}</p>}
        {(status === "streaming" || (status === "reading" && recap.length > 0)) && <Dots label="L’assistant écrit" />}
        {status === "error" && (
          <div className="msg-error" role="alert">
            <IconError />
            <div className="msg-error__body">
              <span>
                <b>Je n’ai pas pu lire ce message.</b> Rien n’est perdu : votre texte et le portrait sont conservés.
              </span>
              {onRetry && (
                <button className="btn btn--primary btn--small" onClick={onRetry}>
                  Réessayer
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function MessageList({
  messages,
  onRetry,
  compactGreeting,
}: {
  messages: Message[];
  onRetry: (replyId: string, text: string) => void;
  compactGreeting?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const userText = (id: string) => {
    const m = messages.find((x) => x.id === id);
    return m && m.role === "user" ? m.text : "";
  };

  return (
    <div
      ref={ref}
      className="thread"
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
    >
      {messages.map((m) => {
        if (m.role === "user") return <UserBubble key={m.id} text={m.text} />;
        if (m.kind === "greeting") return <Greeting key={m.id} firstName={m.firstName} compact={compactGreeting} />;
        // Refinements of a launched campaign are shown in the « Affiner » panel only.
        if (m.kind === "refine") return null;
        return <AssistantReply key={m.id} message={m} onRetry={m.replyTo ? () => onRetry(m.id, userText(m.replyTo)) : undefined} />;
      })}
    </div>
  );
}

export interface ComposerHandle {
  cite: (text: string) => void;
}

interface ComposerProps {
  busy: boolean;
  onSend: (text: string) => void;
  placeholder?: string;
}

export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer({ busy, onSend, placeholder }, ref) {
  const [value, setValue] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({
    cite(text) {
      setValue((v) => (v.trim() ? `${v.trimEnd()} ${text}` : text));
      requestAnimationFrame(() => {
        const el = area.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
    },
  }));

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const fit = () => {
      // Empty: back to one row (the placeholder must not drive the height).
      el.style.height = "";
      if (el.value) el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el.parentElement ?? el);
    return () => observer.disconnect();
  }, [value]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || !value.trim()) return;
    onSend(value);
    setValue("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form className="composer" onSubmit={submit}>
      <label htmlFor="rc-msg" className="sr-only">
        Votre message
      </label>
      <div className="composer__box">
        <textarea
          id="rc-msg"
          ref={area}
          rows={1}
          value={value}
          placeholder={placeholder ?? "Répondez ou corrigez, avec vos mots…"}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          autoFocus
        />
        <button type="submit" className="composer__send" aria-label="Envoyer" disabled={busy || !value.trim()}>
          <IconSend />
        </button>
      </div>
    </form>
  );
});
