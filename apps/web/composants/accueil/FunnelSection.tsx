import { Fragment } from "react";
import { Link } from "react-router-dom";
import { count, type FunnelStep, type WatchPoint } from "../../domaine/accueil";
import { formatNumber } from "../../../../packages/socle/domaine/transverse/text";
import { IconStepChevron } from "./icons";

// Speedway 00 · « Du profil à l’offre · campagnes en cours »: six steps, the share passing from one
// to the next, and the point to watch when a campaign answers far less than the others.

const rateText = (rate: number | null) => (rate === null ? "—" : `${rate} %`);

function Watch({ watch }: { watch: WatchPoint }) {
  const { campaign, title, messages, replies, rate, average } = watch;
  const facts =
    replies === 0
      ? `n’a aucune réponse sur ${count(messages, "message")}`
      : `n’a que ${count(replies, "réponse")} sur ${count(messages, "message")} (${rate} %)`;
  return (
    <div className="ac-watch">
      <span className="avatar-r ac-watch__r" aria-hidden="true">
        r
      </span>
      <p>
        Le point à surveiller : <b>{title}</b> {facts}, contre {average} % en moyenne.{" "}
        <Link to={`/campagnes/${campaign.id}/messages`}>Voir les messages</Link>
      </p>
    </div>
  );
}

export function FunnelSection({ steps, watch }: { steps: FunnelStep[]; watch?: WatchPoint }) {
  return (
    <section className="ac-zone ac-fun-sec" aria-labelledby="ac-fun-t">
      <div className="ac-zone__head ac-zone__head--wrap">
        <h2 id="ac-fun-t" className="ac-h2">
          Du profil à l’offre · projets en cours
        </h2>
        <span className="ac-meta">Les pourcentages indiquent le passage d’une étape à la suivante</span>
      </div>
      <ol className="ac-fun">
        {steps.map((step, i) => (
          <Fragment key={i}>
            <li className="ac-st">
              <b>{formatNumber(step.value)}</b>
              <span>{step.label}</span>
              {step.rate !== undefined && (
                <>
                  <span className="sr-only">
                    {step.rate === null ? ", passage à l’étape suivante non mesurable" : `, ${step.rate} % passent à l’étape suivante`}
                  </span>
                  {/* Small screens: no chevrons, the share under the tile. */}
                  <span className="ac-st__rate" aria-hidden="true">
                    → {rateText(step.rate)}
                  </span>
                </>
              )}
            </li>
            {step.rate !== undefined && (
              <li className="ac-cv" aria-hidden="true">
                <IconStepChevron />
                <span>{rateText(step.rate)}</span>
              </li>
            )}
          </Fragment>
        ))}
      </ol>
      {watch && <Watch watch={watch} />}
    </section>
  );
}
