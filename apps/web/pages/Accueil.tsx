import { useMemo } from "react";
import { Navigate } from "react-router-dom";
import { AppShell } from "../../../packages/socle/web/composants/AppShell";
import { AssistantSection } from "../composants/accueil/AssistantSection";
import { CampaignsSection } from "../composants/accueil/CampaignsSection";
import { FunnelSection } from "../composants/accueil/FunnelSection";
import { KpiSection } from "../composants/accueil/KpiSection";
import { QuarterSection } from "../composants/accueil/QuarterSection";
import { TodaySection } from "../composants/accueil/TodaySection";
import { TodoSection } from "../composants/accueil/TodoSection";
import { useMinute } from "../composants/accueil/useMinute";
import { campaignPath, useCreateCampaign } from "../../../packages/socle/web/composants/Sidebar";
import { usePipeline } from "../../../packages/socle/web/data/pipeline";
import { useSession } from "../../../packages/socle/web/data/session";
import { useSettings } from "../../../packages/socle/web/data/settings";
import { useStore } from "../../../packages/socle/web/data/store";
import {
  agendaOf,
  assistantFeed,
  campaignDigests,
  clockLabel,
  funnelOf,
  headerSentence,
  homeScope,
  liveCampaigns,
  todoOf,
  watchPointOf,
} from "../domaine/accueil";

// Speedway 00 · Accueil, ma journée: what waits now, whether recruiting moves, what the assistant
// did. Everything is derived from the store and the pipeline (lib/accueil.ts); the page shows at
// once, the figures of the base join later in « Recrutements du trimestre » and the campaigns link.
// Reference: .reference/speedway/dc/17-00-Accueil-ma-journee.dc.html

export function Accueil() {
  const { me, isRecruiter } = useSession();
  const { campaigns } = useStore();
  const { pipeline } = usePipeline();
  const { account } = useSettings();
  const create = useCreateCampaign();
  const now = useMinute();

  const scope = useMemo(() => homeScope(campaigns, pipeline, me, now), [campaigns, pipeline, me, now]);
  const followUpTime = account.followUpTime;
  const view = useMemo(() => {
    // « À faire » first: the header sentence counts its rows.
    const todo = todoOf(scope, campaignPath, followUpTime);
    return {
      sentence: headerSentence(scope, todo.length),
      todo,
      agenda: agendaOf(scope),
      digests: campaignDigests(scope),
      feed: assistantFeed(scope),
      funnel: funnelOf(scope),
      watch: watchPointOf(scope),
      launched: liveCampaigns(scope).length > 0,
    };
  }, [scope, followUpTime]);

  // A Business Manager lands on their interviews (Q-2), as the sidebar's logo does.
  if (!isRecruiter) return <Navigate to="/mes-entretiens" replace />;

  // REC-213: the first name of Mon compte; without it, « Bonjour. ». Another recruiter of the
  // demo (« Voir ce que voit… ») is greeted by theirs.
  const first = me.id === "pierre" ? account.firstName.trim() : me.firstName;

  return (
    <AppShell mobileTitle="Accueil">
      <main className="page">
        <div className="ac-page">
          <header className="ac-head">
            <p className="ac-kicker">
              <time dateTime={new Date(now).toISOString()}>{clockLabel(now)}</time>
            </p>
            <h1 className="ac-hello">{first ? `Bonjour ${first}.` : "Bonjour."}</h1>
            <p className="ac-lede">
              {view.sentence.map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
            </p>
          </header>

          {scope.mine.length === 0 ? (
            <div className="ac-first">
              <p className="ac-first__text">Aucun projet. Décrivez votre premier besoin.</p>
              <button type="button" className="btn btn--primary" onClick={create}>
                Nouveau projet
              </button>
            </div>
          ) : (
            <>
              {view.launched && <KpiSection scope={scope} />}
              <div className="ac-band ac-band--pair">
                <TodoSection items={view.todo} />
                <TodaySection agenda={view.agenda} />
              </div>
              <div className="ac-band ac-band--pair">
                <CampaignsSection digests={view.digests} />
                <AssistantSection items={view.feed} />
              </div>
              {view.launched && (
                <div className="ac-band ac-band--fun">
                  <FunnelSection steps={view.funnel} watch={view.watch} />
                  <QuarterSection scope={scope} />
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </AppShell>
  );
}
