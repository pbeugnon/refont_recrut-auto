// Migration vers le cloud: the domain of the demo (« Je cherche un PO pour une mission de migration
// cloud chez un client, une banque. »). The data track replays mockups 02 → 03 word for word.

import type { CommonPoint } from "../../../../data/need";
import { DATA_PLATFORMS, techOf } from "../extract";
import { cap, joinFr, norm, slug } from "../text";
import type { Ctx, DecideEffect, DomainSpec, LastEffect, QuestionSpec, TrackSpec } from "../types";
import {
  asks,
  clientIn,
  clientOfPhrase,
  conditionsToClarify,
  deadlineQuestion,
  freeDecide,
  freeLast,
  languagePoints,
  line,
  saidTech,
  sectorPoint,
  target,
  unknownAnswer,
} from "./shared";

const PO = /\bpo\b|product owner|chef(?:fe)? de produit/;
const PO_DATA = /\bpo data\b|product owner data/;

const to = (ctx: Ctx) => ctx.cloud ?? "le cloud";

function teamDone(ctx: Ctx): string {
  return ctx.team ? `avec l’équipe${ctx.team.kind ? ` ${ctx.team.kind}` : ""} en place` : "";
}

// ---------- L’entrepôt de données ----------

function platformEffect(p: string): LastEffect {
  return {
    ack: `C’est noté : **${p}**, je l’ajoute aux points communs.`,
    line: { value: p, provenance: "said" },
    common: { point: { text: p }, at: "afterFirst" },
  };
}

/** « Snowflake est-il indispensable, ou une autre plateforme cloud data suffit ? » (02). */
function platformRequired(p: string): QuestionSpec<LastEffect> {
  const n = norm(p);
  return {
    id: "migration.data.last",
    ask: `${p} est-il indispensable, ou une autre plateforme cloud data suffit ?`,
    why: `C’est le dernier point qui change la recherche : il dit si l’expérience de ${p} est obligatoire.`,
    line: line(`tech:${slug(p)}`, p, "Indispensable, ou toute plateforme cloud data ?", "asking"),
    answers: [
      {
        id: "required",
        label: `${p} indispensable`,
        match: new RegExp(
          `^${n}$|^(?!.*\\b(pas|non|toute|autre|n'importe|peu importe)\\b).*(indispensable|obligatoire|impose|exige|imperati|non negociable|absolument|forcement|^oui|uniquement|seulement)`,
        ),
        effect: {
          ack: `C’est noté : **${p} indispensable**, je l’ajoute aux points communs.`,
          line: { value: "Indispensable, confirmé par vous", provenance: "said" },
          common: { point: { text: p }, at: "afterFirst" },
          evolution: { from: `« ${p} »`, to: "Indispensable, confirmé par vous" },
        },
      },
      {
        id: "any",
        label: "Toute plateforme cloud data",
        match: /(toute|n'importe|autre|equivalent|peu importe|pas indispensable|pas obligatoire|pas forcement|^non\b|databricks|bigquery|redshift|fabric|ouvert|flexible|apprecie|un plus|bonus)/,
        effect: {
          ack: `C’est noté : **toute plateforme cloud data** convient, ${p} reste un plus.`,
          line: { value: `Toute plateforme cloud data, ${p} apprécié`, provenance: "said" },
          common: { point: { text: `${p} · apprécié`, kind: "appreciated" }, at: "beforeAppreciated" },
        },
      },
      unknownAnswer<LastEffect>({
        ack: `D’accord, je note **${p} à confirmer avec le client**.`,
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: `${p} indispensable ou non`,
        common: { point: { text: `${p} à préciser`, kind: "toClarify" }, at: "end" },
      }),
    ],
    free: freeLast(),
  };
}

/** No platform said yet: « la plateforme cible est-elle déjà choisie ? ». */
function platformChosen(): QuestionSpec<LastEffect> {
  return {
    id: "migration.data.platform",
    ask: "la plateforme cible est-elle déjà choisie ?",
    why: "C’est le dernier point qui change la recherche : la plateforme cible dit quelle expérience chercher.",
    line: line("plateforme", "Plateforme cible", "Déjà choisie ?", "asking"),
    answers: [
      { id: "snowflake", label: "Snowflake", match: /snowflake/, effect: platformEffect("Snowflake") },
      { id: "databricks", label: "Databricks", match: /databricks/, effect: platformEffect("Databricks") },
      {
        id: "open",
        label: "Pas encore choisie",
        match: /(pas encore|pas choisi|^non\b|en cours|a choisir|ouvert|aucune)/,
        effect: {
          ack: "C’est noté : **la plateforme n’est pas encore choisie**. Connaître plusieurs plateformes cloud data devient un plus.",
          line: { value: "Pas encore choisie", provenance: "said" },
          common: { point: { text: "Plusieurs plateformes cloud data · apprécié", kind: "appreciated" }, at: "beforeAppreciated" },
        },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **la plateforme cible à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "La plateforme cible de la migration",
      }),
    ],
    free: (text) => {
      const p = techOf(text).find((t) => DATA_PLATFORMS.includes(t));
      return p ? platformEffect(p) : freeLast()(text);
    },
  };
}

