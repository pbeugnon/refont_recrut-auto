import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { funnelOf, selectedCandidates } from "../../domaine/data/campaign";
import { usePipeline } from "../data/pipeline";
import type { Interview } from "../../domaine/data/pipeline/types";
import { dayDiff, formatTimeShort } from "../../domaine/dates";
import { useSession } from "../data/session";
import { useStore } from "../data/store";
import { fullName, memberInitials } from "../../domaine/data/team";
import type { Campaign } from "../../domaine/data/types";
import { CURRENT_USER } from "../../domaine/data/user";
import { useSettings } from "../data/settings";
import { IconBase, IconCalendar, IconCampaigns, IconChart, IconHelp, IconPlus, IconSearch, IconSettings, IconSidebar } from "./Icons";
import { SpeedwayLogo } from "./Logo";
import { displayTitle } from "./portrait/Portrait";

/** Speedway: « Nouvelle campagne » opens 01·0, where the campaign is created once the mission is described. */
export function useCreateCampaign() {
  const navigate = useNavigate();
  return () => navigate("/campagnes/nouvelle");
}

export function campaignPath(c: Campaign): string {
  if (c.status === "scoping" && c.meeting) return c.meeting.status === "done" ? `/campagnes/${c.id}/reunion/fiche` : `/campagnes/${c.id}/reunion`;
  return c.status === "scoping" ? `/campagnes/${c.id}/cadrage` : `/campagnes/${c.id}/candidats`;
}

// RÉCENTES (Speedway 00, 00b, 01·0, 01, 01b, 01c, 01e): two campaigns, each with what waits next
// (« Entretien à 14 h », « 3 réponses à lire »), the one on screen first.
const RECENT_COUNT = 2;

function nextInterviewToday(c: Campaign, interviews: Interview[], now: number): Interview | undefined {
  return interviews
    .filter((i) => i.campaignId === c.id && i.status !== "done" && i.start > now - 60 * 60_000 && dayDiff(i.start, now) === 0)
    .sort((a, b) => a.start - b.start)[0];
}

function unreadReplies(c: Campaign): number {
  return selectedCandidates(c).filter((x) => x.status === "replied" && !x.conversation?.replyRead).length;
}

function recentSubtitle(c: Campaign, interviews: Interview[], now: number): { text: string; assistant?: boolean } {
  // The scoping is the assistant's work in progress: brick, like the mockups.
  if (c.status === "scoping") return { text: c.meeting ? "Cadrage client" : "En cours de cadrage", assistant: true };
  const next = nextInterviewToday(c, interviews, now);
  // An interview under way says so (the home page gives the time it started).
  if (next) return { text: next.status === "live" ? "Entretien en cours" : `Entretien à ${formatTimeShort(next.start)}` };
  const unread = unreadReplies(c);
  if (unread > 0) return { text: `${unread} ${unread > 1 ? "réponses" : "réponse"} à lire` };
  if (c.status === "searching") return { text: "Recherche en cours" };
  if (c.status === "closed") return { text: "Clôturé" };
  const f = funnelOf(c);
  return { text: `${f.aPlayers} A Players · ${f.replies} réponse${f.replies > 1 ? "s" : ""}` };
}

/** The campaign on screen, then the most pressing ones: an interview today, replies to read, a scoping. */
function recentCampaigns(campaigns: Campaign[], currentId: string | undefined, interviews: Interview[], now: number): Campaign[] {
  const urgency = (c: Campaign) => (nextInterviewToday(c, interviews, now) ? 0 : c.status !== "scoping" && unreadReplies(c) > 0 ? 1 : c.status === "scoping" ? 2 : 3);
  const current = campaigns.find((c) => c.id === currentId);
  const others = campaigns
    .filter((c) => c.id !== currentId && c.status !== "closed")
    .map((c) => ({ c, u: urgency(c) }))
    .sort((a, b) => a.u - b.u || b.c.createdAt - a.c.createdAt)
    .map((x) => x.c);
  return [...(current ? [current] : []), ...others].slice(0, RECENT_COUNT);
}

