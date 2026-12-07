import { Link } from "react-router-dom";
import { filledCount } from "../../../../../packages/socle/domaine/data/campaign";
import { understoodCount } from "../../../domaine/data/need";
import { useSession } from "../../../../../packages/socle/web/data/session";
import { useStore } from "../../../../../packages/socle/web/data/store";
import type { Campaign } from "../../../../../packages/socle/domaine/data/types";
import { useBaseStatus } from "../../../../sourcing/web/lib/base/client";
import { relativeDay } from "../../../../../packages/socle/domaine/dates";
import { formatNumber, plural } from "../../../../../packages/socle/domaine/transverse/text";
import { campaignPath } from "../../../../../packages/socle/web/composants/Sidebar";
import { scopingDetail } from "../../../../../apps/web/composants/campagnes/model";
import { campaignName } from "./reuse";

// Speedway 01 · 0, right column: « Comment ça se passe », « Votre base aujourd’hui », « Brouillons ».

const STEPS: [string, string][] = [
  ["Vous décrivez la mission", "Quelques phrases suffisent"],
  ["Je la challenge", "Questions ciblées, réponses en un clic"],
  ["Je propose qui peut la tenir", "Plusieurs profils possibles, classés"],
  ["Vous validez et lancez", "Avec le nombre de profils déjà en base"],
];

/** Profiles of the demo base, shown when the Speedway base does not run (mockup value). */
const DEMO_PROFILES = 3412;
const MAX_DRAFTS = 4;

export function ArriveeAside() {
  return (
    <aside className="ar-aside">
      <section aria-labelledby="ar-how-t" className="ar-how">
        <h2 id="ar-how-t" className="ar-h2">
          Comment ça se passe
        </h2>
        <ol role="list" className="ar-steps">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="ar-step">
              <span className="ar-step__n">{i + 1}</span>
              <span className="ar-step__text">
                <b>{title}</b>
                <span className="t-note muted">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <span className="t-note muted ar-how__foot">Environ 3 minutes. Vous pouvez lancer à tout moment.</span>
      </section>
      <BaseToday />
      <Drafts />
    </aside>
  );
}

function BaseToday() {
  const { status } = useBaseStatus();
  const asking = status === undefined;
  const profiles = status?.counts.profiles ?? DEMO_PROFILES;
  return (
    <section aria-labelledby="ar-base-t" className="ar-base" aria-busy={asking || undefined}>
      <span id="ar-base-t" className="ar-caps">
        Votre base aujourd’hui
      </span>
      {asking ? (
        <span className="skeleton ar-base__waiting" aria-hidden="true" />
      ) : (
        <b className="ar-base__count">{`${formatNumber(profiles)} ${plural(profiles, "profil")}`}</b>
      )}
      <span className="t-note muted">Ils sont analysés en premier pour chaque nouveau projet.</span>
    </section>
  );
}

/** « Commencée hier », « Commencée lundi dernier », « Commencée le 8 octobre ». */
function startedLabel(ts: number): string {
  const day = relativeDay(ts);
  return /^\d/.test(day) ? `Commencé le ${day}` : `Commencé ${day}`;
}

function understoodLabel(c: Campaign): string {
  // A draft started from a scoping meeting: until its fiche is written, the meeting's state says
  // more than « aucun élément compris » (« Réunion programmée · aujourd’hui, 15 h 15 »).
  if (c.meeting) return scopingDetail(c, Date.now());
  const n = c.need ? understoodCount(c.need) : filledCount(c);
  return n === 0 ? "aucun élément compris" : `${n} ${plural(n, "élément compris", "éléments compris")}`;
}

function Drafts() {
  const { campaigns } = useStore();
  const { me } = useSession();
  const drafts = campaigns.filter((c) => c.status === "scoping" && (c.ownerId ?? "pierre") === me.id).sort((a, b) => b.createdAt - a.createdAt);
  if (drafts.length === 0) return null;
  const shown = drafts.slice(0, MAX_DRAFTS);

  return (
    <section aria-labelledby="ar-drafts-t" className="ar-drafts">
      <h2 id="ar-drafts-t" className="ar-h2">
        Brouillons
      </h2>
      <ul role="list" className="ar-drafts__list">
        {shown.map((c) => (
          <li key={c.id}>
            <Link to={campaignPath(c)} className="ar-draft">
              <span className="ar-draft__text">
                <b>{campaignName(c)}</b>
                <span className="t-note muted">
                  {startedLabel(c.createdAt)} · {understoodLabel(c)}
                </span>
              </span>
              <span className="ar-draft__go">Reprendre</span>
            </Link>
          </li>
        ))}
      </ul>
      {drafts.length > shown.length && (
        <Link to="/campagnes" className="ar-drafts__more">
          Voir tous les projets
        </Link>
      )}
    </section>
  );
}
