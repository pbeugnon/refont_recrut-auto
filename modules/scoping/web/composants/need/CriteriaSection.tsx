import { CRITERION_STATE_LABEL, type Need } from "../../../domaine/data/need";
import { FIELD_BY_KEY, OPTIONAL_FIELDS, REQUIRED_FIELDS, type FieldDef } from "../../../../../packages/socle/domaine/data/fields";
import { REQUIRED_ORDER } from "../../../domaine/scoping/need/criteria";

/** The essential fields in the order the assistant asks them (contract first). */
const ESSENTIALS = REQUIRED_ORDER.map((key) => FIELD_BY_KEY[key]);

// Speedway 01 · « Critères de recherche »: the 11 fields of the search as the assistant qualifies
// them after the mission (lib/scoping/need/criteria.ts), the same in writing and aloud. The six
// essential ones are always listed (« à préciser » until said); the optional ones once qualified.
// States in words: « dit », « déduit · à confirmer », « à vérifier », « peu importe », « question en cours ».

const PILL: Record<string, string> = {
  said: "nd-pill nd-pill--said",
  deduced: "nd-pill nd-pill--deduced",
  toCheck: "nd-pill nd-pill--unclear",
  any: "nd-pill nd-pill--said",
  asking: "nd-pill nd-pill--asking",
  empty: "nd-pill nd-pill--unclear",
};

export function CriteriaSection({ need, headingId }: { need: Need; headingId: string }) {
  const criteria = need.criteria;
  if (!criteria) return null;
  const at = (f: FieldDef) => criteria.items.find((c) => c.key === f.key);
  const asking = new Set(criteria.done ? [] : criteria.pending);
  const optional = OPTIONAL_FIELDS.filter((f) => at(f) || asking.has(f.key));
  const essentials = REQUIRED_FIELDS.filter((f) => at(f) && at(f)!.state !== "deduced").length;

  const row = (f: FieldDef) => {
    const c = at(f);
    const pending = asking.has(f.key);
    const state = pending && (!c || c.state === "deduced") ? "asking" : (c?.state ?? "empty");
    const label = state === "asking" ? "question en cours" : state === "empty" ? "à préciser" : CRITERION_STATE_LABEL[c!.state];
    return (
      <div key={f.key} className={pending ? "nd-fact is-asking" : "nd-fact"}>
        <dt className="nd-fact__label">{f.label}</dt>
        <dd className={c ? "nd-fact__value" : "nd-fact__value is-empty"}>{c ? c.value : "—"}</dd>
        <dd className="nd-fact__src">
          <span className={PILL[state]}>{label}</span>
        </dd>
      </div>
    );
  };

  return (
    <section aria-labelledby={headingId} className="nd-section nd-section--criteria">
      <div className="nd-section__head">
        <h2 id={headingId} className="nd-h2">
          Critères de recherche
        </h2>
        <span className="nd-note">
          {essentials} sur {REQUIRED_FIELDS.length} essentiels confirmés
        </span>
      </div>
      <dl className="nd-facts" aria-live="polite">
        {ESSENTIALS.map(row)}
      </dl>
      {optional.length > 0 && (
        <>
          <h3 className="nd-h3">Idéalement</h3>
          <dl className="nd-facts">{optional.map(row)}</dl>
        </>
      )}
    </section>
  );
}
