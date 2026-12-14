import { useEffect, useId, useRef, useState } from "react";
import type { MeetingPerson } from "../../../domaine/data/meeting";
import { captureSupported, whisperAvailable } from "../../../../../packages/socle/domaine/voix/whisper";

// Speedway 01c · « Réunion en direct (test) »: who is in the meeting, then the recording starts on this
// computer's microphone. The names help the transcript (Whisper spells them right) and name who speaks;
// nobody is recorded before the recruiter confirms that everyone present accepted.

export interface LiveFormValue {
  title: string;
  client?: string;
  participants: MeetingPerson[];
}

interface Row {
  key: number;
  name: string;
  role: string;
  external: boolean;
}

let next = 1;
const blank = (external = true): Row => ({ key: next++, name: "", role: "", external });

export function LiveForm({ org, onStart }: { org: string; onStart: (value: LiveFormValue) => void }) {
  const uid = useId();
  const [title, setTitle] = useState("Réunion de cadrage");
  const [client, setClient] = useState("");
  const [rows, setRows] = useState<Row[]>(() => [blank()]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [voice, setVoice] = useState<"checking" | "ready" | "nokey" | "nomic">("checking");
  const added = useRef<number | null>(null);

  useEffect(() => {
    if (!captureSupported()) {
      setVoice("nomic");
      return;
    }
    let alive = true;
    void whisperAvailable().then((ok) => alive && setVoice(ok ? "ready" : "nokey"));
    return () => {
      alive = false;
    };
  }, []);

  // A row just added: its name field takes the focus.
  useEffect(() => {
    if (added.current === null) return;
    document.getElementById(`${uid}-name-${added.current}`)?.focus();
    added.current = null;
  }, [rows, uid]);

  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => {
    const row = blank(rows.at(-1)?.external ?? true);
    added.current = row.key;
    setRows((rs) => [...rs, row]);
  };
  const remove = (key: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : [blank()]));

  const start = () => {
    if (!consent) {
      setError("Confirmez que toutes les personnes présentes ont accepté l’enregistrement.");
      document.getElementById(`${uid}-consent`)?.focus();
      return;
    }
    if (!title.trim()) {
      setError("Donnez un nom à la réunion.");
      document.getElementById(`${uid}-title`)?.focus();
      return;
    }
    const people = rows.filter((r) => r.name.trim());
    onStart({
      title: title.trim(),
      ...(client.trim() ? { client: client.trim() } : {}),
      participants: people.map((r, i) => ({
        id: `p${i + 1}`,
        name: r.name.trim().replace(/\s+/g, " "),
        ...(r.role.trim() ? { role: r.role.trim() } : {}),
        ...(r.external ? { external: true } : { org }),
        ...(i === 0 && r.external ? { lead: true } : {}),
      })),
    });
  };

  const blocked = voice === "nomic" || voice === "nokey";

  return (
    <section className="rc-card rc-liveform" aria-labelledby={`${uid}-t`}>
      <h2 id={`${uid}-t`} className="rc-h2">
        La réunion
      </h2>
      <div className="rc-liveform__pair">
        <label className="rc-liveform__field">
          <span className="rc-liveform__label">Nom de la réunion</span>
          <input id={`${uid}-title`} className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="rc-liveform__field">
          <span className="rc-liveform__label">
            Client <span className="rc-note">(facultatif)</span>
          </span>
          <input className="field-input" value={client} onChange={(e) => setClient(e.target.value)} autoComplete="organization" />
        </label>
      </div>

      <fieldset className="rc-liveform__people">
        <legend className="rc-liveform__label">Les personnes présentes, en plus de vous</legend>
        <ul role="list" className="rc-liveform__rows">
          {rows.map((r, i) => (
            <li key={r.key} className="rc-liveform__row">
              <input
                id={`${uid}-name-${r.key}`}
                className="field-input"
                placeholder="Prénom et nom"
                aria-label={`Personne ${i + 1} : prénom et nom`}
                value={r.name}
                autoComplete="off"
                onChange={(e) => set(r.key, { name: e.target.value })}
              />
              <input
                className="field-input"
                placeholder="Rôle (facultatif)"
                aria-label={`Personne ${i + 1} : rôle`}
                value={r.role}
                autoComplete="off"
                onChange={(e) => set(r.key, { role: e.target.value })}
              />
              <label className="rc-liveform__check">
                <input type="checkbox" checked={r.external} onChange={(e) => set(r.key, { external: e.target.checked })} />
                <span>Côté client</span>
              </label>
              <button type="button" className="btn btn--quiet btn--small" onClick={() => remove(r.key)} aria-label={`Retirer la personne ${i + 1}${r.name ? ` (${r.name})` : ""}`}>
                Retirer
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--secondary btn--small rc-liveform__add" onClick={add}>
          Ajouter une personne
        </button>
      </fieldset>

      <label className="rc-liveform__consent">
        <input id={`${uid}-consent`} type="checkbox" checked={consent} onChange={(e) => (setConsent(e.target.checked), setError(""))} aria-describedby={error ? `${uid}-err` : undefined} />
        <span>Toutes les personnes présentes ont accepté que la réunion soit enregistrée et transcrite.</span>
      </label>
      {error && (
        <p id={`${uid}-err`} className="rc-liveform__error" role="alert">
          {error}
        </p>
      )}

      <div className="rc-liveform__actions">
        <button type="button" className="btn btn--primary" onClick={start} aria-disabled={blocked || undefined} disabled={blocked}>
          Démarrer l’enregistrement
        </button>
        <span className="rc-note">
          {voice === "nomic"
            ? "Ce navigateur ne peut pas utiliser le micro : ouvrez Speedway dans Chrome ou Edge."
            : voice === "nokey"
              ? "La transcription n’est pas disponible sur ce poste (clé Groq absente)."
              : "Le micro de cet ordinateur enregistre la réunion. Le son n’est jamais conservé : seule la transcription l’est."}
        </span>
      </div>
    </section>
  );
}
