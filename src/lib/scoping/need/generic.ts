// When the recruiter's words match no domain of the catalogue: a sensible generic flow, built from
// the words used. It asks what the person will do (a project, a team to reinforce, a team to
// lead), proposes target profiles taken from the roles of the base that the words name (the
// title asked, the technologies, the roles mentioned) and their neighbours in the same family,
// then asks whether the person will work alone, and when they start.

import type { CommonPoint } from "../../../data/need";
import { clientIn, conditionsToClarify, freeDecide, freeLast, languagePoints, line, NOT, sectorPoint, target, unknownAnswer } from "./domains/shared";
import { looksLikePosting, postingMission } from "./posting";
import { familyOf, familyRoles, LEAD_ROLES, mentionedRoles, roleInfo, rolesFor, rolesWithSkills, type BaseRole, type RoleFamily } from "./roles";
import { cap, clean, lowerFirst, norm } from "./text";
import type { Ctx, DecideEffect, DomainSpec, LastEffect, QuestionSpec, TargetSpec, TrackSpec } from "./types";

export type GenericKind = "projet" | "renfort" | "encadrer";

/** Words that name a need, not a job (« un renfort de 6 mois », « un profil »). */
const NOT_A_TITLE = /^(renfort|ressource|profil|personne|candidat|collaborat|freelance|prestataire|quelqu|expert|consultant$|poste$)/;

/** The job title the recruiter asked for, when it is one. */
export function titleOf(ctx: Ctx): string | undefined {
  const t = ctx.requested?.title;
  if (!t || NOT_A_TITLE.test(norm(t))) return undefined;
  return t;
}

/** « un PO », when the recruiter asked for a job title. */
export function titlePhrase(ctx: Ctx): string | undefined {
  return titleOf(ctx) ? ctx.requested!.phrase : undefined;
}

/** The title asked when the base has no profile of that trade (« juriste »): the targets are then neighbours. */
export function titleOutsideBase(ctx: Ctx): string | undefined {
  const title = titleOf(ctx);
  return title && rolesOfWords(ctx).length === 0 ? title : undefined;
}

/** Roles of the base the words point to: the title asked, the roles named, the technologies. */
export function rolesOfWords(ctx: Ctx): BaseRole[] {
  const title = titleOf(ctx);
  const names = [...(title ? rolesFor(title) : []), ...mentionedRoles(ctx.all), ...rolesWithSkills(ctx.tech).slice(0, 2).map((r) => r[0])];
  const seen = new Set<string>();
  const out: BaseRole[] = [];
  for (const name of names) {
    const r = roleInfo(name);
    if (r && !seen.has(r[0])) {
      seen.add(r[0]);
      out.push(r);
    }
  }
  return out;
}

