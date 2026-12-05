// The domains the need assistant knows (Speedway 01), and how it recognises them: from the
// recruiter's words, or from the target profiles already in the need (the ids of a track).

import type { TargetProfile } from "../../../data/need";
import { dataLead } from "./domains/dataLead";
import { controle, daf } from "./domains/finance";
import { hr } from "./domains/hr";
import { migration } from "./domains/migration";
import { sales } from "./domains/sales";
import { delivery, product } from "./domains/tech";
import { norm } from "./text";
import type { Ctx, DomainSpec, TrackSpec } from "./types";

export const DOMAINS: DomainSpec[] = [migration, dataLead, daf, controle, delivery, product, sales, hr];

/** Below this score, the words do not say the domain clearly enough. */
const THRESHOLD = 2.5;

export function domainScore(domain: DomainSpec, text: string): number {
  const t = norm(text);
  return domain.keywords.reduce((n, [re, weight]) => n + (re.test(t) ? weight : 0), 0);
}

function best(text: string): DomainSpec | undefined {
  let found: DomainSpec | undefined;
  let top = 0;
  for (const d of DOMAINS) {
    const score = domainScore(d, text);
    if (score > top) {
      top = score;
      found = d;
    }
  }
  return top >= THRESHOLD ? found : undefined;
}

/**
 * The domain of a conversation: the first description decides (a later answer such as « le
 * budget » must not move a contrôle de gestion to the DAF); all the words together otherwise.
 */
export function detectDomain(texts: string[]): DomainSpec | undefined {
  const said = texts.filter((t) => t.trim());
  if (!said.length) return undefined;
  return best(said[0]) ?? best(said.join("\n"));
}

export function domainById(id: string): DomainSpec | undefined {
  return DOMAINS.find((d) => d.id === id);
}

export function trackById(domain: DomainSpec, id: string): TrackSpec | undefined {
  return domain.tracks.find((t) => t.id === id);
}

/** « architecte-cloud-data-r2 » → « architecte-cloud-data »: a target re-sent with a new id keeps its catalogue id. */
export function baseId(id: string): string {
  return id.replace(/-r\d+$/, "");
}

/**
 * The track whose target profiles the need holds (ids of the catalogue), so that a conversation
 * goes on with the same questions after a reload, a meeting (01e) or a reused need (01·0).
 */
export function trackOfTargets(
  targets: TargetProfile[],
  ctx: Ctx,
  domains: DomainSpec[] = DOMAINS,
): { domain: DomainSpec; track: TrackSpec } | undefined {
  const ids = targets.map((t) => baseId(t.id));
  if (ids.length < 2) return undefined;
  let found: { domain: DomainSpec; track: TrackSpec } | undefined;
  let top = 0;
  for (const domain of domains) {
    for (const track of domain.tracks) {
      const own = new Set(track.targets(ctx).map((t) => t.id));
      const hits = ids.filter((id) => own.has(id)).length;
      const score = hits / Math.max(ids.length, own.size);
      if (hits >= 2 && hits / ids.length >= 0.6 && score > top) {
        top = score;
        found = { domain, track };
      }
    }
  }
  return found;
}
