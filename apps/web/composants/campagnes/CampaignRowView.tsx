import { memo, useRef, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { formatNumber } from "../../../../packages/socle/domaine/transverse/text";
import { MenuButton, type MenuItem } from "../../../../packages/socle/web/composants/transverse/Menus";
import { IconDots } from "./icons";
import type { CampaignRow, RowCounts } from "./model";
import { StageCell } from "./StageBar";
import type { RowActions } from "./useRowActions";

// Speedway 00b · one row of « Campagnes »: the campaign (title, summary, owner), its stage, its
// figures, its last activity and the « … » menu. The title is the link; it spans the whole row
// (::after), the « … » stays above it. Below 900 px the same row is laid out as a card.

const COUNTS: { key: keyof RowCounts; one: string; many: string }[] = [
  { key: "aPlayers", one: "A Player", many: "A Players" },
  { key: "approached", one: "approché", many: "approchés" },
  { key: "replies", one: "réponse", many: "réponses" },
  { key: "interviews", one: "entretien", many: "entretiens" },
];

function RowMenu({ row, actions, limited }: { row: CampaignRow; actions: RowActions; limited: boolean }) {
  const items: MenuItem[] = [{ key: "open", label: "Ouvrir", onSelect: () => actions.open(row) }];
  if (!limited) {
    if (row.launched) items.push({ key: "settings", label: "Paramètres", onSelect: () => actions.settings(row) });
    if (row.live && row.launched) items.push({ key: "close", label: "Clôturer…", onSelect: () => actions.askClose(row) });
    if (!row.live) items.push({ key: "reopen", label: "Rouvrir", onSelect: () => actions.reopen(row) });
    if (row.reusable)
      items.push({ key: "duplicate", label: "Dupliquer", hint: "Un nouveau cadrage à partir de son besoin", onSelect: () => actions.duplicate(row) });
    items.push({ key: "delete", label: "Supprimer…", onSelect: () => actions.askDelete(row) });
  }
  return (
    <MenuButton
      label={
        <>
          <IconDots />
          <span className="sr-only">Actions sur le projet {row.title}</span>
        </>
      }
      className="cp-more"
      menuLabel={`Actions sur le projet ${row.title}`}
      align="end"
      items={items}
    />
  );
}

interface Props {
  row: CampaignRow;
  actions: RowActions;
  /** Its campaign is being opened from the base. */
  opening: boolean;
  /** Reader or sponsor: « Ouvrir » only. */
  limited: boolean;
}

export const CampaignRowView = memo(function CampaignRowView({ row, actions, opening, limited }: Props) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  // A campaign of the base not opened yet: the link opens it in the store first (a new tab would
  // not find it), whatever the button or the key held.
  const openHere = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    actions.open(row);
  };
  const link = row.campaignId ? (
    <Link ref={linkRef} to={row.path} className="cp-t cp-link">
      {row.title}
    </Link>
  ) : (
    <a ref={linkRef} href={row.path} className="cp-t cp-link" onClick={openHere} onAuxClick={(e) => e.button === 1 && openHere(e)}>
      {row.title}
    </a>
  );

  return (
    <div
      role="row"
      className={`cp-row${row.live ? "" : " is-closed"}${opening ? " is-opening" : ""}`}
      data-campaign={row.campaignId}
      aria-busy={opening || undefined}
    >
      <span role="cell" className="cp-c cp-c--main">
        {link}
        {/* Above the link of the row, so that its full text shows on hover (Q-20); a click still opens. */}
        <span className="cp-sum" title={row.summary || undefined} onClick={() => linkRef.current?.click()}>
          {row.summary}
        </span>
        <span className="cp-owner">
          <span className={`cp-av${row.owner.me ? "" : " is-other"}`} aria-hidden="true">
            {row.owner.initials}
          </span>
          {row.owner.name}
        </span>
      </span>
      <span role="cell" className="cp-c cp-c--stage">
        <StageCell stage={row.stage} live={row.live} />
      </span>
      <span role="cell" className="cp-c cp-c--counts">
        {row.counts ? (
          <span className="cp-k">
            {COUNTS.map(({ key, one, many }) => {
              const n = row.counts?.[key] ?? 0;
              return (
                <span key={key} className="cp-k__item">
                  <b className="cp-k__n">{formatNumber(n)}</b>
                  <span className="cp-k__label">{n > 1 ? many : one}</span>
                </span>
              );
            })}
          </span>
        ) : (
          <span className="cp-k-none">Les chiffres apparaîtront au lancement</span>
        )}
      </span>
      <span role="cell" className="cp-c cp-c--act">
        {opening ? (
          <span role="status" className="cp-opening">
            Ouverture…
          </span>
        ) : (
          <>
            <span className="cp-act__what">{row.lastActivity[0]}</span>
            <span className="cp-act__when">{row.lastActivity[1]}</span>
          </>
        )}
      </span>
      <span role="cell" className="cp-c cp-c--more">
        <RowMenu row={row} actions={actions} limited={limited} />
      </span>
    </div>
  );
});