const data: TrackSpec = {
  id: "data",
  objet: (ctx) =>
    `Migration de l’entrepôt de données${ctx.onPrem ? " on-premise" : ""} vers ${ctx.platform ?? "le cloud"}${ctx.platform && ctx.cloud ? ` sur ${ctx.cloud}` : ""}`,
  lines: (ctx) =>
    ctx.team ? [line("equipe", "Équipe en place", ctx.team.kind === "data" && ctx.team.present && !ctx.team.size ? "Data engineers déjà présents" : ctx.team.value, "said")] : [],
  headline: (ctx) => `Piloter la migration d’un entrepôt de données vers ${ctx.platform ?? to(ctx)}`,
  summary: (ctx, decided) => {
    const start = `Piloter la migration de l’entrepôt de données${clientOfPhrase(ctx)} vers ${ctx.platform ?? to(ctx)}${ctx.platform && ctx.cloud ? ` sur ${ctx.cloud}` : ""}`;
    if (decided === "nobody") return `${start}, et trancher les choix techniques à la place d’un architecte absent.`;
    if (decided === "internal") return `${start}, avec l’architecte du client pour les choix techniques.`;
    return `${start}.`;
  },
  why: () => "piloter une migration d’entrepôt demande de comprendre les données et l’architecture cible.",
  targets: () => [
    target({
      id: "po-data",
      title: "PO Data",
      pitch: "Connaît les données et sait piloter un backlog de migration.",
      risk: "Risque : peut manquer de profondeur sur l’architecture cible.",
      fit: 4,
      roles: ["PO Data"],
      min: 5,
      typical: [4, 12],
      count: [22, 180],
      alias: PO_DATA,
      card: ["5 ans et plus comme PO sur des sujets data", "Prioriser un backlog de migration, parler aux métiers", "Un PO uniquement orienté produit web", "Ne cherche pas"],
    }),
    target({
      id: "po-technique",
      title: "PO technique, profil architecte",
      pitch: "La double compétence idéale, produit et architecture.",
      risk: "Risque : profil rare, recherche plus longue.",
      fit: 3,
      // A PO with a technical past, or a project manager who knows the cloud data stack: not a
      // subset of « PO Data », so the target adds its own profiles to the count.
      roles: ["Product Owner technique", "Chef·fe de projet"],
      skills: ["AWS", "Snowflake", "Terraform"],
      min: 7,
      typical: [7, 15],
      count: [8, 40],
      card: ["PO ou chef de projet avec un passé d’architecte", "Les deux casquettes, produit et technique", "Recherche plus longue"],
    }),
    target({
      id: "architecte-cloud-data",
      title: "Architecte cloud data",
      pitch: "Tranche les choix d’architecture et sécurise la migration.",
      risk: "Risque : moins à l’aise avec le pilotage et les métiers.",
      fit: 3,
      roles: ["Architecte cloud data", "Data Architect"],
      min: 8,
      typical: [8, 18],
      count: [17, 95],
      alias: /architect/,
      card: ["8 ans et plus, dont 3 en architecture data cloud", "Concevoir l’architecture cible et la défendre", "Goût pour le pilotage à vérifier en entretien"],
    }),
    target({
      id: "po-data-engineer",
      title: "PO Data Engineer",
      pitch: "Ancien data engineer devenu PO : solide sur la migration.",
      risk: "Risque : moins expérimenté sur le cadrage et le pilotage.",
      fit: 2,
      planB: true,
      // A data engineer who already held the team's backlog: the agile skills tell them apart.
      roles: ["Lead Data Engineer", "Data Engineer"],
      skills: ["Méthodes agiles", "Scrum"],
      min: 4,
      typical: [3, 10],
      count: [31, 210],
      alias: /data engineer/,
      card: ["4 ans et plus, dont une partie comme PO", "Les pièges techniques d’une migration de données", "Cadrage et pilotage à vérifier en entretien"],
    }),
    target({
      id: "po-classique",
      title: "PO classique, orienté métier",
      pitch: "Le titre demandé au départ.",
      risk: "Risque : ne pourra pas trancher seul·e les choix techniques.",
      fit: 1,
      naive: true,
      roles: ["Product Owner", "Product Manager"],
      min: 3,
      typical: [3, 14],
      count: [58, 640],
      alias: PO,
    }),
  ],
  experience: {
    min: 5,
    max: 12,
    note: "J’ai proposé 5 à 12 ans : 5 ans suffisent pour un PO Data, l’architecte en demande 8 (repère sur la barre). Au-delà de 12 ans, les profils visent plutôt des postes de direction.",
  },
  decide: (ctx): QuestionSpec<DecideEffect> => {
    const naive = asks(ctx, PO) && !asks(ctx, PO_DATA);
    const missing = ctx.missing;
    const pilot = !!missing && /pilot/.test(norm(missing.value));
    return {
      id: "migration.data.decide",
      ask: "qui tranche les choix techniques côté client aujourd’hui ?",
      why: "Sans décideur technique chez le client, la personne devra trancher elle-même : cela change l’ordre des profils.",
      answers: [
        {
          id: "internal",
          label: "Un architecte interne",
          match: /^(?!.*\b(personne|aucun|aucune|pas|plus|sans)\b).*(architect|interne|cto|dsi|tech lead|lead tech|responsable technique|direct\w* technique)/,
          effect: {
            reply: `Alors le pilotage prime : l’architecte du client tranchera la technique. Je garde le **PO Data** en tête et je passe l’architecte cloud data en plan B.${naive ? " Le PO classique redevient possible." : ""}`,
            ops: [
              { id: "architecte-cloud-data", to: 4, fit: 2, tag: { kind: "planB", text: "plan B · l’architecte du client tranche" }, checked: false },
              { id: "po-classique", fit: 2, tag: null, risk: "Possible ici : l’architecte du client tranchera les choix techniques." },
            ],
            lines: [line("manque", "Ce qui manque", pilot ? "Le pilotage, avec l’architecte du client pour la technique" : "Le pilotage, l’architecte du client tranche la technique", "deduced")],
            headlineSuffix: ", avec l’architecte du client",
            can: "capables de piloter la migration",
          },
        },
        {
          id: "nobody",
          label: "Personne",
          match: /^(personne|aucun|aucune|nobody|nul)\b|\b(personne ne|aucun architecte|pas d'architecte|plus d'architecte|sans architecte|n'(?:ont|a) (?:pas|plus) d|poste vacant|est parti|depart)/,
          effect: {
            reply: `Alors je remonte **l’architecte cloud** en 2ᵉ position : sans architecte chez le client, la personne devra trancher elle-même.${naive ? " Et je déconseille le PO classique." : ""}`,
            ops: [
              {
                id: "architecte-cloud-data",
                to: 2,
                fit: 4,
                tag: { kind: "raised", text: "remonté · aucun architecte chez le client" },
                pitch: "Tranche les choix techniques que personne ne porte aujourd’hui.",
              },
              { id: "po-classique", fit: 1, tag: { kind: "discouraged", text: "déconseillé" }, risk: "Ne pourra pas trancher les choix techniques sans architecte chez le client." },
            ],
            lines: [
              line(
                "manque",
                "Ce qui manque",
                pilot ? "Le pilotage, et les arbitrages techniques que personne ne porte" : missing ? `${missing.value}, et les arbitrages techniques que personne ne porte` : "Les arbitrages techniques, que personne ne porte",
                "deduced",
              ),
            ],
            headlineSuffix: ", sans architecte côté client",
            ...(missing ? { evolution: { from: `« ${cap(missing.clause)} »`, to: "Il manque aussi un décideur technique" } } : {}),
            can: "capables de piloter *et* d’arbitrer",
          },
        },
        unknownAnswer<DecideEffect>({
          reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client qui tranche les choix techniques**.",
          lines: [line("arbitrage", "Choix techniques", "Qui tranche côté client : à vérifier", "unclear")],
          toClarify: "Qui tranche les choix techniques côté client",
          can: "capables de piloter la migration",
        }),
      ],
      free: freeDecide("arbitrage", "Choix techniques", "capables de piloter la migration"),
    };
  },
  last: (ctx) => (ctx.platform ? platformRequired(ctx.platform) : platformChosen()),
  tasks: (ctx, decided) => [
    `Piloter le plan de migration et le backlog${ctx.team ? ` ${teamDone(ctx)}` : ""}`,
    decided === "internal"
      ? "Construire l’architecture cible avec l’architecte du client"
      : `Trancher les choix d’architecture cible${ctx.platform || ctx.cloud ? ` sur ${joinFr([ctx.platform ?? "", ctx.cloud ?? ""])}` : ""}`,
    "Rendre compte au client et sécuriser la bascule",
  ],
  common: (ctx): CommonPoint[] => [
    { text: "A déjà mené une migration de données vers le cloud" },
    ...(ctx.cloud ? [{ text: ctx.cloud }] : []),
    ...sectorPoint(ctx),
    ...languagePoints(ctx, "Anglais professionnel"),
    ...conditionsToClarify(ctx),
  ],
  can: "capables de piloter la migration",
};

// ---------- Des applications métier ----------

const apps: TrackSpec = {
  id: "apps",
  objet: (ctx) => `Migration des applications métier${clientOfPhrase(ctx)} vers ${to(ctx)}`,
  headline: (ctx) => `Piloter la migration des applications métier vers ${to(ctx)}`,
  summary: (ctx, decided) => {
    const start = `Piloter la migration des applications métier${clientOfPhrase(ctx)} vers ${to(ctx)}`;
    if (decided === "rehost") return `${start}, en les reprenant telles quelles pour tenir les délais.`;
    if (decided === "modernize") return `${start}, en les modernisant au passage.`;
    return `${start}.`;
  },
  why: () => "migrer des applications métier demande de tenir un planning de bascule et de comprendre l’architecture cible.",
  targets: () => [
    target({
      id: "cp-migration-cloud",
      title: "Chef·fe de projet migration cloud",
      pitch: "Tient le planning de bascule et coordonne les équipes métier et techniques.",
      risk: "Risque : moins à l’aise sur les choix d’architecture.",
      fit: 4,
      roles: ["Chef·fe de projet", "Directeur·rice de projet"],
      min: 5,
      count: [34, 260],
      alias: /chef(?:fe)? de projet|project manager|directeur de projet/,
      card: ["5 ans et plus, dont une migration menée jusqu’à la bascule", "Construire un plan de migration application par application", "Un profil uniquement fonctionnel, sans culture technique", "Ne cherche pas"],
    }),
    target({
      id: "architecte-cloud",
      title: "Architecte cloud",
      pitch: "Conçoit l’architecture cible et sécurise la bascule.",
      risk: "Risque : moins à l’aise avec le pilotage et les métiers.",
      fit: 3,
      roles: ["Architecte cloud"],
      min: 8,
      count: [21, 120],
      alias: /architect/,
      card: ["8 ans et plus, dont des migrations vers le cloud", "Choisir comment reprendre chaque application", "Goût pour le pilotage à vérifier en entretien"],
    }),
    target({
      id: "ingenieur-cloud",
      title: "Ingénieur·e cloud",
      pitch: "Fait la migration de ses mains, application par application.",
      risk: "Risque : ne pilotera pas seul·e le projet.",
      fit: 3,
      roles: ["Ingénieur·e cloud"],
      min: 4,
      count: [29, 230],
      alias: /ingenieur cloud|cloud engineer/,
      card: ["4 ans et plus sur le cloud", "Migrer, tester et basculer une application", "Profil d’exécution : le pilotage reste à porter"],
    }),
    target({
      id: "devops-migration",
      title: "Ingénieur·e DevOps",
      pitch: "Automatise les déploiements et sécurise la bascule.",
      risk: "Risque : centré sur l’outillage plus que sur les applications.",
      fit: 2,
      planB: true,
      roles: ["Ingénieur·e DevOps"],
      min: 3,
      count: [38, 320],
      alias: /devops/,
    }),
    target({
      id: "po-migration",
      title: "PO classique, orienté métier",
      pitch: "Le titre demandé au départ.",
      risk: "Risque : ne portera ni le planning de bascule ni les choix techniques.",
      fit: 1,
      naive: true,
      roles: ["Product Owner"],
      min: 3,
      count: [41, 520],
      alias: PO,
    }),
  ],
  experience: {
    min: 5,
    max: 15,
    note: "J’ai proposé 5 à 15 ans : 5 ans suffisent pour mener la migration d’une application, l’architecte en demande 8 (repère sur la barre).",
  },
  decide: () => ({
    id: "migration.apps.decide",
    ask: "les applications seront-elles reprises telles quelles, ou modernisées en passant ?",
    why: "Reprendre à l’identique demande surtout des bras ; moderniser demande d’abord des choix d’architecture.",
    answers: [
      {
        id: "rehost",
        label: "Reprises telles quelles",
        match: /(telles? quelles?|tel quel|a l'identique|lift|rehost|sans (les )?modifier|juste (les )?deplacer|replatform|identique)/,
        effect: {
          reply: "Alors je remonte **l’ingénieur·e cloud** en 2ᵉ position : une reprise à l’identique demande surtout des bras qui connaissent le cloud.",
          ops: [{ id: "ingenieur-cloud", to: 2, fit: 4, tag: { kind: "raised", text: "remonté · reprise à l’identique" } }],
          can: "capables de mener la bascule",
        },
      },
      {
        id: "modernize",
        label: "Modernisées en passant",
        match: /(modernis|refon|refactor|reecri|cloud native|conteneur|kubernetes|microservice|amelior|transform)/,
        effect: {
          reply: "Alors je remonte **l’architecte cloud** en tête : moderniser en migrant, c’est d’abord des choix d’architecture.",
          ops: [{ id: "architecte-cloud", to: 1, fit: 4, tag: { kind: "raised", text: "remonté · applications modernisées" } }],
          can: "capables de concevoir *et* de migrer",
        },
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client si les applications seront modernisées**.",
        lines: [line("modernisation", "Modernisation", "À vérifier avec le client", "unclear")],
        toClarify: "Reprendre les applications telles quelles, ou les moderniser",
      }),
    ],
    free: freeDecide("modernisation", "Modernisation", "capables de mener la migration"),
  }),
  last: (ctx) => deadlineQuestion("migration.apps.last", ctx),
  tasks: () => [
    "Établir le plan de migration, application par application",
    "Coordonner les équipes métier et techniques jusqu’à la bascule",
    "Sécuriser la bascule et rendre compte au client",
  ],
  common: (ctx) => [
    { text: "A déjà mené une migration d’applications vers le cloud" },
    ...(ctx.cloud ? [{ text: ctx.cloud }] : []),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ],
  can: "capables de mener la migration",
};

// ---------- Toute l’infrastructure ----------

const infra: TrackSpec = {
  id: "infra",
  objet: (ctx) => `Migration de l’infrastructure${clientOfPhrase(ctx)} vers ${to(ctx)}`,
  headline: (ctx) => `Piloter la migration de l’infrastructure vers ${to(ctx)}`,
  summary: (ctx, decided) => {
    const start = `Migrer l’infrastructure${clientOfPhrase(ctx)} vers ${to(ctx)}`;
    if (decided === "internal") return `${start}, et préparer l’équipe interne qui l’exploitera.`;
    if (decided === "provider") return `${start}, jusqu’à la remise à l’infogérant.`;
    return `${start}.`;
  },
  why: () => "migrer une infrastructure demande une architecture cible solide avant les bras pour la bascule.",
  targets: () => [
    target({
      id: "architecte-cloud-infra",
      title: "Architecte cloud",
      pitch: "Dessine l’infrastructure cible et pilote la bascule.",
      risk: "Risque : souvent au-dessus du budget.",
      fit: 4,
      roles: ["Architecte cloud"],
      min: 8,
      count: [21, 120],
      alias: /architect/,
      card: ["8 ans et plus, dont des migrations d’infrastructure", "Concevoir l’infrastructure cible et la faire valider", "Un profil uniquement réseau ou poste de travail", "Ne cherche pas"],
    }),
    target({
      id: "ingenieur-cloud-infra",
      title: "Ingénieur·e cloud",
      pitch: "Construit et migre l’infrastructure, brique par brique.",
      risk: "Risque : moins de recul sur l’architecture d’ensemble.",
      fit: 3,
      roles: ["Ingénieur·e cloud"],
      min: 5,
      count: [26, 230],
      alias: /ingenieur cloud|cloud engineer/,
      card: ["5 ans et plus sur le cloud", "Automatiser l’infrastructure (Terraform)", "Vision d’ensemble à vérifier en entretien"],
    }),
    target({
      id: "lead-devops-infra",
      title: "Lead DevOps",
      pitch: "Automatise l’infrastructure et prépare l’exploitation.",
      risk: "Risque : profil rare.",
      fit: 3,
      roles: ["Lead DevOps"],
      min: 7,
      count: [9, 60],
      alias: /devops/,
      card: ["7 ans et plus, dont l’encadrement d’une équipe", "Outiller l’exploitation et former l’équipe", "Recherche plus longue"],
    }),
    target({
      id: "finops-infra",
      title: "Consultant·e FinOps",
      pitch: "Garde la facture cloud sous contrôle dès la migration.",
      risk: "Risque : ne fera pas la migration.",
      fit: 2,
      planB: true,
      roles: ["Consultant·e FinOps"],
      min: 4,
      count: [6, 45],
      alias: /finops/,
    }),
  ],
  experience: {
    min: 5,
    max: 15,
    note: "J’ai proposé 5 à 15 ans : 5 ans suffisent pour un·e ingénieur·e cloud, l’architecte en demande 8 (repère sur la barre).",
  },
  decide: () => ({
    id: "migration.infra.decide",
    ask: "qui exploitera l’infrastructure une fois migrée ?",
    why: "Si l’équipe interne exploite, il faudra l’outiller et la former : cela change l’ordre des profils.",
    answers: [
      {
        id: "internal",
        label: "L’équipe interne",
        match: /^(?!.*\b(infogeran|prestataire|externe)).*(interne|equipe|nous|eux|en interne|la dsi|les ops|exploitation)/,
        effect: {
          reply: "Alors je remonte le profil **Lead DevOps** en 2ᵉ position : il faudra outiller et former l’équipe interne qui exploitera.",
          ops: [{ id: "lead-devops-infra", to: 2, fit: 4, tag: { kind: "raised", text: "remonté · l’équipe interne exploitera" } }],
          can: "capables de migrer *et* de transmettre",
        },
      },
      {
        id: "provider",
        label: "Un infogérant",
        match: /(infogeran|prestataire|externe|msp|sous-trait|outsourc|tiers)/,
        effect: {
          reply: "Alors la migration prime : je garde **l’architecte cloud** en tête et je passe le profil Lead DevOps en plan B, puisque l’infogérant exploitera.",
          ops: [{ id: "lead-devops-infra", to: 4, fit: 2, tag: { kind: "planB", text: "plan B · l’infogérant exploitera" }, checked: false }],
          lines: [line("exploitation", "Exploitation", "Par un infogérant", "said")],
          can: "capables de mener la migration",
        },
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client qui exploitera l’infrastructure**.",
        lines: [line("exploitation", "Exploitation", "À vérifier avec le client", "unclear")],
        toClarify: "Qui exploitera l’infrastructure après la migration",
      }),
    ],
    free: freeDecide("exploitation", "Exploitation", "capables de mener la migration"),
  }),
  last: (ctx) => deadlineQuestion("migration.infra.last", ctx),
  tasks: () => [
    "Concevoir l’infrastructure cible et le plan de migration",
    "Migrer les environnements et sécuriser la bascule",
    "Préparer l’exploitation et maîtriser les coûts du cloud",
  ],
  common: (ctx) => [
    { text: "A déjà migré une infrastructure vers le cloud" },
    ...(ctx.cloud ? [{ text: ctx.cloud }] : []),
    ...saidTech(ctx, ["Terraform", "Kubernetes"]).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ],
  can: "capables de mener la migration",
};

