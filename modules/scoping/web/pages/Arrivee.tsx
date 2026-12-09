import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "../../../../packages/socle/web/composants/AppShell";
import { ArriveeAside } from "../composants/arrivee/ArriveeAside";
import { IconJobPosting, IconQuote } from "../composants/arrivee/icons";
import { readJobPosting } from "../composants/arrivee/jobPosting";
import { MissionComposer } from "../composants/arrivee/MissionComposer";
import { ReusePicker } from "../composants/arrivee/ReusePicker";
import { StartModes, type StartMode } from "../composants/arrivee/StartModes";
import { useDictation } from "../composants/arrivee/useDictation";
import { useToast } from "../../../../packages/socle/web/composants/Toast";
import { emptyNeed, type Need } from "../../domaine/data/need";
import { newId, useStore } from "../../../../packages/socle/web/data/store";

// Speedway 01 · 0 · Arrivée sur Nouvelle campagne (avant d’écrire).
// Reference: .reference/speedway/dc/01-01-0-Arrivee-sur-Nouvelle-campagne-avant-decrire.dc.html,
// small screens: 15-Petit-ecran-Creation.dc.html.
//
// Nothing is created by opening this page: the campaign is created by « Commencer », « Parler à
// l’assistant » or the choice of a campaign to reuse, and opens where its scoping goes on.

const EXAMPLES = [
  "Un·e DAF pour structurer la consolidation d’un groupe qui vient d’entrer en bourse",
  "Quelqu’un pour reprendre une équipe data de six personnes qui manque de cap",
  "Un renfort de 6 mois pour livrer une refonte d’application mobile avant l’été",
  "Un·e responsable commercial·e pour ouvrir le marché allemand",
];

const LISTENING = "Dictée en cours : parlez, le texte s’inscrit au fur et à mesure.";

/** The words dictated after what was already written. */
function joinSpoken(before: string, spoken: string): string {
  if (!spoken) return before;
  if (!before) return spoken;
  return /\s$/.test(before) ? `${before}${spoken}` : `${before} ${spoken}`;
}

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes("Files");
}