/** The family most of these roles belong to. */
function familyOfRoles(roles: BaseRole[]): RoleFamily | undefined {
  const counts = new Map<RoleFamily, number>();
  for (const r of roles) {
    const f = familyOf(r[0]);
    if (f) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const PROJECT_ROLES = ["Chef·fe de projet", "Directeur·rice de projet", "Business Analyst", "PMO"];

/** Words that name a field of the base without naming one of its roles (« déployer un ERP », « conformité DORA »). */
const TOPIC_ROLES: [RegExp, string][] = [
  [/\b(erp|sap|s\/?4 ?hana|dynamics|odoo)\b/, "Chef·fe de projet ERP"],
  [/\b(conformite|reglementaire|reglementation|dora|nis ?2|rgpd|cyber\w*|iso 27001)\b/, "Consultant·e GRC"],
  [/\b(agile|agilite|scrum|safe)\b/, "Coach agile"],
  [/\b(ux|ergonomie|parcours utilisateurs?)\b/, "UX Designer"],
];

/** The role of the base the field of the mission points to, as an alternative profile. */
function topicRole(ctx: Ctx): string | undefined {
  const n = norm(ctx.all);
  return TOPIC_ROLES.find(([re]) => re.test(n))?.[1];
}

interface Pick {
  role: string;
  title: string;
}

/** Four distinct roles for a kind of mission: the core profile, a senior one, an alternative, a plan B. */
function picks(ctx: Ctx, kind: GenericKind): { core: Pick; senior: Pick; alt?: Pick; planB?: Pick; known: boolean } {
  const found = rolesOfWords(ctx);
  const title = titleOf(ctx);
  const family = familyOfRoles(found);
  const siblings = family ? familyRoles(family) : [];
  const used = new Set<string>();
  const take = (role: string | undefined, label?: string): Pick | undefined => {
    if (!role || used.has(role)) return undefined;
    used.add(role);
    return { role, title: label ?? role };
  };
  const leads = family ? LEAD_ROLES[family] : [];
  const coreRole = found[0]?.[0];

  if (!coreRole) {
    // Nothing of the base is named: the profiles of the base that know how to run a mission, under
    // their own titles (a « juriste » is not counted as a chef·fe de projet). To reinforce a team,
    // the trade of the base closest to the field comes first, then the most senior lead of its family
    // (another role: the base counts it apart).
    const topic = topicRole(ctx);
    if (kind === "renfort" && topic) {
      const family = familyOf(topic);
      const lead = family ? LEAD_ROLES[family].filter((r) => r !== topic).slice(-1)[0] : undefined;
      return {
        core: take(topic)!,
        senior: take(lead) ?? take("Directeur·rice de projet")!,
        alt: take("Chef·fe de projet"),
        planB: take("PMO"),
        known: false,
      };
    }
    return {
      core: take("Chef·fe de projet")!,
      senior: take("Directeur·rice de projet")!,
      alt: take(topic) ?? take("Business Analyst"),
      planB: take("PMO"),
      known: false,
    };
  }

  if (kind === "encadrer") {
    const lead = leads.find((r) => !used.has(r) && r !== coreRole) ?? "Directeur·rice de projet";
    const core = take(lead)!;
    const senior = take(leads.filter((r) => r !== lead).slice(-1)[0] ?? "Directeur·rice de projet") ?? take("Directeur·rice de projet")!;
    const alt = take(coreRole, title ? `${cap(title)} confirmé·e` : `${coreRole} confirmé·e`);
    // Each candidate in turn: a role already taken gives way to the next one.
    const planB = take(found[1]?.[0]) ?? take(leads.find((r) => !used.has(r))) ?? take("Chef·fe de projet") ?? take("PMO");
    return { core, senior: senior ?? take("Chef·fe de projet")!, alt, planB, known: true };
  }

  if (kind === "projet") {
    const projectLike = PROJECT_ROLES.includes(coreRole);
    const core = take(projectLike ? coreRole : "Chef·fe de projet", projectLike && title ? cap(title) : undefined)!;
    const alt =
      take(projectLike ? found.find((r) => !PROJECT_ROLES.includes(r[0]))?.[0] : coreRole, !projectLike && title ? cap(title) : undefined) ??
      take(topicRole(ctx)) ??
      take("Business Analyst");
    const senior = take("Directeur·rice de projet") ?? take(leads.find((r) => !used.has(r))) ?? take("Head of Product")!;
    const planB = take("PMO") ?? take("Business Analyst");
    return { core, senior, alt, planB, known: true };
  }

  // Renfort: the role named first, a lead of its family, another named role or a neighbour, a junior.
  const core = take(coreRole, title ? cap(title) : undefined)!;
  const senior = take(leads.find((r) => !used.has(r))) ?? take("Chef·fe de projet") ?? take("Directeur·rice de projet")!;
  const neighbour = (r: BaseRole) => !used.has(r[0]) && !leads.includes(r[0]);
  const alt =
    take(found.find(neighbour)?.[0]) ??
    take(siblings.find((r) => neighbour(r) && Math.abs(r[1] - found[0][1]) <= 3)?.[0]) ??
    take(topicRole(ctx));
  // A more junior profile of a neighbouring role, or of the role asked when it starts at zero.
  const planB = take(siblings.find((r) => neighbour(r) && r[1] < found[0][1])?.[0]) ?? { role: coreRole, title: `${core.title} junior` };
  return { core, senior, alt, planB, known: true };
}

type Slot = "core" | "senior" | "alt" | "planB";
type SlotTexts = Record<Slot, string>;

const PITCH: Record<GenericKind, SlotTexts> = {
  projet: {
    core: "Organise le projet, tient le planning et fait avancer les équipes.",
    senior: "A déjà mené des projets plus larges et sait arbitrer.",
    alt: "Connaît le métier du projet de l’intérieur.",
    planB: "Tient le suivi et le reporting du projet.",
  },
  renfort: {
    core: "Le métier demandé, opérationnel·le dès l’arrivée.",
    senior: "Apporte du recul et peut guider l’équipe.",
    alt: "Un profil voisin, qui fait le même travail sous un autre titre.",
    planB: "Plus junior : à accompagner au démarrage.",
  },
  encadrer: {
    core: "A déjà encadré une équipe de ce métier.",
    senior: "Peut porter le sujet auprès de la direction.",
    alt: "Connaît le métier de l’équipe et peut prendre la suite.",
    planB: "Peut encadrer, avec moins d’expérience du métier.",
  },
};

const RISK: Record<GenericKind, SlotTexts> = {
  projet: {
    core: "Risque : connaissance du métier à vérifier en entretien.",
    senior: "Risque : profil plus senior, recherche plus longue.",
    alt: "Risque : la conduite de projet n’est pas toujours son cœur de métier.",
    planB: "Risque : ne pilotera pas seul·e le projet.",
  },
  renfort: {
    core: "Risque : le titre seul ne dit pas tout de la mission.",
    senior: "Risque : plus senior, voudra peut-être encadrer.",
    alt: "Risque : écart avec le poste à vérifier en entretien.",
    planB: "Risque : moins autonome au démarrage.",
  },
  encadrer: {
    core: "Risque : peut viser un périmètre plus large.",
    senior: "Risque : profil senior, recherche plus longue.",
    alt: "Risque : n’a pas toujours encadré.",
    planB: "Risque : moins à l’aise avec le métier de l’équipe.",
  },
};

/** When the base holds no profile of the trade: what the neighbours bring, never « le métier demandé ». */
const NEIGHBOUR_PITCH: Record<Exclude<GenericKind, "projet">, SlotTexts> = {
  renfort: {
    core: "Le profil de votre base le plus proche de ce travail.",
    senior: "Plus senior, a déjà tenu des missions plus larges.",
    alt: "Un autre profil voisin, qui peut tenir une partie du travail.",
    planB: "Peut soulager l’équipe sur l’organisation et le suivi.",
  },
  encadrer: {
    core: "A déjà animé des équipes, sur d’autres métiers.",
    senior: "A déjà dirigé des équipes plus larges.",
    alt: "Un autre profil voisin, qui peut tenir une partie du travail.",
    planB: "Peut soulager l’équipe sur l’organisation et le suivi.",
  },
};

const NEIGHBOUR_RISK: Record<Exclude<GenericKind, "projet">, SlotTexts> = {
  renfort: {
    core: "Risque : n’exerce pas exactement ce métier, à vérifier en entretien.",
    senior: "Risque : profil plus senior, recherche plus longue.",
    alt: "Risque : écart avec le poste à vérifier en entretien.",
    planB: "Risque : ne fera pas le cœur du travail.",
  },
  encadrer: {
    core: "Risque : ne connaît pas le métier de l’équipe, à vérifier en entretien.",
    senior: "Risque : profil senior, recherche plus longue.",
    alt: "Risque : écart avec le poste à vérifier en entretien.",
    planB: "Risque : ne fera pas le cœur du travail.",
  },
};

/** The pitches of a kind of mission; a project keeps its own (organising one is the same work everywhere). */
function textsOf(kind: GenericKind, known: boolean): { pitch: SlotTexts; risk: SlotTexts } {
  return known || kind === "projet" ? { pitch: PITCH[kind], risk: RISK[kind] } : { pitch: NEIGHBOUR_PITCH[kind], risk: NEIGHBOUR_RISK[kind] };
}

/** Typical years of a role of the base; the senior profile starts higher. */
function years(role: string): [number, number] {
  const r = roleInfo(role);
  return r ? [r[1], r[2]] : [3, 15];
}

function genericTargets(ctx: Ctx, kind: GenericKind): TargetSpec[] {
  const p = picks(ctx, kind);
  const { pitch, risk } = textsOf(kind, p.known);
  const out: TargetSpec[] = [];
  const add = (slot: Slot, pick: Pick | undefined, fit: 1 | 2 | 3 | 4, extra: { planB?: true } = {}) => {
    if (!pick) return;
    const [lo, hi] = years(pick.role);
    const min = slot === "senior" ? Math.max(lo, 8) : slot === "planB" ? Math.max(lo, 1) : Math.max(lo, 3);
    // Profiles of the base seen for this kind of role (mockup scale, about a tenth of the live base).
    const inBase = Math.max(4, Math.round(((hi - lo + 4) * (slot === "planB" ? 3 : 2)) / (slot === "senior" ? 2 : 1)));
    out.push(
      target({
        id: `g-${kind}-${slot}`,
        title: pick.title,
        pitch: pitch[slot],
        risk: risk[slot],
        fit,
        roles: [pick.role],
        min,
        typical: [lo, hi],
        count: [inBase, inBase * 8],
        ...extra,
        card: [`${min} ans et plus${slot === "senior" ? ", dont des missions comparables" : ""}`, pitch[slot].replace(/\.$/, ""), risk[slot].replace(/^Risque : /, "").replace(/\.$/, "").replace(/^./, (c) => c.toLocaleUpperCase("fr"))],
      }),
    );
  };
  add("core", p.core, 4);
  add("senior", p.senior, 3);
  add("alt", p.alt, 3);
  add("planB", p.planB, 2, { planB: true });
  return out;
}

/** « la personne travaillera-t-elle seule, ou avec une équipe en place ? » */
function aloneQuestion(kind: GenericKind): QuestionSpec<DecideEffect> {
  const seniorId = `g-${kind}-senior`;
  // To lead a team, the team is there by definition: what changes the order is whether it exists yet.
  const lead = kind === "encadrer";
  return {
    id: `generic.${kind}.decide`,
    ask: lead ? "l’équipe à encadrer est-elle déjà en place, ou à constituer ?" : "la personne travaillera-t-elle seule, ou avec une équipe déjà en place ?",
    why: lead
      ? "Une équipe à constituer demande quelqu’un qui a déjà recruté et monté une équipe ; une équipe en place, surtout quelqu’un d’opérationnel vite : cela change l’ordre des profils."
      : "Seule, il faudra de l’autonomie et du recul ; avec une équipe, surtout quelqu’un d’opérationnel vite : cela change l’ordre des profils.",
    answers: [
      {
        id: "alone",
        label: lead ? "À constituer" : "Seule",
        match: lead
          ? /\b(a constituer|a construire|a monter|a creer|a recruter|pas encore d'equipe|pas encore en place|from scratch|de zero)\b/
          : /^(seule?|en autonomie|autonome|toute? seule?)\b|\b(pas d'equipe|aucune equipe|personne autour|sans equipe|en solo|seule?)\b/,
        effect: {
          reply: lead
            ? "Alors je remonte le profil le plus **senior** en tête : monter une équipe, c’est d’abord savoir recruter."
            : "Alors je remonte le profil le plus **senior** en tête : seule, la personne devra décider sans appui.",
          ops: [{ id: seniorId, to: 1, fit: 4, tag: { kind: "raised", text: lead ? "remonté · équipe à constituer" : "remonté · travaillera seule" } }],
          lines: [line("equipe", "Équipe en place", lead ? "À constituer" : "Aucune, la personne travaillera seule", "said")],
          can: "capables de travailler en autonomie",
        },
      },
      {
        id: "team",
        label: lead ? "Déjà en place" : "Avec une équipe en place",
        match: new RegExp(`${NOT}.*(equipe|collegues|avec|en place|entoure|binome|groupe)`),
        effect: {
          reply: "Alors je garde cet ordre : avec une équipe en place, il faut surtout quelqu’un d’opérationnel vite.",
          lines: [line("equipe", "Équipe en place", "Une équipe déjà en place", "said")],
          can: "capables de s’intégrer vite",
        },
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier l’équipe en place avec le client**.",
        lines: [line("equipe", "Équipe en place", "À vérifier avec le client", "unclear")],
        toClarify: "L’équipe en place autour de la personne",
      }),
    ],
    free: freeDecide("equipe", "Équipe en place", "capables de tenir la mission"),
  };
}

/** The last question: the contract when it was not said, the start date otherwise. */
function lastQuestion(ctx: Ctx, kind: GenericKind): QuestionSpec<LastEffect> {
  const knows = (key: string) => ctx.conditions.some((c) => c.key === key) || ctx.need.lines.some((l) => l.key === key && l.provenance === "said");
  // « contract »: the « Type de contrat » of a reused fiche.
  if (!knows("contrat") && !knows("contract")) {
    return {
      id: `generic.${kind}.contract`,
      ask: "s’agit-il d’une mission, ou d’un poste en CDI ?",
      why: "C’est le dernier point qui change la recherche : les profils ouverts à une mission ne sont pas ceux qui cherchent un CDI.",
      line: line("contrat", "Contrat", "Mission ou CDI ?", "asking", "conditions"),
      answers: [
        {
          id: "mission",
          label: "Une mission",
          match: /(mission|freelance|independant|regie|portage|prestation|temps|mois)/,
          effect: { ack: "C’est noté : **une mission**.", line: { value: "Mission", provenance: "said" } },
        },
        {
          id: "cdi",
          label: "Un CDI",
          match: /(\bcdi\b|interne|embauche|recrutement|poste fixe|salarie)/,
          effect: { ack: "C’est noté : **un CDI**.", line: { value: "CDI", provenance: "said" } },
        },
        unknownAnswer<LastEffect>({
          ack: "D’accord, je note **le type de contrat à confirmer avec le client**.",
          line: { value: "À confirmer avec le client", provenance: "unclear" },
          toClarify: "Mission ou CDI",
        }),
      ],
      free: freeLast(),
    };
  }
  return {
    id: `generic.${kind}.start`,
    ask: "quand la personne doit-elle démarrer ?",
    why: "C’est le dernier point qui change la recherche : un démarrage rapide écarte les profils qui ont un long préavis.",
    line: line("demarrage", "Démarrage", "Quand ?", "asking", "conditions"),
    answers: [
      {
        id: "asap",
        label: "Dès que possible",
        match: new RegExp(`${NOT}.*(des que possible|asap|vite|urgent|tout de suite|maintenant|immediat|demain|semaine)`),
        effect: {
          ack: "C’est noté : **dès que possible**, je l’ajoute aux points communs.",
          line: { value: "Dès que possible", provenance: "said" },
          common: { point: { text: "Disponible rapidement" }, at: "end" },
        },
      },
      {
        id: "later",
        label: "Dans un à trois mois",
        match: /(mois|trimestre|rentree|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|plus tard|pas presse)/,
        effect: { ack: "C’est noté : **un démarrage dans un à trois mois**.", line: { value: "Dans un à trois mois", provenance: "said" } },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **la date de démarrage à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "La date de démarrage",
      }),
    ],
    free: freeLast(),
  };
}

const KIND_LABEL: Record<GenericKind, string> = {
  projet: "Mener un projet",
  renfort: "Renforcer une équipe",
  encadrer: "Encadrer une équipe",
};

const WHY: Record<GenericKind, string> = {
  projet: "mener un projet demande d’abord quelqu’un qui sait organiser et faire avancer, avant l’expertise du métier.",
  renfort: "pour renforcer une équipe, il faut surtout quelqu’un d’opérationnel dès l’arrivée.",
  encadrer: "encadrer une équipe demande de l’avoir déjà fait, plus que d’être le meilleur expert.",
};

const TASKS: Record<GenericKind, string[]> = {
  projet: ["Cadrer le projet et en tenir le planning", "Coordonner les équipes et rendre compte", "Livrer le projet et sécuriser sa mise en service"],
  renfort: ["Prendre en main le travail dès l’arrivée", "Livrer ce qui est attendu, au rythme de l’équipe", "Partager ce qui est fait et rendre compte"],
  encadrer: ["Encadrer l’équipe et lui donner un cap", "Fixer les priorités avec la direction", "Faire grandir les personnes de l’équipe"],
};

const FIRST_COMMON: Record<GenericKind, string> = {
  projet: "A déjà mené un projet comparable",
  renfort: "Opérationnel·le dès l’arrivée",
  encadrer: "A déjà encadré une équipe",
};

/** « pour accompagner un assureur sur sa mise en conformité DORA »: an infinitive after « pour », not a noun. */
const PURPOSE =
  /\b(?:pour|afin\s+de|afin\s+d['’])\s*(?!(?:notre|votre|leurs?|entre|contre|autre|être|janvier|février|septembre|octobre|novembre|décembre|hier)\b)(\p{L}+(?:er|ir|re)\b[^,.;:!?()\n]*)/iu;
/** Where the conditions start (« pendant 6 mois », « à Lyon », « en CDI »): not part of the mission. */
const PURPOSE_STOP =
  /\s+(?:pendant|durant|pour\s+(?:une\s+durée|\d)|sur\s+\d|à\s+partir|dès|d['’]ici|avant\s+(?:le|la|l['’]|fin|\d)|basée?s?|à\s+\p{Lu}|en\s+(?:cdi|cdd|freelance|régie|portage|télétravail|remote)|\d).*$/iu;

/**
 * « pour la mise en conformité DORA d’un assureur »: a subject after « pour la / le / les / l’ », in
 * lower case (not a client such as « pour la Caisse Rhodanienne »), nor a duration or a team.
 */
const PURPOSE_NOUN =
  /\b[Pp]our\s+((?:[Ll]a|[Ll]es?)\s+|[Ll]['’]\s*)(?!(?:compte|client\p{L}*|moment|instant|durée|rentrée|mois|semaines?|année|fin|début|démarrage|suite|équipes?|banque|assur\p{L}*|mutuelle|société|entreprise|groupe|marque)\b)(\p{Ll}[^,.;:!?()\n]*)/u;

/**
 * The mission said in the first message, as typed (REC-212): « Accompagner un assureur sur sa mise
 * en conformité DORA », or « Mise en conformité DORA d’un assureur » (`after`: « la mise en… », as
 * it reads after « pour »).
 */
function purposeOf(ctx: Ctx): { text: string; after: string } | undefined {
  const m = ctx.first.match(PURPOSE);
  const said = m ? clean(m[1].replace(PURPOSE_STOP, "")) : undefined;
  if (said && words(said) >= 2 && words(said) <= 16) return { text: cap(said), after: lowerFirst(said) };
  const noun = ctx.first.match(PURPOSE_NOUN);
  const subject = noun ? clean(noun[2].replace(PURPOSE_STOP, "")) : undefined;
  if (!noun || !subject || words(subject) < 2 || words(subject) > 16) return undefined;
  return { text: cap(subject), after: `${noun[1].toLocaleLowerCase("fr").trim()}${/['’]$/.test(noun[1].trim()) ? "" : " "}${subject}` };
}

function words(s: string): number {
  return s.split(" ").length;
}

/** What the person will do: as the recruiter typed it (REC-212), as the first message said it, or the kind of mission chosen. */
function missionOf(ctx: Ctx, kind: GenericKind): string {
  const said = ctx.missionAnswer && norm(ctx.missionAnswer) !== norm(KIND_LABEL[kind]) ? cap(clean(ctx.missionAnswer)) : undefined;
  if (said) return said;
  // A posting that says the mission (« Mission : piloter la refonte du reporting réglementaire »).
  const posted = ctx.origin === "jobPosting" || looksLikePosting(ctx.first) ? postingMission(ctx.first) : undefined;
  if (posted) return posted.replace(/\.$/, "");
  const purpose = purposeOf(ctx);
  if (!purpose) return `${KIND_LABEL[kind]}${clientIn(ctx)}`;
  // « Encadrer une équipe pour livrer la nouvelle offre », unless the purpose already says it.
  return kind === "encadrer" && !/^(encadr|manag|dirig|anim|pilot)/.test(norm(purpose.text)) ? `${KIND_LABEL[kind]} pour ${purpose.after}` : purpose.text;
}

function genericTrack(kind: GenericKind): TrackSpec {
  return {
    id: kind,
    objet: (ctx) => missionOf(ctx, kind),
    headline: (ctx) => {
      const title = titleOf(ctx);
      const mission = missionOf(ctx, kind);
      return title ? `${cap(title)} : ${mission.charAt(0).toLocaleLowerCase("fr")}${mission.slice(1)}` : mission;
    },
    // « Renforcer une équipe » already says the team is there.
    summary: (ctx, decided) => `${missionOf(ctx, kind)}${decided === "alone" ? ", en autonomie" : decided === "team" && kind !== "renfort" ? ", avec l’équipe en place" : ""}.`,
    why: () => WHY[kind],
    naiveLead: (phrase) => `${cap(phrase)} est un bon point de départ, mais pas le seul profil possible`,
    targets: (ctx) => genericTargets(ctx, kind),
    experience: {
      min: kind === "renfort" ? 3 : 5,
      max: kind === "renfort" ? 12 : 15,
      note:
        kind === "renfort"
          ? "J’ai proposé 3 à 12 ans : il faut quelqu’un d’autonome tout de suite, le profil senior en demande 8 (repère sur la barre)."
          : "J’ai proposé 5 à 15 ans : la mission demande de l’expérience, le profil senior en demande 8 (repère sur la barre).",
    },
    decide: () => aloneQuestion(kind),
    last: (ctx) => lastQuestion(ctx, kind),
    tasks: () => TASKS[kind],
    common: (ctx): CommonPoint[] => [
      { text: FIRST_COMMON[kind] },
      ...ctx.tech.slice(0, 3).map((text) => ({ text })),
      ...sectorPoint(ctx),
      ...languagePoints(ctx),
      ...conditionsToClarify(ctx),
    ],
    can: kind === "encadrer" ? "capables d’encadrer l’équipe" : kind === "projet" ? "capables de mener le projet" : "capables de tenir la mission",
  };
}

export const GENERIC_TRACKS: Record<GenericKind, TrackSpec> = {
  projet: genericTrack("projet"),
  renfort: genericTrack("renfort"),
  encadrer: genericTrack("encadrer"),
};

/** The generic domain: its mission question has the wording of the draft of the demo as an alias. */
export const generic: DomainSpec = {
  id: "generic",
  keywords: [],
  name: (ctx) => {
    const title = titleOf(ctx);
    return title ? `Mission ${title}` : undefined;
  },
  draftHeadline: (ctx) => {
    const phrase = titlePhrase(ctx);
    return phrase ? `${cap(phrase)}${clientIn(ctx)}, mission encore à préciser` : `Une mission${clientIn(ctx)}, encore à préciser`;
  },
  mission: {
    ask: "Que devra faire la personne, concrètement ?",
    aliases: ["que devra faire cette personne"],
    pending: "Ce que la personne devra faire ?",
    choices: [
      { label: "Mener un projet", match: /projet|programme|chantier|mettre en place|deployer|lancer|construire|migrer|refondre/, track: "projet" },
      { label: "Renforcer une équipe", match: /renfort|renforcer|aider|epauler|soutenir|bras|charge de travail|production|realiser|developper|operationnel/, track: "renfort" },
      { label: "Encadrer une équipe", match: /encadr|manag|diriger|chef d'equipe|responsable d'equipe|prendre la tete|animer l'equipe|lead/, track: "encadrer" },
    ],
    fallback: "renfort",
  },
  tracks: [GENERIC_TRACKS.projet, GENERIC_TRACKS.renfort, GENERIC_TRACKS.encadrer],
};

/** « Encadrer une équipe » is tested first: « piloter une équipe » is not a project. */
export const GENERIC_MATCH_ORDER: GenericKind[] = ["encadrer", "projet", "renfort"];
