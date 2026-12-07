import { fieldText, isApproached, selectedCandidates, A_PLAYER_THRESHOLD } from "../../../packages/socle/domaine/data/campaign";
import type { FieldKey } from "../../../packages/socle/domaine/data/fields";
import type { Campaign, PortraitChange, RefineEffect } from "../../../packages/socle/domaine/data/types";
import { makeCandidates, seeded } from "../../scoring/domaine/candidates";
import { extractFields } from "../../scoping/domaine/scoping/mockTransport";

// Refining a launched campaign (03b): the assistant reads the request, proposes one change
// of the portrait and previews its effect before anything is applied. Local stand-in for the LLM.

/** Fields that hold a list: a new value is added. Others are replaced. */
const LIST_FIELDS: FieldKey[] = ["skills", "languages", "currentCompanies", "excludedCompanies", "sectors", "companyTypes"];

const ADD_RE = /^\s*(?:ra?joute[rz]?|ajoute[rz]?|inclus|intègre)\s+(?:aussi\s+)?(?:des\s+|de la\s+|du\s+|de l[’']|les\s+|le\s+|la\s+|l[’'])?/iu;
const REMOVE_RE = /^\s*(?:retire[rz]?|enlève|supprime[rz]?|oublie[rz]?)\s+(?:les\s+|le\s+|la\s+|l[’'])?/iu;
const REPLACE_RE = /^\s*(?:remplace[rz]?|change[rz]?|plutôt|finalement)\s+/iu;

export function parseRefine(text: string, c: Campaign): PortraitChange | undefined {
  const clean = text.trim().replace(/[.!]+$/u, "");

  const remove = clean.match(REMOVE_RE);
  if (remove) {
    const target = clean.slice(remove[0].length).trim();
    const hit = c.additions.find((a) => a.value.toLowerCase().includes(target.toLowerCase()));
    if (hit) return { key: hit.key, kind: "remove", value: hit.value, previous: fieldText(c, hit.key) };
    const found = (Object.keys(c.fields) as FieldKey[]).find((k) => c.fields[k]?.toLowerCase().includes(target.toLowerCase()));
    if (found) return { key: found, kind: "remove", value: c.fields[found]!, previous: fieldText(c, found) };
    return undefined;
  }

  const add = clean.match(ADD_RE);
  const body = add ? clean.slice(add[0].length).trim() : clean.replace(REPLACE_RE, "").trim();
  const extracted = extractFields(body);
  const keys = Object.keys(extracted) as FieldKey[];
  // A request to add with no recognised field is most likely a skill (« ajoute de l’expérience en… »).
  const key: FieldKey | undefined = keys[0] ?? (add ? "skills" : undefined);
  if (!key) return undefined;

  const value = add ? body : (extracted[key] ?? body);
  const previous = fieldText(c, key);
  // « Ajoute … » adds to the field; otherwise a list field gains a value and a single field is replaced.
  const kind: PortraitChange["kind"] = add || !previous || LIST_FIELDS.includes(key) ? "add" : "replace";
  return { key, kind, value, previous };
}

/**
 * Mock of the re-scoring: arrivals, departures under 95 %, approached profiles kept (Q10). A wider
 * filter suggested by the assistant (`opening`, 03b) only brings profiles: nobody leaves.
 */
export function previewEffect(c: Campaign, change: PortraitChange, o: { opening?: boolean } = {}): RefineEffect {
  const version = c.versions.length + 1;
  const rnd = seeded(`refine:${c.id}:${version}:${change.value}`);
  const selected = selectedCandidates(c);
  const matches: Record<string, number> = {};
  const leaving: string[] = [];
  const keptApproached: string[] = [];

  // Two to three profiles drop under the threshold, the others move slightly.
  const fragile = new Set(
    (o.opening ? [] : selected)
      .filter((x) => x.match <= 97)
      .sort(() => rnd() - 0.5)
      .slice(0, 2 + Math.floor(rnd() * 2))
      .map((x) => x.id),
  );
  for (const x of selected) {
    const next = fragile.has(x.id) ? 89 + Math.floor(rnd() * 5) : Math.min(99, Math.max(95, x.match + Math.floor(rnd() * 3) - 1));
    matches[x.id] = next;
    if (next < A_PLAYER_THRESHOLD) (isApproached(x) ? keptApproached : leaving).push(x.id);
  }

  const ctx = { location: fieldText(c, "location"), skills: fieldText(c, "skills"), sectors: fieldText(c, "sectors"), seniority: fieldText(c, "seniority") };
  const count = change.kind === "remove" ? 2 + Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 3);
  const arrivals = makeCandidates(`${c.id}-v${version}`, count, ctx, c.candidates.map((x) => x.name)).map((x) => ({
    ...x,
    match: 96 + Math.floor(rnd() * 4),
    isNew: true,
  }));
  return { arrivals, matches, leaving, keptApproached };
}
