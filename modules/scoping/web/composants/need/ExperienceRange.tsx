import type { Need, TargetProfile } from "../../../domaine/data/need";

// Speedway 01 · « Expérience attendue »: two native range inputs (keyboard and screen readers get
// two ordinary sliders) over one track, 0 to « 20+ ». The filled part is brick while the range
// is the assistant's proposal, ink once the recruiter moved a handle. A marker shows the minimum
// years of the profile that asks the most (« Le minimum de l’architecte cloud data : 8 ans »).

export const RANGE_MAX = 20;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export function yearsLabel(n: number): string {
  if (n >= RANGE_MAX) return "20 ans et plus";
  return `${n} an${n > 1 ? "s" : ""}`;
}

/** « Le minimum de l’architecte cloud data » / « Le minimum du profil PO Data ». */
function minimumOf(title: string): string {
  const t = title.trim();
  const acronym = /^\p{Lu}{2}/u.test(t);
  const name = acronym ? t : t.charAt(0).toLocaleLowerCase("fr") + t.slice(1);
  return /^[aeiouàâäéèêëîïôöùûü]/iu.test(name) ? `Le minimum de l’${name}` : `Le minimum du profil ${t}`;
}

export interface RangeMarker {
  years: number;
  title: string;
}

/**
 * The marker of the bar: the profile the assistant raised if it is checked, otherwise the checked
 * profile that asks the most years. None when no checked profile says its minimum.
 */
export function rangeMarker(need: Need): RangeMarker | undefined {
  const pool = need.targets.filter((t) => t.checked && t.minYears !== undefined);
  const pick =
    pool.find((t) => t.tag?.kind === "raised") ??
    pool.reduce<TargetProfile | undefined>((best, t) => (!best || (t.minYears ?? 0) > (best.minYears ?? 0) ? t : best), undefined);
  if (!pick || pick.minYears === undefined) return undefined;
  const years = clamp(pick.minYears, 0, RANGE_MAX);
  return { years, title: `${minimumOf(pick.title)} : ${yearsLabel(years)}` };
}

interface Props {
  min: number;
  max: number;
  /** The assistant's proposal (brick), or the recruiter's range (ink). */
  byAssistant: boolean;
  marker?: RangeMarker;
  onChange: (min: number, max: number) => void;
}

export function ExperienceRange({ min, max, byAssistant, marker, onChange }: Props) {
  const lo = clamp(min, 0, RANGE_MAX - 1);
  const hi = clamp(Math.max(max, lo + 1), 1, RANGE_MAX);
  const pct = (n: number) => `${(n / RANGE_MAX) * 100}%`;

  const set = (nextLo: number, nextHi: number) => {
    if (nextLo !== lo || nextHi !== hi) onChange(nextLo, nextHi);
  };

  return (
    <div className={byAssistant ? "nd-range is-assistant" : "nd-range"}>
      <span className="nd-range__track" aria-hidden="true" />
      <span className="nd-range__fill" aria-hidden="true" style={{ left: pct(lo), width: pct(hi - lo) }} />
      {marker && <span className="nd-range__mark" role="img" aria-label={marker.title} title={marker.title} style={{ left: pct(marker.years) }} />}
      <input
        type="range"
        className="nd-range__input"
        min={0}
        max={RANGE_MAX}
        step={1}
        value={lo}
        aria-label="Expérience minimum, en années"
        aria-valuetext={yearsLabel(lo)}
        onChange={(e) => set(Math.min(Number(e.target.value), hi - 1), hi)}
      />
      <input
        type="range"
        className="nd-range__input"
        min={0}
        max={RANGE_MAX}
        step={1}
        value={hi}
        aria-label="Expérience maximum, en années"
        aria-valuetext={yearsLabel(hi)}
        onChange={(e) => set(lo, Math.max(Number(e.target.value), lo + 1))}
      />
      <span className="nd-range__ticks" aria-hidden="true">
        {[0, 5, 10, 15, RANGE_MAX].map((t) => (
          <span key={t} style={{ left: pct(t) }}>
            {t === RANGE_MAX ? "20+" : t}
          </span>
        ))}
      </span>
    </div>
  );
}
