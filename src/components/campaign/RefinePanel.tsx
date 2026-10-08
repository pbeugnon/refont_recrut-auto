import { useLayoutEffect, useRef, useState } from "react";
import { firstName, formatDay } from "../../data/campaign";
import { FIELD_BY_KEY } from "../../data/fields";
import type { Campaign, Message } from "../../data/types";
import { useRefine } from "../../lib/useRefine";
import { AssistantReply, Composer, Greeting, UserBubble } from "../chat/Chat";
import { IconCheck, IconClose } from "../Icons";

type Refine = Extract<Message, { kind: "refine" }>;

function joinFr(items: string[]): string {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

function plural(n: number, one: string, many: string) {
  return n > 1 ? many : one;
}

function RefineReply({ m, campaign, onApply, onCancel }: { m: Refine; campaign: Campaign; onApply: () => void; onCancel: () => void }) {
  if (m.status === "reading") {
    return (
      <span className="reading">
        <span className="dots" role="status" aria-label="L’assistant relit le portrait">
          <span />
          <span />
          <span />
        </span>
        <span className="t-note muted">Je relis le portrait</span>
      </span>
    );
  }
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
        Sur la campagne :{" "}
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
            ? `${kept[0]}, déjà approché·e, reste dans la campagne.`
            : `${joinFr(kept.map(firstName))}, déjà approché·es, restent dans la campagne.`)}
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
  const { ask, apply, cancel, busy } = useRefine(campaign);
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
          <RefineReply m={m} campaign={campaign} onApply={() => apply(m.id)} onCancel={() => cancel(m.id)} />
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
            Ajoutez, retirez ou précisez un critère : je vous montre l’effet sur la liste avant de mettre à jour la recherche.
          </p>
        )}
        {refining.map(render)}
      </div>

      <div className="refine-panel__composer">
        <Composer busy={busy} onSend={ask} placeholder="Ajoutez, retirez ou précisez un critère…" />
      </div>
    </aside>
  );
}