const IconHome = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M2.5 7.2 8 2.5l5.5 4.7V13a.8.8 0 0 1-.8.8H9.8V10H6.2v3.8H3.3a.8.8 0 0 1-.8-.8z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);
const IconResume = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <circle cx="8" cy="8" r="6.2" />
    <path d="M8 4.8V8l2.2 1.6" />
  </svg>
);
const IconOffer = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M4 1.8h5.5L12.5 5v9.2H4z" />
    <path d="M9.5 1.8V5h3M6.2 8.5h4M6.2 11h4" strokeLinecap="round" />
  </svg>
);
const IconPeople = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <circle cx="6" cy="5.5" r="2.5" />
    <path d="M1.8 13.5c.6-2.4 2.2-3.6 4.2-3.6s3.6 1.2 4.2 3.6M10.8 3.4a2.4 2.4 0 0 1 0 4.4M12.4 10.2c1 .5 1.6 1.6 1.9 3.3" />
  </svg>
);

function Count({ n }: { n: number }) {
  return n > 0 ? <span className="nav-item__count">{n}</span> : null;
}

interface Props {
  onNavigate?: () => void;
  onHelp: () => void;
}

export function Sidebar({ onNavigate, onHelp }: Props) {
  const { campaigns } = useStore();
  const { pipeline } = usePipeline();
  const { me, isRecruiter, viewAs } = useSession();
  const createCampaign = useCreateCampaign();
  const navigate = useNavigate();
  const { id: currentId } = useParams();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  useSettings(); // name and company come from Mon compte / Profil entreprise: re-render when they change

  const now = Date.now();
  const recents = recentCampaigns(campaigns, currentId, pipeline.interviews, now);
  const upcoming = pipeline.interviews.filter((i) => i.status !== "done" && i.start > now - 60 * 60_000).length;
  const toResume = pipeline.relations.filter((r) => r.status === "active").length;
  const myDecisions = pipeline.interviews.filter((i) => i.interviewerId === me.id && (i.status !== "done" || !i.decision)).length;
  const myOffers = pipeline.offers.filter((o) => o.validatorId === me.id && o.status === "validation").length;
  const name = isRecruiter ? `${CURRENT_USER.firstName} ${CURRENT_USER.lastName}` : fullName(me);
  const initials = isRecruiter ? `${CURRENT_USER.firstName[0] ?? ""}${CURRENT_USER.lastName[0] ?? ""}` || "?" : memberInitials(me);

  return (
    <nav aria-label="Navigation principale" className="sidebar" onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
      <div className="sidebar__brand">
        <Link to={isRecruiter ? "/accueil" : "/mes-entretiens"} className="logo" aria-label="Speedway, accueil">
          <SpeedwayLogo />
        </Link>
        <button className="icon-btn" aria-label="Réduire la barre latérale" title="Réduire la barre latérale" aria-disabled="true">
          <IconSidebar />
        </button>
      </div>

      <NavLink to="/entreprise" className="nav-org" aria-label={`Entreprise : ${CURRENT_USER.organization}`}>
        <span aria-hidden="true" className="nav-org__logo">
          {CURRENT_USER.organization[0]}
        </span>
        <span className="nav-org__text">
          <span>{CURRENT_USER.organization}</span>
          <span className="t-note muted">Compte entreprise</span>
        </span>
      </NavLink>

      {isRecruiter ? (
        <>
          <button
            className="btn btn--primary sidebar__new"
            // 01·0 and 01c (/campagnes/nouvelle/reunion) show « Nouvelle campagne » as the current
            // place (halo of the mockup): the campaign does not exist yet there.
            aria-current={pathname === "/campagnes/nouvelle" || pathname.startsWith("/campagnes/nouvelle/") ? "page" : undefined}
            onClick={() => {
              createCampaign();
              onNavigate?.();
            }}
          >
            <IconPlus />
            Nouveau projet
          </button>

          <div className="sidebar__group" style={{ marginTop: -8 }}>
            <Link to="/profils?focus=1" className="nav-search">
              <IconSearch />
              <span style={{ flex: 1 }}>Rechercher un profil</span>
              <kbd>⌘K</kbd>
            </Link>
            <NavLink to="/accueil" className="nav-item">
              <IconHome />
              <span style={{ flex: 1 }}>Accueil</span>
            </NavLink>
            <NavLink to="/profils" className="nav-item">
              <IconBase />
              <span style={{ flex: 1 }}>Base de profils</span>
            </NavLink>
            <NavLink to="/rendez-vous" className="nav-item">
              <IconCalendar />
              <span style={{ flex: 1 }}>Rendez-vous</span>
              <Count n={upcoming} />
            </NavLink>
            <NavLink to="/monitoring" className="nav-item">
              <IconChart />
              <span style={{ flex: 1 }}>Monitoring</span>
            </NavLink>
          </div>

          <div className="sidebar__group">
            <NavLink to="/campagnes" end className="nav-item">
              <IconCampaigns />
              Projets
            </NavLink>
            <NavLink to="/a-reprendre" className="nav-item">
              <IconResume />
              <span style={{ flex: 1 }}>À reprendre</span>
              <Count n={toResume} />
            </NavLink>
          </div>

          {recents.length > 0 && (
            <div className="sidebar__group">
              <div className="sidebar__label">RÉCENTES</div>
              {recents.map((c) => {
                const sub = recentSubtitle(c, pipeline.interviews, now);
                return (
                  <Link key={c.id} to={campaignPath(c)} className="nav-recent" aria-current={c.id === currentId ? "page" : undefined}>
                    <span className={c.id === currentId ? "nav-recent__title is-current" : "nav-recent__title"}>{displayTitle(c.title) ?? "Sans titre"}</span>
                    <span className={sub.assistant ? "nav-recent__sub is-assistant" : "nav-recent__sub"}>{sub.text}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      ) : (
        // Business Manager: limited rights (Q11) — their interviews and the offers to validate.
        <div className="sidebar__group">
          <NavLink to="/offres-a-valider" className="nav-item">
            <IconOffer />
            <span style={{ flex: 1 }}>Offres à valider</span>
            <Count n={myOffers} />
          </NavLink>
          <NavLink to="/mes-entretiens" className="nav-item">
            <IconPeople />
            <span style={{ flex: 1 }}>Mes entretiens</span>
            <Count n={myDecisions} />
          </NavLink>
        </div>
      )}

      <div style={{ flex: 1 }} />

      <button className="nav-item nav-item--button" onClick={onHelp}>
        <IconHelp />
        Aide et support
      </button>
      <div className="sidebar__user">
        <span aria-hidden="true" className="sidebar__avatar">
          {initials}
        </span>
        <span className="sidebar__user-text">
          <span style={{ fontWeight: 600 }}>{name}</span>
          <span className="t-note muted">{isRecruiter ? CURRENT_USER.role : me.title}</span>
        </span>
        <div className="user-menu">
          <button className="icon-btn icon-btn--36" aria-label="Mon compte et mes préférences" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            <IconSettings />
          </button>
          {menu && (
            <div className="user-menu__pop" role="menu">
              <button role="menuitem" onClick={() => { setMenu(false); navigate("/compte"); onNavigate?.(); }}>
                Mon compte et préférences
              </button>
              {isRecruiter ? (
                <button role="menuitem" onClick={() => { setMenu(false); viewAs("marc"); navigate("/mes-entretiens"); onNavigate?.(); }}>
                  Voir comme Marc Dupuis · démo
                </button>
              ) : (
                <button role="menuitem" onClick={() => { setMenu(false); viewAs("pierre"); navigate("/accueil"); onNavigate?.(); }}>
                  Revenir à la vue recruteur · démo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