export function Arrivee() {
  const { dispatch } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState<StartMode>("describe");
  const [text, setText] = useState("");
  const [unreadFile, setUnreadFile] = useState<string>();
  const [notice, setNotice] = useState("");
  const [dropping, setDropping] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const opening = useRef(false);
  const dragDepth = useRef(0);
  const dragTimer = useRef<number>();
  const beforeDictation = useRef("");

  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => () => window.clearTimeout(dragTimer.current), []);

  // On arrival the textarea has the focus (the page opens on « Décrire la mission »). Only then: a
  // tile pressed later keeps the focus where it is.
  useEffect(() => {
    input.current?.focus();
  }, []);

  // After an example or a file filled the textarea (and the composer is on screen): caret at the end.
  useEffect(() => {
    const el = input.current;
    if (!focusRequest || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [focusRequest]);
  const focusInput = () => setFocusRequest((n) => n + 1);

  const dictation = useDictation((spoken) => setText(joinSpoken(beforeDictation.current, spoken)), setNotice);

  /** Creates the campaign with its need and opens the screen where its scoping goes on. */
  const open = (need: Need, path: (id: string) => string, state?: { first: string }, title?: string) => {
    if (opening.current) return;
    opening.current = true;
    dictation.release();
    const id = newId("c");
    dispatch({ type: "create", id, need, ...(title ? { title } : {}) });
    navigate(path(id), state ? { state } : undefined);
  };

  // « Commencer »: 01 sends the text exactly as typed as the first message.
  const start = () => {
    if (!text.trim()) return;
    open(emptyNeed(mode === "jobPosting" ? "jobPosting" : "written"), (id) => `/campagnes/${id}/cadrage`, { first: text });
  };

  // « Parler à l’assistant »: the voice version of 01. What was already typed goes along.
  const talk = () => open(emptyNeed("voice"), (id) => `/campagnes/${id}/cadrage/vocal`, text.trim() ? { first: text } : undefined);

  const reuse = (need: Need) => open(need, (id) => `/campagnes/${id}/cadrage`, undefined, need.name);

  const changeMode = (next: StartMode) => {
    if (next === "reuse") dictation.release();
    setMode(next);
    setNotice("");
  };

  const edit = (value: string) => {
    // Typing during a dictation: the recruiter takes over, nothing more is written for them.
    if (dictation.listening) dictation.release();
    setText(value);
  };

  // Focus stays on the button: pressing it again stops the dictation.
  const toggleDictation = () => {
    if (!dictation.supported) {
      setNotice("La dictée n’est pas disponible dans ce navigateur.");
      return;
    }
    if (dictation.listening) {
      dictation.stop();
      return;
    }
    beforeDictation.current = text;
    setNotice("");
    dictation.start();
  };

  const pickExample = (example: string) => {
    const previous = text;
    dictation.release();
    setMode("describe");
    setText(example);
    setNotice("");
    if (previous.trim() && !EXAMPLES.includes(previous)) {
      toast({ text: "Votre texte a été remplacé par l’exemple.", action: { label: "Annuler", onClick: () => setText(previous) } });
    }
    focusInput();
  };

  const takeFile = async (file: File) => {
    dictation.release();
    setMode("jobPosting");
    const read = await readJobPosting(file);
    switch (read.kind) {
      case "text":
        setText((before) => (before.trim() ? `${before.replace(/\s+$/, "")}\n\n${read.text}` : read.text));
        setNotice(`Texte de « ${file.name} » repris ci-dessus.`);
        focusInput();
        break;
      case "unread":
        setUnreadFile(file.name);
        setNotice("");
        break;
      case "empty":
        setNotice(`« ${file.name} » est vide.`);
        break;
      case "tooLong":
        setNotice(`« ${file.name} » est trop long pour une fiche de poste : collez-en le texte.`);
        break;
      case "unsupported":
        setNotice("Ce type de fichier ne peut pas être lu : joignez un .txt ou un .md, ou collez le texte de la fiche.");
        break;
    }
  };

  // A file dropped anywhere on the page is a job posting (« déposez un PDF, un Word »).
  const endDrag = () => {
    dragDepth.current = 0;
    window.clearTimeout(dragTimer.current);
    setDropping(false);
  };
  const drag = {
    onDragEnter: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current += 1;
      setDropping(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) endDrag();
    },
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setDropping(true);
      // A drag cancelled with Échap may not say it left: without dragover for a second, it is over.
      window.clearTimeout(dragTimer.current);
      dragTimer.current = window.setTimeout(endDrag, 1000);
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      endDrag();
      const file = e.dataTransfer.files[0];
      if (file) void takeFile(file);
    },
  };

  const shownNotice = dictation.listening ? LISTENING : notice;

  return (
    <AppShell
      mobileTitle="Nouveau projet"
      header={
        <nav aria-label="Fil d’Ariane" className="breadcrumb">
          <Link to="/campagnes">Projets</Link>
          <span aria-hidden="true" className="ar-crumb-sep">
            ›
          </span>
          <span aria-current="page">Nouveau projet</span>
        </nav>
      }
    >
      <main className="page" {...drag}>
        <div className="ar-layout">
          <section aria-labelledby="ar-t" className="ar-main">
            <div className="ar-hello">
              <span aria-hidden="true" className="avatar-r ar-mark">
                r
              </span>
              <span className="ar-caps ar-caps--assistant">Nouveau projet</span>
            </div>
            <h1 id="ar-t" className="ar-title">
              Parlez-moi de la mission, pas seulement du poste.
            </h1>
            <p className="ar-lead">
              Je vous pose quelques questions pour comprendre ce qu’il faut vraiment, je vous dis qui peut le faire, et combien de profils de votre base
              correspondent déjà.
            </p>

            <StartModes mode={mode} onChange={changeMode} />

            <div className="ar-compose">
              <div className="ar-compose__zone">
                {mode === "reuse" ? (
                  <ReusePicker onPick={reuse} onNotice={setNotice} />
                ) : (
                  <MissionComposer
                    mode={mode}
                    value={text}
                    onChange={edit}
                    onStart={start}
                    onTalk={talk}
                    onFile={(file) => void takeFile(file)}
                    unreadFile={unreadFile}
                    onRemoveFile={() => setUnreadFile(undefined)}
                    dictation={{ supported: dictation.supported, listening: dictation.listening, onToggle: toggleDictation }}
                    inputRef={input}
                  />
                )}
                {dropping && (
                  <div className="ar-drop" aria-hidden="true">
                    <IconJobPosting />
                    Déposez la fiche de poste ici
                  </div>
                )}
              </div>
              <p className="ar-notice" role="status">
                {shownNotice}
              </p>
            </div>

            <div className="ar-examples">
              <span id="ar-examples-t" className="ar-caps">
                Ou inspirez-vous d’un exemple
              </span>
              <div role="group" aria-labelledby="ar-examples-t" className="ar-examples__grid">
                {EXAMPLES.map((example) => (
                  <button key={example} type="button" className="ar-example" onClick={() => pickExample(example)}>
                    <IconQuote />
                    {example}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <ArriveeAside />
        </div>
      </main>
    </AppShell>
  );
}
