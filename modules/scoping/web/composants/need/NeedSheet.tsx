import { useId } from "react";
import { useNavigate } from "react-router-dom";
import { checkedTargets, emptyNeed, experienceLabel, inBaseFor, type Need, type NeedLine } from "../../../domaine/data/need";
import { useStore } from "../../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { useNeedCounts, type NeedCounts } from "../../../../sourcing/web/lib/base/needCounts";
import { displayTitle } from "../../../../../packages/socle/web/composants/portrait/Portrait";
import { CriteriaSection } from "./CriteriaSection";
import { ExperienceRange, rangeMarker } from "./ExperienceRange";
import { exchangeStart, isFresh } from "./fresh";
import { ProvenanceLegend, ProvenancePill } from "./Provenance";
import { TargetList, formatCount } from "./TargetList";
import { needValidation } from "./validation";

// Speedway 01 · « Le besoin, tel que je le comprends »: the right-hand sheet of the scoping, the same
// in the written conversation (02-01…) and in the voice one (08-01… « même fiche »). Headline, « La
// mission » with provenance pills, « Expérience attendue » (two handles), the ranked target
// profiles with their counts in the base, then « Valider les N profils cibles ».
// The sheet is its own scroll container: give it a parent of bounded height (flex or grid).

export interface NeedSheetProps {
  campaign: Campaign;
  /** « Valider les N profils cibles »: opens 01b by default (/campagnes/:id/lancement). */
  onValidate?: () => void;
  /** "voice": inside the voice conversation (08), same content. */
  variant?: "page" | "voice";
}

const EMPTY_NEED = emptyNeed();

export function NeedSheet({ campaign, onValidate, variant = "page" }: NeedSheetProps) {
  const navigate = useNavigate();
  const { dispatch } = useStore();
  const uid = useId();
  const need = campaign.need ?? EMPTY_NEED;
  const counts = useNeedCounts(campaign.need);
  const since = exchangeStart(campaign);
  const headline = need.headline ?? need.name ?? displayTitle(campaign.title);
  const checked = checkedTargets(need).length;

  const validate = () => {
    if (checked === 0) return;
    if (onValidate) onValidate();
    else navigate(`/campagnes/${campaign.id}/lancement`);
  };

  return (
    <section
      aria-label="Le besoin tel que je le comprends"
      className={`nd-sheet nd-sheet--${variant}${counts.loading ? " is-counting" : ""}`}
    >
      <div className="nd-sheet__head">
        <span className="nd-kicker">Le besoin, tel que je le comprends</span>
        <h1 className={headline ? "nd-headline" : "nd-headline is-empty"}>{headline ?? "Mission à décrire"}</h1>
      </div>

      <MissionSection need={need} since={since} headingId={`${uid}-mi`} />

      <ExperienceSection
        need={need}
        headingId={`${uid}-xp`}
        onChange={(min, max) => dispatch({ type: "needSetExperience", campaignId: campaign.id, min, max })}
      />

      <section aria-labelledby={`${uid}-pf`} className="nd-section nd-section--targets">
        <div className="nd-section__head">
          <h2 id={`${uid}-pf`} className="nd-h2">
            Qui peut tenir ce rôle · classés pour cette mission
          </h2>
          {need.targets.length > 0 && <span className="nd-note">Cochez les profils à chercher dans le même projet</span>}
        </div>
        {need.targets.length > 0 ? (
          <TargetList
            targets={need.targets}
            perTarget={counts.perTarget}
            totals={counts.totals}
            fallback={(t) => inBaseFor(t, need)}
            uid={uid}
            labelledBy={`${uid}-pf`}
            onToggle={(targetId) => dispatch({ type: "needToggleTarget", campaignId: campaign.id, targetId })}
          />
        ) : (
          <p className="nd-empty">Je classe ici les profils capables de tenir la mission, dès que je l’ai comprise.</p>
        )}
      </section>

      <CriteriaSection need={need} headingId={`${uid}-cr`} />

      <SheetFooter need={need} counts={counts} describedBy={`${uid}-why`} onValidate={validate} />
    </section>
  );
}

// ---------- La mission ----------

