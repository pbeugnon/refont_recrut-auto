import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useBaseCampaigns, useBaseStats, useBaseStatus } from "../../../../modules/sourcing/web/lib/base/client";
import { quarterTiles, type HomeScope, type QuarterBase } from "../../domaine/accueil";

// Speedway 00 · « Recrutements du trimestre »: fixed on the last 90 days, whatever the period above.
// The store answers at once; with the base, its figures join when they arrive (the values wait in
// placeholders of the same size, so nothing moves).

/** My closed campaigns and my figures of the last 90 days, from the base. */
function useQuarterBase(owner: string): QuarterBase {
  const { status } = useBaseStatus();
  const rows = useBaseCampaigns(status ? { state: "closed", owner, sort: "activity", limit: 200 } : null);
  const stats = useBaseStats(status ? { period: "90", team: owner, campaign: "all" } : null);
  return useMemo((): QuarterBase => {
    if (status === null) return null;
    if (status === undefined) return undefined;
    // Never an error on screen: without its answers, the store alone.
    if (rows.error && stats.error) return null;
    if ((!rows.data && !rows.error) || (!stats.data && !stats.error)) return undefined;
    return { rows: rows.data?.rows ?? [], stats: stats.data };
  }, [status, rows.data, rows.error, stats.data, stats.error]);
}

export function QuarterSection({ scope }: { scope: HomeScope }) {
  const base = useQuarterBase(scope.me.id);
  const tiles = useMemo(() => quarterTiles(scope, base), [scope, base]);
  return (
    <section className="ac-zone ac-q" aria-labelledby="ac-q-t" aria-busy={base === undefined}>
      <h2 id="ac-q-t" className="ac-h2">
        Recrutements du trimestre
      </h2>
      <ul className="ac-q__grid">
        {tiles.map((t) => (
          <li key={t.key} className="ac-st">
            {t.pending ? (
              <b>
                <span className="skeleton ac-skel" aria-hidden="true" />
                <span className="sr-only">Chiffre en cours de calcul</span>
              </b>
            ) : (
              <b>{t.value}</b>
            )}
            <span>{t.label}</span>
          </li>
        ))}
      </ul>
      <Link to="/monitoring" className="ac-link">
        Toutes les statistiques dans Monitoring
      </Link>
    </section>
  );
}
