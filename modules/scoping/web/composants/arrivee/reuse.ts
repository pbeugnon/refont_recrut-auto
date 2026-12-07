import { fieldText } from "../../../../../packages/socle/domaine/data/campaign";
import { FIELDS, type FieldKey } from "../../../../../packages/socle/domaine/data/fields";
import { emptyNeed, understoodCount, type ExperienceRange, type Need, type NeedLine } from "../../../domaine/data/need";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";

// Speedway 01 · 0 « Reprendre une campagne »: a new campaign starts from the need of a past one.
// The lines and the target profiles are kept as they were; what belonged to the past conversation
// or to its recorded meeting (moments of the recording, how the need evolved) is left behind.

const REPRISE = " (reprise)";

export function capitalize(text: string | undefined): string | undefined {
  const t = text?.trim();
  return t ? t.charAt(0).toLocaleUpperCase("fr") + t.slice(1) : undefined;
}

/** The name a campaign goes by in the lists (« Mission migration cloud », « Sans titre »). */
export function campaignName(c: Campaign): string {
  return capitalize(c.title) ?? capitalize(c.need?.name) ?? "Sans titre";
}

/** « Mission migration cloud (reprise) », never « … (reprise) (reprise) ». */
export function repriseName(name: string): string {
  const bare = name.endsWith(REPRISE) ? name.slice(0, -REPRISE.length) : name;
  return `${bare}${REPRISE}`;
}

/** A need worth starting from: something understood, or target profiles. */
export function hasReusableNeed(c: Campaign): c is Campaign & { need: Need } {
  return !!c.need && (understoodCount(c.need) > 0 || c.need.targets.length > 0);
}

/** The need of a past campaign, for a new one: lines and targets kept, origin « reuse ». */
export function reuseNeed(source: Need, name: string): Need {
  const copy = structuredClone(source);
  return {
    ...copy,
    origin: "reuse",
    name: repriseName(name),
    // A question that was open in the past conversation is not asked in the new one yet.
    lines: copy.lines.map((l): NeedLine => ({
      key: l.key,
      label: l.label,
      value: l.value,
      provenance: l.provenance === "asking" ? "unclear" : l.provenance,
      section: l.section,
    })),
    evolution: [],
    success: copy.success ? { quote: copy.success.quote, ...(copy.success.by ? { by: copy.success.by } : {}) } : undefined,
    toClarify: copy.toClarify.map((x) => ({ text: x.text })),
    meetingId: undefined,
  };
}

const CONDITIONS = new Set<FieldKey>(["seniority", "location", "contract"]);

/** « 8 à 12 ans » → 8–12, « 5 ans et plus » → 5–20 (20 = « 20 ans et plus »). */
function experienceOf(seniority: string | undefined): ExperienceRange | undefined {
  const numbers = seniority?.match(/\d+/g)?.map(Number);
  if (!numbers?.length) return undefined;
  if (numbers.length >= 2) return { min: Math.min(numbers[0], 20), max: Math.min(Math.max(numbers[0], numbers[1]), 20), byAssistant: false };
  if (/moins de|jusqu/i.test(seniority ?? "")) return { min: 0, max: Math.min(numbers[0], 20), byAssistant: false };
  return { min: Math.min(numbers[0], 20), max: 20, byAssistant: false };
}

/**
 * A campaign without a need (a CDI of the base, or a campaign from before Speedway): its fiche
 * becomes the lines of the need, as the recruiter wrote them. The diploma is left out: nothing is
 * based on schools.
 */
export function needFromFields(c: Campaign, name: string, client?: string): Need {
  const lines: NeedLine[] = [];
  const said = (key: string, label: string, value: string, section: NeedLine["section"]) =>
    lines.push({ key, label, value, provenance: "said", section });
  if (c.title) said("poste", "Poste", c.title, "mission");
  if (client) said("client", "Client", client, "mission");
  for (const f of FIELDS) {
    if (f.key === "degree") continue;
    const value = fieldText(c, f.key);
    if (value) said(f.key, f.label, value, CONDITIONS.has(f.key) ? "conditions" : "mission");
  }
  const experience = experienceOf(c.fields.seniority);
  return {
    ...emptyNeed("reuse"),
    name: repriseName(name),
    ...(client ? { client } : {}),
    lines,
    ...(experience ? { experience } : {}),
  };
}