function Facts({ lines, since }: { lines: NeedLine[]; since: number }) {
  return (
    <dl className="nd-facts">
      {lines.map((line) => {
        const fresh = isFresh(line, since);
        // A line written again gets a new key: its highlight plays again.
        return (
          <div key={fresh ? `${line.key}@${line.freshAt}` : line.key} className={fresh ? "nd-fact is-fresh" : "nd-fact"}>
            <dt className="nd-fact__label">
              {line.label}
              {fresh && <span className="nd-fact__fresh">à l’instant</span>}
            </dt>
            <dd className="nd-fact__value">{line.value}</dd>
            <dd className="nd-fact__src">
              <ProvenancePill provenance={line.provenance} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Lines in the order they were understood, except the « à éclaircir » ones, which stay last. */
function unclearLast(lines: NeedLine[]): NeedLine[] {
  return [...lines.filter((l) => l.provenance !== "unclear"), ...lines.filter((l) => l.provenance === "unclear")];
}

function MissionSection({ need, since, headingId }: { need: Need; since: number; headingId: string }) {
  const mission = unclearLast(need.lines.filter((l) => l.section !== "conditions" && l.section !== "points"));
  const conditions = unclearLast(need.lines.filter((l) => l.section === "conditions"));
  // The points raised at the end of the brief, and the answers to the recruiter's own questions.
  const points = need.lines.filter((l) => l.section === "points");
  return (
    <section aria-labelledby={headingId} className="nd-section nd-section--mission">
      <div className="nd-section__head">
        <h2 id={headingId} className="nd-h2">
          La mission
        </h2>
        {need.lines.length > 0 && <ProvenanceLegend origin={need.origin} />}
      </div>
      {mission.length > 0 ? <Facts lines={mission} since={since} /> : <p className="nd-empty">Je remplis la fiche au fil de la conversation.</p>}
      {conditions.length > 0 && (
        <>
          <h3 className="nd-h3">Conditions</h3>
          <Facts lines={conditions} since={since} />
        </>
      )}
      {points.length > 0 && (
        <>
          <h3 className="nd-h3">Vos points</h3>
          <Facts lines={points} since={since} />
        </>
      )}
    </section>
  );
}

// ---------- Expérience attendue ----------

function ExperienceSection({ need, headingId, onChange }: { need: Need; headingId: string; onChange: (min: number, max: number) => void }) {
  const range = need.experience;
  const note = [range?.note, range && need.targets.length > 0 ? "Le compteur de profils se met à jour quand vous déplacez le curseur." : undefined]
    .filter(Boolean)
    .join(" ");
  return (
    <section aria-labelledby={headingId} className="nd-xp">
      <div className="nd-xp__head">
        <h2 id={headingId} className="nd-h2">
          Expérience attendue
        </h2>
        {range && (
          <span className="nd-xp__now">
            {range.byAssistant && <span className="nd-pill nd-pill--deduced">proposé par l’assistant · modifiable</span>}
            <b className="nd-xp__value" aria-live="polite">
              {experienceLabel(range)}
            </b>
          </span>
        )}
      </div>
      {range ? (
        <ExperienceRange min={range.min} max={range.max} byAssistant={range.byAssistant} marker={rangeMarker(need)} onChange={onChange} />
      ) : (
        <p className="nd-empty nd-empty--bare">Je la propose dès que la mission est claire.</p>
      )}
      {note && <p className="nd-note">{note}</p>}
    </section>
  );
}

// ---------- Compteur et validation ----------

function SheetFooter({ need, counts, describedBy, onValidate }: { need: Need; counts: NeedCounts; describedBy: string; onValidate: () => void }) {
  const { checked, label, blocked } = needValidation(need);
  const hasTargets = need.targets.length > 0;
  const total = counts.total;
  const note =
    blocked ?? `${checked > 1 ? `Un seul projet pour les ${checked} profils. ` : ""}Les candidats seront classés par adéquation à la mission, pas au titre.`;

  return (
    <div className="nd-foot">
      {hasTargets && (
        <div className="nd-count" aria-live="polite" aria-atomic="true" aria-busy={counts.loading || undefined}>
          <span className="nd-count__n">{formatCount(total)}</span>
          <span className="nd-count__text">
            <b>{total > 1 ? "profils de votre base correspondent" : "profil de votre base correspond"}</b>
            <span className="nd-note">
              {checked === 0 ? "aucun profil coché" : checked === 1 ? "au profil coché" : `aux ${checked} profils cochés`}
              <span aria-hidden="true">{counts.loading ? " · mise à jour…" : " · mis à jour à l’instant"}</span>
            </span>
          </span>
        </div>
      )}
      <button
        type="button"
        className="btn btn--primary nd-foot__cta"
        aria-disabled={checked === 0 || undefined}
        aria-describedby={describedBy}
        onClick={onValidate}
      >
        {label}
      </button>
      <p className="nd-note nd-foot__note" id={describedBy}>
        {note}
      </p>
    </div>
  );
}