export const migration: DomainSpec = {
  id: "migration",
  keywords: [
    [/migr/, 3],
    [/\bcloud\b/, 1.5],
    [/entrepot de donnees|data ?warehouse|datawarehouse|data lake|datalake/, 1.5],
    [/on[- ]?prem|datacenter|data center|bascule|lift and shift|move to cloud/, 2],
    [/snowflake|databricks|bigquery|redshift/, 1],
    [/\baws\b|azure|\bgcp\b|google cloud/, 1],
  ],
  name: (ctx) => {
    const all = norm(ctx.all);
    return /\bcloud\b|\baws\b|azure|gcp/.test(all) ? "Mission migration cloud" : /data|donnees/.test(all) ? "Mission migration data" : "Mission migration";
  },
  draftHeadline: (ctx) => `Une migration${/\bcloud\b/.test(norm(ctx.all)) ? " cloud" : ""}${clientIn(ctx)}, encore à préciser`,
  mission: {
    ask: "Que migre-t-on exactement ?",
    pending: "Entrepôt de données, applications métier ou infrastructure ?",
    choices: [
      {
        label: "L’entrepôt de données",
        match: /entrepot|donnees|\bdata\b|warehouse|data ?lake|snowflake|databricks|bigquery|redshift|decisionnel|\bbi\b/,
        track: "data",
      },
      { label: "Des applications métier", match: /applic|appli\b|\bapps?\b|metier|\bcrm\b|\berp\b|logiciel|\bsap\b|salesforce|portail|\bsi\b/, track: "apps" },
      { label: "Toute l’infrastructure", match: /infra|serveur|datacenter|data center|reseau|\bvm\b|machines|\btout\b|toute|ensemble|systeme/, track: "infra" },
    ],
    fallback: "apps",
  },
  tracks: [data, apps, infra],
};
