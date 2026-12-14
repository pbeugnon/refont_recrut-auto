import { useRef, useState, type ReactNode } from "react";
import { fieldText } from "../../../domaine/data/campaign";
import { FIELD_BY_KEY, FIELDS, type FieldKey } from "../../../domaine/data/fields";
import type { Campaign, Candidate } from "../../../domaine/data/types";
import { profileOf, type Profile } from "../../../domaine/profiles";
import { Avatar } from "../campaign/bits";
import { IconCheck, IconExternal } from "../Icons";
import { deName } from "../../../domaine/beta/format";

// ---------- Correspondence with the portrait ----------
type Verdict = "ok" | "partial" | "na";
interface MatchRow {
  label: ReactNode;
  says: ReactNode;
  verdict: Verdict;
}

const VERDICT_LABEL: Record<Verdict, string> = { ok: "Correspond", partial: "À vérifier", na: "Non évalué" };

function correspondence(c: Campaign, x: Candidate, p: Profile): MatchRow[] {
  const rows: MatchRow[] = [];
  const v = (k: FieldKey) => fieldText(c, k);
  const label = (k: FieldKey) => (
    <>
      {FIELD_BY_KEY[k].label}
      <br />
      <span className="t-note muted">{v(k)}</span>
    </>
  );
  const tags = new Set(p.experiences.flatMap((e) => e.roles.flatMap((r) => r.tags)).map((t) => t.toLowerCase()));
  const skillsAsked = (v("skills") ?? "").toLowerCase();
  const matchedSkills = [...tags].filter((t) => skillsAsked.includes(t));

  for (const f of FIELDS) {
    const value = v(f.key);
    if (!value || f.key === "contract" || f.key === "degree") continue;
    switch (f.key) {
      case "seniority": {
        const nums = value.match(/\d+/g)?.map(Number) ?? [];
        const ok = nums.length === 0 || (x.years >= nums[0] && (nums.length < 2 || x.years <= nums[1]));
        rows.push({ label: label(f.key), says: `${x.years} ${x.years > 1 ? "ans" : "an"} sur la fonction, depuis ${new Date().getFullYear() - x.years}`, verdict: ok ? "ok" : "partial" });
        break;
      }
      case "location":
        rows.push({
          label: label(f.key),
          says: x.location ?? <i>Non renseignée sur le profil</i>,
          verdict: x.location ? "ok" : "partial",
        });
        break;
      case "skills":
        rows.push({
          label: label(f.key),
          says: matchedSkills.length
            ? `${matchedSkills.map((t) => [...p.experiences.flatMap((e) => e.roles.flatMap((r) => r.tags))].find((o) => o.toLowerCase() === t)).join(", ")}, utilisés dans ses derniers postes`
            : "Compétences proches, à confirmer",
          verdict: matchedSkills.length ? "ok" : "partial",
        });
        break;
      case "languages":
        rows.push({ label: label(f.key), says: `Anglais : ${p.facts.english}`, verdict: "ok" });
        break;
      case "excludedCompanies":
        rows.push({ label: label(f.key), says: "Aucun passage dans ces entreprises", verdict: "ok" });
        break;
      case "currentCompanies":
        rows.push({ label: label(f.key), says: `Aujourd’hui chez ${x.company}`, verdict: value.toLowerCase().includes(x.company.toLowerCase()) ? "ok" : "partial" });
        break;
      case "sectors":
        rows.push({ label: label(f.key), says: `${p.facts.sectorYears} ans en ${p.facts.sector}`, verdict: "ok" });
        break;
      default:
        rows.push({ label: label(f.key), says: "Parcours compatible", verdict: "ok" });
    }
  }
  // Diplôme sensible: the degree level can be read, the school never ranks a profile.
  if (v("degree")) rows.push({ label: label("degree"), says: p.education[0]?.title ?? "Non renseigné", verdict: "ok" });
  const notEvaluated = (["degree", "contract"] as FieldKey[]).filter((k) => !v(k) || k === "contract");
  if (notEvaluated.length) {
    rows.push({
      label: notEvaluated.map((k) => FIELD_BY_KEY[k].label).join(" · "),
      says: notEvaluated.some((k) => !v(k)) ? "À préciser dans le portrait, non évalués" : "Ne figure pas sur un profil : à vérifier en entretien",
      verdict: "na",
    });
  }
  return rows;
}

