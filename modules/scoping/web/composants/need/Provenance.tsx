import { Fragment } from "react";
import { PROVENANCE_LABEL, PROVENANCE_LEGEND, saidBy, type NeedOrigin, type Provenance } from "../../../domaine/data/need";

// Speedway 01 · where a line of the need comes from, always in words:
// « dit » (by the recruiter), « déduit » (by the assistant, to confirm), « à éclaircir »,
// « question en cours » (the question the assistant just asked).

export function ProvenancePill({ provenance }: { provenance: Provenance }) {
  return <span className={`nd-pill nd-pill--${provenance}`}>{PROVENANCE_LABEL[provenance]}</span>;
}

/** « dit par vous · déduit à confirmer · à éclaircir » (« dit en réunion ou par vous » for a need from a meeting). */
export function ProvenanceLegend({ origin }: { origin?: NeedOrigin }) {
  return (
    <span className="nd-legend">
      {PROVENANCE_LEGEND.map(({ provenance, text }, i) => {
        const said = provenance === "said" ? saidBy(origin) : text;
        return (
          <Fragment key={provenance}>
            {i > 0 && " · "}
            <ProvenancePill provenance={provenance} />
            {said && ` ${said}`}
          </Fragment>
        );
      })}
    </span>
  );
}
