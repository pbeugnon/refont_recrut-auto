import { useLayoutEffect, useRef, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { IconAttach, IconJobPosting, IconMic, IconStop } from "./icons";
import { JOB_POSTING_ACCEPT } from "./jobPosting";

// Speedway 01 · 0: « Décrivez la mission » and its toolbar (joindre, Dicter, Parler à l’assistant,
// Commencer). The text is kept exactly as typed (REC-212); the page decides what happens with it.

export type ComposerMode = "describe" | "jobPosting";

const PLACEHOLDER: Record<ComposerMode, string> = {
  describe:
    "Ex. : un PO pour piloter la migration de l’entrepôt de données d’une banque vers le cloud. L’équipe data est en place, il manque quelqu’un pour piloter.",
  jobPosting: "Collez ici le texte de la fiche de poste, ou déposez le fichier.",
};

const LABEL: Record<ComposerMode, string> = {
  describe: "Décrivez la mission",
  jobPosting: "Collez la fiche de poste",
};

export interface DictationControl {
  supported: boolean;
  listening: boolean;
  onToggle: () => void;
}

interface Props {
  mode: ComposerMode;
  value: string;
  onChange: (value: string) => void;
  /** « Commencer » (also Ctrl/Cmd + Entrée). */
  onStart: () => void;
  /** « Parler à l’assistant ». */
  onTalk: () => void;
  /** A file joined with the paperclip. */
  onFile: (file: File) => void;
  /** A PDF or Word file this demo does not read: its name stays shown until removed. */
  unreadFile?: string;
  onRemoveFile: () => void;
  dictation: DictationControl;
  inputRef: RefObject<HTMLTextAreaElement>;
}

export function MissionComposer({ mode, value, onChange, onStart, onTalk, onFile, unreadFile, onRemoveFile, dictation, inputRef }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const empty = !value.trim();

  // Grows with the text (a pasted job posting), up to about half the screen, then scrolls.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "";
    const max = Math.max(180, Math.round(window.innerHeight * 0.45));
    if (el.scrollHeight > el.clientHeight + 1) el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [value, inputRef]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!empty) onStart();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!empty) onStart();
    }
  };

  return (
    <form className="ar-box" onSubmit={submit}>
      <label htmlFor="ar-in" className="sr-only">
        {LABEL[mode]}
      </label>
      <textarea
        id="ar-in"
        ref={inputRef}
        className="ar-input"
        rows={4}
        value={value}
        placeholder={PLACEHOLDER[mode]}
        aria-describedby="ar-hint"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />

      {unreadFile && (
        <div className="ar-file">
          <IconJobPosting />
          <span className="ar-file__text">
            <b>{unreadFile}</b> Cette démo ne lit pas le contenu des PDF ni des fichiers Word : collez le texte de la fiche ci-dessus.
          </span>
          <button type="button" className="row-btn row-btn--link ar-file__remove" aria-label={`Retirer ${unreadFile}`} onClick={onRemoveFile}>
            Retirer
          </button>
        </div>
      )}

      <div className="ar-tools">
        <div className="ar-tools__group">
          <button type="button" className="ar-tool ar-tool--icon" aria-label="Joindre une fiche de poste" title="Joindre une fiche de poste" onClick={() => fileInput.current?.click()}>
            <IconAttach />
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={JOB_POSTING_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onFile(file);
            }}
          />
          {dictation.supported ? (
            <button type="button" className={dictation.listening ? "ar-tool is-listening" : "ar-tool"} onClick={dictation.onToggle}>
              {dictation.listening ? <IconStop /> : <IconMic />}
              {dictation.listening ? "Arrêter la dictée" : "Dicter"}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="ar-tool"
                aria-disabled="true"
                aria-describedby="ar-no-dictation"
                title="La dictée n’est pas disponible dans ce navigateur."
                onClick={dictation.onToggle}
              >
                <IconMic />
                Dicter
              </button>
              <span id="ar-no-dictation" className="sr-only">
                Indisponible dans ce navigateur
              </span>
            </>
          )}
          <button type="button" className="ar-tool ar-tool--voice" onClick={onTalk}>
            <span className="ar-voice-dot" aria-hidden="true" />
            Parler à l’assistant
          </button>
        </div>
        <span id="ar-hint" className="ar-hint">
          Le titre exact compte moins que la mission.
        </span>
        <button type="submit" className="btn btn--primary ar-start" disabled={empty} aria-keyshortcuts="Control+Enter Meta+Enter">
          Commencer
        </button>
      </div>
    </form>
  );
}
