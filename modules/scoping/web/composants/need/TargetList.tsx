import { FIT_LABEL, type TargetProfile } from "../../../domaine/data/need";

// Speedway 01 · « Qui peut tenir ce rôle · classés pour cette mission »: one checkbox card per
// target profile, in the assistant's order. The whole card is the label (large target); the
// checkbox is named « Cibler … » and described by the card's text, its fit and its counts.

const IconRaised = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <path d="M5 8.5V1.8M2.2 4.5 5 1.7l2.8 2.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const COUNT = new Intl.NumberFormat("fr-FR");

export function formatCount(n: number): string {
  return COUNT.format(n);
}

function TargetTag({ tag }: { tag: NonNullable<TargetProfile["tag"]> }) {
  if (tag.kind === "raised")
    return (
      <span className="nd-raised">
        <IconRaised />
        {tag.text}
      </span>
    );
  if (tag.kind === "planB") return <span className="nd-planb">{tag.text}</span>;
  return <span className="nd-pill nd-pill--deduced">{tag.text}</span>;
}

interface RowProps {
  target: TargetProfile;
  /** Profiles of the base for this target (useNeedCounts). */
  inBase: number;
  /** « ~N au total » (useNeedCounts().totals): the market estimate, in proportion to the base count. */
  total: number;
  idBase: string;
  onToggle: () => void;
}

function TargetRow({ target: t, inBase, total, idBase, onToggle }: RowProps) {
  const cls = ["nd-target", t.checked && "is-checked", t.tag?.kind === "discouraged" && "is-discouraged"].filter(Boolean).join(" ");
  return (
    <label className={cls}>
      <input
        type="checkbox"
        className="nd-target__check"
        checked={t.checked}
        onChange={onToggle}
        aria-label={`Cibler ${t.title}`}
        aria-describedby={`${idBase}-d ${idBase}-f ${idBase}-n`}
      />
      <span className="nd-target__main" id={`${idBase}-d`}>
        <span className="nd-target__head">
          <b className="nd-target__title">{t.title}</b>
          {t.tag && <TargetTag tag={t.tag} />}
        </span>
        <span className="nd-target__pitch">
          {t.pitch}
          {t.risk && (
            <>
              {" "}
              <span className="nd-note">{t.risk}</span>
            </>
          )}
        </span>
      </span>
      <span className="nd-fit" id={`${idBase}-f`}>
        <span className="nd-fit__bars" aria-hidden="true">
          {[1, 2, 3, 4].map((i) => (
            <i key={i} className={i <= t.fit ? "is-on" : undefined} />
          ))}
        </span>
        <span className="nd-fit__label">{FIT_LABEL[t.fit]}</span>
      </span>
      <span className="nd-pool" id={`${idBase}-n`}>
        <b>{formatCount(inBase)}</b>
        <span className="nd-note">en base</span>
        {total > 0 && <span className="nd-note nd-pool__total">~{formatCount(total)} au total</span>}
      </span>
    </label>
  );
}

interface Props {
  targets: TargetProfile[];
  perTarget: Record<string, number>;
  /** Market estimates per target (useNeedCounts().totals). */
  totals: Record<string, number>;
  /** Fallback count of a target the base did not answer for. */
  fallback: (t: TargetProfile) => number;
  /** Unique prefix for the ids of this list (useId of the sheet). */
  uid: string;
  labelledBy: string;
  onToggle: (targetId: string) => void;
}

export function TargetList({ targets, perTarget, totals, fallback, uid, labelledBy, onToggle }: Props) {
  return (
    <div className="nd-targets" role="group" aria-labelledby={labelledBy}>
      {targets.map((t) => (
        <TargetRow
          key={t.id}
          target={t}
          inBase={perTarget[t.id] ?? fallback(t)}
          total={totals[t.id] ?? Math.max(t.total, perTarget[t.id] ?? fallback(t))}
          idBase={`${uid}-t-${t.id.replace(/[^\w-]/g, "_")}`}
          onToggle={() => onToggle(t.id)}
        />
      ))}
    </div>
  );
}
