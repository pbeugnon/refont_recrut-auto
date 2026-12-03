import { useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { displayTitle } from "../components/portrait/Portrait";
import { campaignPath, useCreateCampaign } from "../components/Sidebar";
import { fieldText, funnelOf, relativeTime, selectedCandidates, todayOf } from "../data/campaign";
import { FIELDS, countFilled } from "../data/fields";
import { CURRENT_USER } from "../data/user";
import { usePipeline } from "../data/pipeline";
import { dayDiff, formatTimeShort } from "../lib/dates";
import type { Offer } from "../data/pipeline/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Omega: what an offer expects from the recruiter, if anything. */
function offerTodo(o: Offer): { label: string; to: string } | undefined {
  if (o.status === "validated") return { label: "Offre validée à envoyer", to: `/offres/${o.id}/suivi` };
  if (o.status === "changes_requested") return { label: "Modification demandée sur l’offre", to: `/offres/${o.id}` };
  if (o.status === "refused" && !o.afterRefusal) return { label: "Offre refusée : la suite à choisir", to: `/offres/${o.id}/suivi` };
  if (o.status === "signing" && o.signature?.linkExpired && !o.signature.cancelled)
    return { label: "Lien de signature expiré", to: `/offres/${o.id}/signature` };
  return undefined;
}
import { useStore } from "../data/store";
import { STATUS_LABEL, type Campaign } from "../data/types";

const STATUS_CLASS: Record<Campaign["status"], string> = {
  scoping: "pill pill--scoping",
  searching: "pill pill--searching",
  active: "pill pill--active",
  closed: "pill pill--scoping",
};

/** Short portrait for the list: the values as typed, in the order of the form. */
function summary(c: Campaign): string {
  const v = (k: Parameters<typeof fieldText>[1]) => fieldText(c, k);
  const sector = v("sectors") && `secteur ${v("sectors")}`;
  return [v("seniority"), v("location"), v("skills"), v("languages"), v("contract"), sector, v("companyTypes")]
    .filter(Boolean)
    .slice(0, 5)
    .join(", ");
}

/** Latest activity, at the right of a launched campaign. */
function activity(c: Campaign): string {
  const unread = selectedCandidates(c)
    .filter((x) => x.status === "replied" && !x.conversation?.replyRead)
    .sort((a, b) => (b.conversation?.reply?.at ?? 0) - (a.conversation?.reply?.at ?? 0));
  if (unread.length === 1) return `Réponse de ${unread[0].name}
${relativeTime(unread[0].conversation?.reply?.at)}`;
  if (unread.length > 1) return `${unread.length} réponses à lire
${relativeTime(unread[0].conversation?.reply?.at)}`;
  return `Lancée
${relativeTime(c.launchedAt)}`;
}

function plural(n: number, word: string) {
  return `${word}${n > 1 ? "s" : ""}`;
}

function CampaignRow({ c }: { c: Campaign }) {
  const title = displayTitle(c.title);
  const filled = countFilled(c.fields);

  let middle;
  if (c.status === "scoping") {
    middle = <span className="t-note muted">Pas encore lancée</span>;
  } else if (c.status === "searching" && c.search) {
    middle = (
      <span className="row-progress">
        <span className="progress">
          <span style={{ width: `${(c.search.read / c.search.total) * 100}%` }} />
        </span>
        <span className="t-note muted">
          {c.search.read} profils lus sur {c.search.total} · {c.candidates.length} A Players pour l’instant
        </span>
      </span>
    );
  } else {
    const f = funnelOf(c);
    middle = (
      <span className="funnel" aria-label="Entonnoir de la campagne">
        <span className="funnel__n"><b>{f.eligible}</b><span>{plural(f.eligible, "éligible")}</span></span>
        <span className="funnel__n"><b>{f.aPlayers}</b><span>A Players</span></span>
        <span className="funnel__n"><b>{f.approached}</b><span>{plural(f.approached, "approché")}</span></span>
        <span className="funnel__n"><b>{f.replies}</b><span>{plural(f.replies, "réponse")}</span></span>
      </span>
    );
  }

  let right;
  if (c.status === "scoping") right = <span className="campaign-row__cta">Reprendre la conversation</span>;
  else if (c.status === "searching") right = <span className="t-note muted">Lancée<br />{relativeTime(c.launchedAt)}</span>;
  else right = <span className="t-note muted" style={{ whiteSpace: "pre-line" }}>{activity(c)}</span>;

  return (
    <Link role="listitem" to={campaignPath(c)} className="campaign-row">
      <span className="campaign-row__main">
        <span className="campaign-row__title">
          <b className={title ? "" : "muted"}>{title ?? "Sans titre"}</b>
          <span className={STATUS_CLASS[c.status]}>{STATUS_LABEL[c.status]}</span>
        </span>
        <span className="muted campaign-row__summary">
          {c.status === "scoping" ? `Conversation commencée · ${filled} champ${filled > 1 ? "s" : ""} sur ${FIELDS.length} compris` : summary(c)}
        </span>
      </span>
      <span className="campaign-row__middle">{middle}</span>
      <span className="campaign-row__right">{right}</span>
    </Link>
  );
}

function TodaySentence({ replies, drafts }: { replies: number; drafts: number }) {
  const r = (
    <b className="ink">
      {replies} réponse{replies > 1 ? "s" : ""}
    </b>
  );
  const d = (
    <b className="ink">
      {drafts} brouillon{drafts > 1 ? "s" : ""}
    </b>
  );
  if (!replies && !drafts) return <>Aujourd’hui, rien ne vous attend : vos campagnes avancent.</>;
  if (!drafts) return <>Aujourd’hui, {r} {replies > 1 ? "attendent" : "attend"} votre lecture.</>;
  if (!replies) return <>Aujourd’hui, {d} {drafts > 1 ? "sont prêts" : "est prêt"} à relire.</>;
  return (
    <>
      Aujourd’hui, {r} {replies > 1 ? "attendent" : "attend"} votre lecture et {d} {drafts > 1 ? "sont prêts" : "est prêt"} à relire.
    </>
  );
}

export function Campagnes() {
  const { campaigns } = useStore();
  const createCampaign = useCreateCampaign();
  const [filter, setFilter] = useState<"current" | "all">("current");
  // Store order: newest campaigns first, then the demo ones in the order of the mockup.
  const sorted = campaigns;
  // « En cours » counts launched campaigns still open; a conversation not launched yet stays listed,
  // a closed campaign only appears under « Toutes ».
  const current = sorted.filter((c) => c.status !== "scoping" && c.status !== "closed");
  const list = filter === "current" ? sorted.filter((c) => c.status !== "closed") : sorted;
  const { pipeline } = usePipeline();
  const today = todayOf(campaigns);
  // Beta: today’s interviews and candidates to resume this week join the list.
  const nameOf = (campaignId: string, candidateId: string) => campaigns.find((c) => c.id === campaignId)?.candidates.find((x) => x.id === candidateId)?.name ?? "";
  const interviewsToday = pipeline.interviews.filter((i) => i.status !== "done" && dayDiff(i.start) === 0).sort((a, b) => a.start - b.start);
  const resumeSoon = pipeline.relations.filter((r) => r.status === "active" && dayDiff(r.resumeAt) >= 0 && dayDiff(r.resumeAt) < 7);
  // Beta: interviews done whose interviewer has not decided yet (late after two days).
  const awaitingDecision = pipeline.interviews.filter((i) => i.status === "done" && !i.decision);
  const late = awaitingDecision.filter((i) => Date.now() - (i.endedAt ?? i.start + i.minutes * 60_000) > 2 * DAY_MS);
  const offerItems = pipeline.offers.flatMap((o) => {
    const t = offerTodo(o);
    return t ? [{ count: 1 as string | number, label: t.label, context: nameOf(o.campaignId, o.candidateId), to: t.to }] : [];
  });
  const items = [
    ...interviewsToday.map((i) => ({
      count: formatTimeShort(i.start) as string | number,
      label: `Entretien ${i.n} à préparer`,
      context: nameOf(i.campaignId, i.candidateId),
      to: `/entretiens/${i.id}`,
    })),
    ...today.items,
    ...offerItems,
    ...(awaitingDecision.length
      ? [
          {
            count: awaitingDecision.length,
            label: late.length ? `Décision${awaitingDecision.length > 1 ? "s" : ""} d’intervieweur en retard` : `Décision${awaitingDecision.length > 1 ? "s" : ""} d’intervieweur attendue${awaitingDecision.length > 1 ? "s" : ""}`,
            context:
              awaitingDecision.length === 1
                ? `${nameOf(awaitingDecision[0].campaignId, awaitingDecision[0].candidateId)} · entretien ${awaitingDecision[0].n}`
                : late.length
                  ? `dont ${late.length} depuis plus de 2 jours`
                  : "après entretien",
            to: `/entretiens/${(late[0] ?? awaitingDecision[0]).id}/compte-rendu`,
          },
        ]
      : []),
    ...(resumeSoon.length
      ? [{ count: resumeSoon.length, label: resumeSoon.length > 1 ? "Candidats à reprendre" : "Candidat à reprendre", context: "cette semaine", to: "/a-reprendre" }]
      : []),
  ];
  const name = CURRENT_USER.firstName;

  return (
    <AppShell mobileTitle="Campagnes">
      <main className="home">
        <div className="home__inner">
          <section aria-label="À faire aujourd’hui" className="today">
            <h1 className="t-title">{name ? `Bonjour ${name}.` : "Bonjour."}</h1>
            {campaigns.length > 0 ? (
              <>
                <p className="t-phrase muted" style={{ margin: 0 }}>
                  <TodaySentence replies={today.replies} drafts={today.drafts} />
                </p>
                <div className="today__items">
                  {items.map((t) => (
                    <Link key={t.label + t.context} to={t.to} className="todo">
                      <span className="todo__count">{t.count}</span>
                      <span className="todo__text">
                        <b>{t.label}</b>
                        <span className="t-note muted">{t.context}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <p className="t-phrase muted" style={{ margin: 0 }}>
                Rien ne vous attend pour l’instant.
              </p>
            )}
          </section>

          <section aria-label="Mes campagnes" className="home__campaigns">
            <div className="home__campaigns-head">
              <h2 className="t-section">Mes campagnes</h2>
              {campaigns.length > 0 && (
                <div role="group" aria-label="Filtrer" className="segmented">
                  <button aria-pressed={filter === "current"} onClick={() => setFilter("current")}>
                    En cours · {current.length}
                  </button>
                  <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                    Toutes · {sorted.length}
                  </button>
                </div>
              )}
            </div>

            {campaigns.length === 0 ? (
              <div className="empty">
                <p className="t-phrase" style={{ margin: 0 }}>
                  Aucune campagne. Décrivez votre premier besoin.
                </p>
                <button className="btn btn--primary" onClick={createCampaign}>
                  Nouvelle campagne
                </button>
              </div>
            ) : (
              <div role="list" className="campaign-list">
                {list.map((c) => (
                  <CampaignRow key={c.id} c={c} />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </AppShell>
  );
}