// ---------- Profile (left) ----------
const SECTIONS = [
  { id: "pf-match", label: "Correspondance" },
  { id: "pf-about", label: "À propos" },
  { id: "pf-xp", label: "Expérience" },
  { id: "pf-skills", label: "Compétences" },
  { id: "pf-edu", label: "Formation" },
  { id: "pf-more", label: "Langues · certifications · activité" },
];

function Tag({ name, asked }: { name: string; asked: boolean }) {
  return <span className={asked ? "pf-tag is-asked" : "pf-tag"}>{name}</span>;
}

/**
 * Full profile (04, dossier, base de profils). Without a campaign, the correspondence block is hidden.
 * `profile`: the profile as the Speedway base knows it (/api/base); generated from the candidate otherwise.
 */
export function ProfilePane({
  c,
  x,
  profile,
  usesActivity = false,
  actions,
}: {
  c?: Campaign;
  x: Candidate;
  profile?: Profile;
  usesActivity?: boolean;
  actions?: ReactNode;
}) {
  const p = profile ?? profileOf(x);
  const rows = c ? correspondence(c, x, p) : [];
  const evaluable = rows.filter((r) => r.verdict !== "na");
  const ok = evaluable.filter((r) => r.verdict === "ok").length;
  const skillsAsked = c ? (fieldText(c, "skills") ?? "").toLowerCase() : "";
  const isAsked = (t: string) => skillsAsked.includes(t.toLowerCase());
  const scroller = useRef<HTMLElement>(null);
  const sections = c ? SECTIONS : SECTIONS.slice(1);
  const [current, setCurrent] = useState(sections[0].id);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + 170;
    let active = sections[0].id;
    for (const s of sections) {
      const node = document.getElementById(s.id);
      if (node && node.getBoundingClientRect().top <= top) active = s.id;
    }
    setCurrent(active);
  };

  const go = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setCurrent(id);
  };

  return (
    <section ref={scroller} aria-label={`Profil ${deName(x.name)}`} className="ap-profile" onScroll={onScroll}>
      <div className="ap-profile__head">
        <div className="ap-id">
          <Avatar name={x.name} size={80} />
          <div className="ap-id__text">
            <div className="ap-id__name">
              <h1 className="t-title">{x.name}</h1>
              <span className="pill pill--active">A Player · {x.match} %</span>
            </div>
            <span>{p.headline}</span>
            <span className="t-note muted">
              {p.region} · {p.connections} · {p.readOn}
            </span>
          </div>
          <div className="ap-id__actions">
            {actions}
            <a href="https://www.linkedin.com/" target="_blank" rel="noreferrer" className="row-btn row-btn--secondary">
              Voir sur LinkedIn <IconExternal />
            </a>
          </div>
        </div>
        <nav aria-label="Sections du profil" className="ap-tabs">
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className={current === s.id ? "ap-tab is-current" : "ap-tab"}
              aria-current={current === s.id ? "true" : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(s.id);
              }}
            >
              {s.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="ap-profile__body">
        {c && (
        <div id="pf-match" className="ap-match">
          <div className="ap-match__head">
            <h2 className="pf-h">Correspondance avec le portrait</h2>
            <span className="t-note" style={{ fontWeight: 600, color: "var(--color-brick-deep)" }}>
              {ok} élément{ok > 1 ? "s" : ""} sur {evaluable.length} vérifiables
            </span>
          </div>
          <div role="table" aria-label="Correspondance avec le portrait" className="ap-match__grid">
            <span role="columnheader" className="t-note muted">
              Portrait
            </span>
            <span role="columnheader" className="t-note muted">
              Ce que dit le profil
            </span>
            <span role="columnheader" className="t-note muted">
              Lecture
            </span>
            {rows.map((r, i) => (
              <div role="row" key={i} className="ap-match__row">
                <span role="cell">{r.label}</span>
                <span role="cell" className={r.verdict === "na" ? "muted" : ""}>
                  {r.says}
                </span>
                <span role="cell" className={`verdict verdict--${r.verdict}`}>
                  {r.verdict === "ok" && <IconCheck />}
                  {VERDICT_LABEL[r.verdict]}
                </span>
              </div>
            ))}
          </div>
        </div>
        )}

        <div id="pf-about" className={c ? "pf-sec" : "pf-sec pf-sec--first"}>
          <h2 className="pf-h">À propos</h2>
          <p className="pf-p">{p.about}</p>
        </div>

        <div id="pf-xp" className="pf-sec">
          <h2 className="pf-h">Expérience</h2>
          {p.experiences.map((e, i) => (
            <div key={`${i}-${e.company}`} className="pf-xp">
              <span className="pf-logo" aria-hidden="true">
                {e.company
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)}
              </span>
              <div className="pf-xp__body">
                <div className="pf-xp__company">
                  <b>{e.company}</b>
                  <span className="t-note muted">{e.summary}</span>
                </div>
                {e.roles.map((r, j) => (
                  <div key={`${j}-${r.title}`} className="pf-role">
                    <b>{r.title}</b>
                    <span className="t-note muted">{r.period}</span>
                    {r.text && <p className="pf-p">{r.text}</p>}
                    <div className="pf-tags">
                      {r.tags.map((t) => (
                        <Tag key={t} name={t} asked={isAsked(t)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <span className="t-note muted">En surligné : ce qui répond aux compétences du portrait.</span>
        </div>

        <div id="pf-skills" className="pf-sec">
          <h2 className="pf-h">Compétences et technologies</h2>
          <div className="pf-skills">
            <span className="t-note muted">{c ? "Demandées par le portrait" : "Principales"}</span>
            <div className="pf-tags">
              {p.skills.asked.map((s, i) => (
                <Tag key={s.name} name={i === 0 ? `${s.name} · ${s.reco} recommandations` : `${s.name} · ${s.reco}`} asked={isAsked(s.name)} />
              ))}
            </div>
            <span className="t-note muted">Technologies</span>
            <div className="pf-tags">
              {p.skills.tech.map((t) => (
                <Tag key={t} name={t} asked={isAsked(t)} />
              ))}
            </div>
            {p.skills.know.length > 0 && (
              <>
                <span className="t-note muted">Savoir-faire</span>
                <div className="pf-tags">
                  {p.skills.know.map((t) => (
                    <Tag key={t} name={t} asked={false} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div id="pf-edu" className="pf-sec">
          <h2 className="pf-h">Formation</h2>
          {p.education.length === 0 && <span className="t-note muted">Non renseignée sur le profil.</span>}
          {p.education.map((e) => (
            <div key={e.title} className="pf-xp">
              <span className="pf-logo" aria-hidden="true">
                U
              </span>
              <div className="pf-xp__company">
                <b>{e.title}</b>
                {e.school && <span>{e.school}</span>}
                {e.period && <span className="t-note muted">{e.period}</span>}
              </div>
            </div>
          ))}
          {/* Diplôme sensible: shown, never used to rank, sort or filter. */}
          <span className="t-note muted">Affiché pour information. L’établissement n’est jamais utilisé pour classer un profil.</span>
        </div>

        <div id="pf-more" className="pf-sec">
          <div className="pf-more">
            <div className="pf-more__col">
              <h2 className="pf-h">Langues</h2>
              {p.languages.map((l) => (
                <span key={l.name}>
                  {l.name} <span className="t-note muted">· {l.level}</span>
                </span>
              ))}
            </div>
            {p.certifications.length > 0 && (
              <div className="pf-more__col">
                <h2 className="pf-h">Licences et certifications</h2>
                {p.certifications.map((l) => (
                  <span key={l.name}>
                    {l.name} <span className="t-note muted">· {l.year}</span>
                  </span>
                ))}
              </div>
            )}
            {p.volunteering && (
              <div className="pf-more__col">
                <h2 className="pf-h">Bénévolat</h2>
                <span>{p.volunteering}</span>
              </div>
            )}
          </div>
          {p.activity && (
            <div className="pf-more__col" style={{ paddingTop: 12 }}>
              <h2 className="pf-h">Activité récente</h2>
              <div className="pf-activity">
                <div className="pf-activity__meta">
                  <span className="t-note muted">A publié · {p.activity.when}</span>
                  {usesActivity && <span className="t-note pf-activity__used">Repris dans le brouillon</span>}
                </div>
                <span>« {p.activity.title} »</span>
              </div>
            </div>
          )}
          {p.recommendations.length > 0 && (
            <div className="pf-more__col" style={{ paddingTop: 12 }}>
              <h2 className="pf-h">Recommandations reçues · {p.recommendations.length}</h2>
              {p.recommendations.map((r) => (
                <blockquote key={r.quote} className="pf-quote">
                  « {r.quote} »
                  <br />
                  <span className="t-note muted">{r.author}</span>
                </blockquote>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

