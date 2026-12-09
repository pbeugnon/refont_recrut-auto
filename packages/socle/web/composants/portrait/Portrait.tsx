import type { ReactNode } from "react";
import { FIELDS, OPTIONAL_FIELDS, REQUIRED_FIELDS, countFilled, missingRequired, type FieldDef, type FieldKey } from "../../../domaine/data/fields";
import type { Campaign } from "../../../domaine/data/types";

/** Display-only capitalisation of the job title. The stored value stays as typed (REC-212).
 *  TODO(Q1): confirm the portrait may adjust case when displaying. */
export function displayTitle(title: string | undefined): string | undefined {
  if (!title) return undefined;
  return title.charAt(0).toLocaleUpperCase("fr") + title.slice(1);
}

interface FieldProps {
  def: FieldDef;
  value?: string;
  fresh: boolean;
  extracting: boolean;
  onCite?: (def: FieldDef, value?: string) => void;
}

/** One element of the portrait. Five states: filled, understood just now, extracting,
 *  required empty (dashes), optional empty (dots). The status is always written (REC-210, REC-211). */
export function PortraitField({ def, value, fresh, extracting, onCite }: FieldProps) {
  const marker = def.required ? "REQUIS" : "FACULTATIF";
  const label = `${def.label.toLocaleUpperCase("fr")} · ${marker}${fresh ? " · À L’INSTANT" : ""}`;
  const state = extracting ? "extracting" : value ? (fresh ? "fresh" : "filled") : def.required ? "empty-required" : "empty-optional";

  let content: ReactNode;
  if (extracting) content = <span className="skeleton pf__skeleton" aria-label="En cours de lecture" />;
  else if (value) content = value;
  else content = def.required ? "à préciser" : "peu importe";

  const className = `pf pf--${state} ${def.required ? "pf--required" : "pf--optional"}`;
  const inner = (
    <>
      <span className="pf__label">{label}</span>
      <span className="pf__value">{content}</span>
    </>
  );

  if (!onCite) return <span className={className}>{inner}</span>;
  return (
    <button
      type="button"
      className={className}
      onClick={() => onCite(def, value)}
      aria-label={`${def.label}, ${marker.toLowerCase()} : ${value ?? (def.required ? "à préciser" : "peu importe")}. Corriger dans la conversation`}
    >
      {inner}
    </button>
  );
}

function Sentence({ defs, campaign, onCite }: { defs: FieldDef[]; campaign: Campaign; onCite?: FieldProps["onCite"] }) {
  return (
    <p className="portrait__sentence">
      {defs.map((def, i) => (
        <span key={def.key} className="portrait__pair">
          <span className="portrait__lead">{def.lead}</span>
          <PortraitField
            def={def}
            value={campaign.fields[def.key]}
            fresh={campaign.freshKeys.includes(def.key)}
            extracting={campaign.extractingKeys.includes(def.key)}
            onCite={onCite}
          />
          {i === defs.length - 1 && <span className="portrait__period">.</span>}
        </span>
      ))}
    </p>
  );
}

export function portraitProgress(campaign: Campaign) {
  const filled = countFilled(campaign.fields);
  const missing = missingRequired(campaign.fields).length;
  const text = `${filled} sur ${FIELDS.length}${missing ? ` · encore ${missing} essentiel${missing > 1 ? "s" : ""}` : " · l’essentiel est là"}`;
  return { filled, missing, text, ratio: filled / FIELDS.length };
}

export function PortraitBody({ campaign, onCite }: { campaign: Campaign; onCite?: FieldProps["onCite"] }) {
  const { filled, text, ratio } = portraitProgress(campaign);
  const title = displayTitle(campaign.title);
  return (
    <div className="portrait__body">
      <div className="portrait__head">
        <div className="portrait__meta">
          <span className="portrait__kicker">LE PORTRAIT · se remplit pendant la conversation</span>
          <span className="t-note muted">{text}</span>
        </div>
        <div className="progress" role="img" aria-label={`${filled} éléments compris sur ${FIELDS.length}`}>
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
        {/* TODO(Q5): the job title is "entered elsewhere" per the handoff; inferred from the chat here. */}
        <h1 className="t-title">{title ? `Un·e ${title}` : <span className="portrait__untitled">Poste à préciser</span>}</h1>
      </div>

      <div className="portrait__group">
        <div className="portrait__group-title">
          L’essentiel <span>· {REQUIRED_FIELDS.length} champs requis</span>
        </div>
        <Sentence defs={REQUIRED_FIELDS} campaign={campaign} onCite={onCite} />
      </div>
      <div className="portrait__group">
        <div className="portrait__group-title">
          Idéalement <span>· {OPTIONAL_FIELDS.length} champs facultatifs</span>
        </div>
        <Sentence defs={OPTIONAL_FIELDS} campaign={campaign} onCite={onCite} />
      </div>
    </div>
  );
}

/** Announces fields as they are understood, for screen readers. */
export function PortraitAnnouncer({ campaign }: { campaign: Campaign }) {
  const fresh = campaign.freshKeys
    .map((k: FieldKey) => {
      const def = FIELDS.find((f) => f.key === k);
      return def ? `${def.label} : ${campaign.fields[k]}` : "";
    })
    .join(", ");
  return (
    <div className="sr-only" aria-live="polite">
      {fresh ? `Compris : ${fresh}` : ""}
    </div>
  );
}
