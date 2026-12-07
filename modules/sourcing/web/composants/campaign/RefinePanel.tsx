import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { firstName, formatDay } from "../../../../../packages/socle/domaine/data/campaign";
import { FIELD_BY_KEY } from "../../../../../packages/socle/domaine/data/fields";
import type { AdviceChart, Campaign, Message, RefineAdvice } from "../../../../../packages/socle/domaine/data/types";
import { useBaseFilters } from "../../lib/base/client";
import { filtersRequestOf } from "../../../domaine/refineAdvice";
import { formatNumber } from "../../../../../packages/socle/domaine/transverse/text";
import { useRefine } from "../../lib/useRefine";
import { AssistantReply, Composer, Greeting, UserBubble } from "../../../../scoping/web/composants/chat/Chat";
import { IconCheck, IconClose } from "../../../../../packages/socle/web/composants/Icons";

type Refine = Extract<Message, { kind: "refine" }>;

function joinFr(items: string[]): string {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

function plural(n: number, one: string, many: string) {
  return n > 1 ? many : one;
}

/** « Tu peux me sortir un graphique ? »: profiles of the base without each filter, against today. */
function FiltersChart({ chart }: { chart: AdviceChart }) {
  const max = Math.max(chart.total, ...chart.bars.map((b) => b.without), 1);
  const pct = (v: number) => `${Math.max(2, Math.round((v / max) * 100))}%`;
  return (
    <figure className="advice-chart">
      <figcaption className="t-note muted">
        Profils de la base qui passeraient sans chaque filtre · aujourd’hui {formatNumber(chart.total)}
      </figcaption>
      <ul className="advice-chart__rows">
        {chart.bars.map((b) => (
          <li key={b.key} className="advice-chart__row">
            <span className="advice-chart__label">
              {b.label} <span className="muted">« {b.value} »</span>
            </span>
            <span className="advice-chart__track" aria-hidden="true">
              <span className="advice-chart__fill" style={{ width: pct(b.without) }} />
              <span className="advice-chart__now" style={{ width: pct(chart.total) }} />
            </span>
            <span className="advice-chart__n">
              <span className="sr-only">sans ce filtre, </span>
              {formatNumber(b.without)}
              <span className="sr-only"> profils au lieu de {formatNumber(chart.total)}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** The answer about the filters (« quel filtre est le plus restrictif ? »), and the wider filter it suggests. */
function AdviceReply({ advice, latest, onPropose }: { advice: RefineAdvice; latest: boolean; onPropose: () => void }) {
  const s = advice.suggestion;
  return (
    <div className="refine-reply">
      {advice.text
        .split(/\n{2,}/)
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      {advice.chart && advice.chart.bars.length > 0 && <FiltersChart chart={advice.chart} />}
      {advice.note && <p className="t-note muted">{advice.note}</p>}
      {s && (
        <>
          <div className="refine-change">
            <span className="refine-change__label">PROPOSITION · {s.filter.toLocaleUpperCase("fr")}</span>
            <span className="refine-change__line">
              {s.change.previous && (
                <>
                  <s className="muted" aria-label="avant">
                    {s.change.previous}
                  </s>
                  <span aria-hidden="true">→</span>
                </>
              )}
              <span className="refine-change__value">{s.label}</span>
            </span>
            <span className="t-note">
              {formatNumber(s.total)} profils de la base au lieu de {formatNumber(s.base)} (+{formatNumber(s.total - s.base)})
            </span>
          </div>
          {/* Only under the latest message: the numbers of an older answer may no longer hold. */}
          {latest && !advice.proposed && (
            <div className="refine-reply__actions">
              <button className="btn btn--primary btn--small" style={{ height: 44 }} onClick={onPropose}>
                Préparer cette modification
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RefineReply({
  m,
  campaign,
  latest,
  onApply,
  onCancel,
  onPropose,
}: {
  m: Refine;
  campaign: Campaign;
  latest: boolean;
  onApply: () => void;
  onCancel: () => void;
  onPropose: () => void;
}) {
  if (m.status === "reading") {
    const what = m.mode === "advice" ? "Je regarde vos filtres dans la base" : "Je relis le portrait";
    return (
      <span className="reading">
        <span className="dots" role="status" aria-label={`L’assistant : ${what.toLocaleLowerCase("fr")}`}>
          <span />
          <span />
          <span />
        </span>
        <span className="t-note muted">{what}</span>
      </span>
    );
  }
  if (m.status === "advised" && m.advice) return <AdviceReply advice={m.advice} latest={latest} onPropose={onPropose} />;
  if (m.status === "nothing" || !m.change || !m.effect) {
    return (
      <p>
        Je n’ai pas trouvé de critère à modifier dans ce message. Dites-moi par exemple « ajoute Snowflake » ou « remplace Lyon par Paris ».
      </p>
    );
  }

  const { change, effect } = m;
  const def = FIELD_BY_KEY[change.key];
  const kept = effect.keptApproached.map((id) => campaign.candidates.find((x) => x.id === id)?.name).filter(Boolean) as string[];
  const arrivals = effect.arrivals.length;
  const leaving = effect.leaving.length;

  return (
    <div className="refine-reply">
      <p>C’est noté. Voici ce qui change :</p>
      <div className="refine-change">
        <span className={def.required ? "refine-change__label is-required" : "refine-change__label"}>
          {def.label.toLocaleUpperCase("fr")} · {def.required ? "REQUIS" : "FACULTATIF"}
        </span>
        {change.kind === "add" && (
          <>
            {change.previous && <span className="muted">{change.previous}</span>}
            <span className="refine-change__line">
              <b className="refine-change__sign" aria-label="ajouté">
                +
              </b>
              <span className={m.status === "pending" ? "refine-change__value is-fresh" : "refine-change__value"}>{change.value}</span>
            </span>
          </>
        )}
        {change.kind === "replace" && (
          <span className="refine-change__line">
            <s className="muted" aria-label="avant">
              {change.previous}
            </s>
            <span aria-hidden="true">→</span>
            <span className="refine-change__value is-fresh">{change.value}</span>
          </span>
        )}
        {change.kind === "remove" && (
          <span className="refine-change__line">
            <b className="refine-change__sign" aria-label="retiré">
              −
            </b>
            <s>{change.value}</s>
          </span>
        )}
      </div>
      <p>
        Sur le projet :{" "}
        <b>
          {arrivals} {plural(arrivals, "nouvel A Player", "nouveaux A Players")}
        </b>
        {leaving > 0 && (
          <>
            , et{" "}
            <b>
              {leaving} {plural(leaving, "profil", "profils")}
            </b>{" "}
            {plural(leaving, "passerait", "passeraient")} sous 95 %
          </>
        )}
        .{" "}
        {kept.length > 0 &&
          (kept.length === 1
            ? `${kept[0]}, déjà approché·e, reste dans le projet.`
            : `${joinFr(kept.map(firstName))}, déjà approché·es, restent dans le projet.`)}
      </p>
      {m.status === "pending" && (
        <div className="refine-reply__actions">
          <button className="btn btn--primary btn--small" style={{ height: 44 }} onClick={onApply}>
            Mettre à jour la recherche
          </button>
          <button className="btn btn--secondary btn--small" style={{ height: 44 }} onClick={onCancel}>
            Annuler la modification
          </button>
        </div>
      )}
      {m.status === "applied" && (
        <span className="refine-reply__done">
          <IconCheck /> Recherche mise à jour
        </span>
      )}
      {m.status === "cancelled" && <span className="t-note muted">Modification annulée : le portrait n’a pas changé.</span>}
    </div>
  );
}

export function RefinePanel({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const { ask, apply, cancel, propose, busy } = useRefine(campaign);
  // What each filter removes in the base, ready for a question about the filters (lib/refineAdvice.ts).
  const request = useMemo(() => filtersRequestOf(campaign), [campaign.fields, campaign.additions, campaign.need, campaign.title]);
  const filters = useBaseFilters(request);
  const [showScoping, setShowScoping] = useState(false);
  const thread = useRef<HTMLDivElement>(null);

  // The scoping conversation and the refinements share one thread.
  const firstRefineIndex = campaign.messages.findIndex(
    (m, i) => m.role === "assistant" && m.kind === "refine" && campaign.messages[i - 1]?.role === "user",
  );
  const scoping = firstRefineIndex === -1 ? campaign.messages : campaign.messages.slice(0, firstRefineIndex - 1);
  const refining = firstRefineIndex === -1 ? [] : campaign.messages.slice(firstRefineIndex - 1);

  useLayoutEffect(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [campaign.messages]);

  const render = (m: Message) => {
    if (m.role === "user") return <UserBubble key={m.id} text={m.text} />;
    if (m.kind === "greeting") return <Greeting key={m.id} firstName={m.firstName} compact />;
    if (m.kind === "reply") return <AssistantReply key={m.id} message={m} />;
    return (
      <div key={m.id} className="msg-assistant msg-assistant--compact">
        <span aria-hidden="true" className="avatar-r avatar-r--28">
          r
        </span>
        <div className="msg-assistant__body" style={{ gap: 12 }}>
          <RefineReply
            m={m}
            campaign={campaign}
            latest={m.id === campaign.messages.at(-1)?.id}
            onApply={() => apply(m.id)} onCancel={() => cancel(m.id)} onPropose={() => m.advice?.suggestion && propose(m.id, m.advice.suggestion)} />
        </div>
      </div>
    );
  };

  return (
    <aside aria-label="Affiner avec l’assistant" className="refine-panel">
      <div className="refine-panel__head">
        <span className="refine-panel__title">Affiner la recherche</span>
        <button className="icon-btn icon-btn--44" aria-label="Fermer le panneau" onClick={onClose} style={{ color: "var(--color-ink)" }}>
          <IconClose />
        </button>
      </div>

      <div ref={thread} className="refine-panel__thread">
        <span className="t-note muted" style={{ textAlign: "center" }}>
          Cadrage du {formatDay(campaign.launchedAt ?? campaign.createdAt)}
          {scoping.length > 0 && (
            <>
              {" · "}
              <button className="link-btn" aria-expanded={showScoping} onClick={() => setShowScoping((v) => !v)}>
                {showScoping ? "masquer la conversation" : "voir la conversation"}
              </button>
            </>
          )}
        </span>
        {showScoping && <div className="refine-panel__scoping">{scoping.map(render)}</div>}
        {refining.length === 0 && (
          <p className="t-note muted" style={{ margin: 0, textAlign: "center" }}>
            Ajoutez, retirez ou précisez un critère : je vous montre l’effet sur la liste avant de mettre à jour la recherche. Vous pouvez aussi me demander quel filtre est le plus restrictif, ou comment ouvrir la recherche.
          </p>
        )}
        {refining.map(render)}
      </div>

      <div className="refine-panel__composer">
        <Composer busy={busy} onSend={(text) => ask(text, filters.data)} placeholder="Un critère, une question…" />
      </div>
    </aside>
  );
}
