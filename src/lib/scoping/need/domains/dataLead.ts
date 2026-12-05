// Reprendre une équipe data: the example of 01·0 « Quelqu’un pour reprendre une équipe data de six
// personnes qui manque de cap ». What the team produces decides the profile.

import type { CommonPoint } from "../../../../data/need";
import { numberWord } from "../text";
import type { Ctx, DecideEffect, DomainSpec, LastEffect, QuestionSpec, TargetOp, TargetSpec, TrackSpec } from "../types";
import { conditionsToClarify, freeDecide, freeLast, keep, languagePoints, line, NOT, raise, saidTech, sectorPoint, target, unknownAnswer } from "./shared";

/** « une équipe data de six personnes », « l’équipe data ». */
function team(ctx: Ctx): string {
  if (ctx.team?.size) return `une équipe data de ${numberWord(ctx.team.size).toLocaleLowerCase("fr")} personnes`;
  return "l’équipe data";
}

const headOfData = (fit: 3 | 4) =>
  target({
    id: "head-of-data",
    title: "Head of Data",
    pitch: "Donne une vision d’ensemble et la porte auprès de la direction.",
    risk: "Risque : profil senior, peut viser plus large que l’équipe.",
    fit,
    roles: ["Head of Data"],
    min: 10,
    count: [24, 150],
    alias: /head of data|chief data|\bcdo\b|directeur data|directrice data|direct\w* (de la )?data/,
    card: ["10 ans et plus, dont la direction d’une équipe data", "Fixer un cap et le défendre auprès de la direction", "Un profil uniquement expert, sans management", "Ne cherche pas"],
  });

const dataManager = (fit: 2 | 3 | 4, planB = false) =>
  target({
    id: "data-manager",
    title: "Data Manager",
    pitch: "Fixe les priorités et la gouvernance des données avec les métiers.",
    risk: "Risque : parfois loin de la technique de l’équipe.",
    fit,
    ...(planB ? { planB: true as const } : {}),
    roles: ["Data Manager"],
    min: 7,
    count: [15, 95],
    alias: /data manager|manager data|responsable data/,
    card: ["7 ans et plus, dont l’animation d’une équipe data", "Arbitrer les demandes des métiers et tenir une feuille de route", "Aisance technique à vérifier en entretien"],
  });

const leadDE = (fit: 2 | 3 | 4, planB = false) =>
  target({
    id: "lead-data-engineer",
    title: "Lead Data Engineer",
    pitch: "Solide techniquement, entraîne l’équipe par l’exemple.",
    risk: "Risque : le management n’est pas toujours son cœur de métier.",
    fit,
    ...(planB ? { planB: true as const } : {}),
    roles: ["Lead Data Engineer"],
    min: 6,
    count: [26, 170],
    alias: /lead data engineer|data engineer/,
    card: ["6 ans et plus, dont un rôle de référent technique", "Fixer les standards de la plateforme et les faire tenir", "Goût pour le management à vérifier en entretien"],
  });

/** « le manque de cap vient-il des priorités des métiers, ou des choix techniques ? » with the effects of the track. */
function capQuestion(id: string, effects: { metiers: DecideEffect; technique: DecideEffect }): QuestionSpec<DecideEffect> {
  return {
    id,
    ask: "le manque de cap vient-il des priorités des métiers, ou des choix techniques ?",
    why: "Un cap qui manque côté métiers demande un profil qui arbitre ; côté technique, un profil qui tranche : cela change l’ordre.",
    answers: [
      { id: "metiers", label: "Des priorités des métiers", match: /(metier|priorit|business|demandes?|direction|sponsor|feuille de route|roadmap|utilisateurs|strateg)/, effect: effects.metiers },
      { id: "technique", label: "Des choix techniques", match: /(techni|architect|stack|outil|plateforme|dette|qualite|code|choix)/, effect: effects.technique },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client d’où vient le manque de cap**.",
        lines: [line("cap", "Origine du manque de cap", "À vérifier avec le client", "unclear")],
        toClarify: "D’où vient le manque de cap de l’équipe",
      }),
    ],
    free: freeDecide("cap", "Origine du manque de cap", "capables de redonner un cap"),
  };
}

const capLine = (value: string) => line("cap", "Origine du manque de cap", value, "said");

/** « la personne devra-t-elle aussi recruter pour l’équipe ? » */
function hiresQuestion(ctx: Ctx): QuestionSpec<LastEffect> {
  return {
    id: "dataLead.last",
    ask: "la personne devra-t-elle aussi recruter pour l’équipe ?",
    why: "C’est le dernier point qui change la recherche : avoir déjà recruté devient alors un point commun.",
    line: line("recrutement", "Recrutements", "À prévoir ?", "asking"),
    answers: [
      {
        id: "grow",
        label: "Oui, l’équipe va grandir",
        match: new RegExp(`${NOT}.*(oui|grandir|recrut|agrandir|embauch|croissance|renfort|postes? ouverts?)`),
        effect: {
          ack: "C’est noté : **l’équipe va grandir**, je l’ajoute aux points communs.",
          line: { value: "Oui, l’équipe va grandir", provenance: "said" },
          common: { point: { text: "A déjà recruté pour son équipe" }, at: "afterFirst" },
          ...(ctx.team ? { evolution: { from: `« ${ctx.team.value} »`, to: "Une équipe à faire grandir" } } : {}),
        },
      },
      {
        id: "stable",
        label: "Non, l’équipe est au complet",
        match: /(^non\b|complet|pas de recrut|stable|suffit|pas besoin|aucun)/,
        effect: { ack: "C’est noté : **l’équipe est au complet**, l’enjeu est de la faire avancer.", line: { value: "Non, l’équipe est au complet", provenance: "said" } },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **les recrutements à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "Les recrutements prévus dans l’équipe",
      }),
    ],
    free: freeLast(),
  };
}

function leadCommon(ctx: Ctx): CommonPoint[] {
  return [
    { text: "A déjà encadré une équipe data" },
    ...saidTech(ctx, ["Snowflake", "Databricks", "BigQuery", "Power BI", "Looker", "Qlik", "dbt", "Spark", "Python", "AWS", "Azure", "Google Cloud"]).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ];
}

function track(spec: {
  id: string;
  produces: string;
  objet: string;
  why: string;
  targets: () => TargetSpec[];
  experience: TrackSpec["experience"];
  metiers: DecideEffect;
  technique: DecideEffect;
  task: string;
}): TrackSpec {
  return {
    id: spec.id,
    objet: (ctx) => `Reprendre ${team(ctx)}, ${spec.objet}`,
    headline: (ctx) => `Redonner un cap à ${team(ctx)} ${spec.produces}`,
    summary: (ctx, decided) => {
      const start = `Reprendre ${team(ctx)} ${spec.produces} et lui redonner un cap`;
      if (decided === "metiers") return `${start}, en arbitrant les priorités des métiers.`;
      if (decided === "technique") return `${start}, en tranchant les choix techniques.`;
      return `${start}.`;
    },
    why: () => spec.why,
    targets: spec.targets,
    experience: spec.experience,
    decide: () => capQuestion(`dataLead.${spec.id}.decide`, { metiers: spec.metiers, technique: spec.technique }),
    last: (ctx) => hiresQuestion(ctx),
    tasks: () => ["Redonner un cap à l’équipe et le partager avec elle", spec.task, "Faire grandir les personnes de l’équipe"],
    common: leadCommon,
    can: "capables de redonner un cap",
  };
}

const metiersLines = { lines: [capLine("Les priorités des métiers")], can: "capables d’arbitrer avec les métiers" };
const techLines = { lines: [capLine("Les choix techniques")], can: "capables de trancher les choix techniques" };
const checkOp = (id: string): TargetOp => ({ id, checked: true });

const bi = track({
  id: "bi",
  produces: "qui produit le reporting",
  objet: "centrée sur le reporting et les tableaux de bord",
  why: "redonner un cap à une équipe de reporting demande de savoir prioriser avec les métiers, pas seulement de connaître les outils.",
  targets: () => [
    target({
      id: "responsable-bi",
      title: "Responsable BI",
      pitch: "A déjà dirigé une équipe de reporting et parle aux métiers.",
      risk: "Risque : moins à l’aise sur la plateforme de données.",
      fit: 4,
      roles: ["Responsable BI"],
      min: 8,
      count: [19, 120],
      alias: /responsable bi|\bbi\b/,
      card: ["8 ans et plus, dont la direction d’une équipe BI", "Prioriser les demandes de reporting avec les métiers", "Un profil uniquement expert d’un outil", "Ne cherche pas"],
    }),
    dataManager(3),
    headOfData(3),
    leadDE(2, true),
  ],
  experience: {
    min: 8,
    max: 15,
    note: "J’ai proposé 8 à 15 ans : encadrer une équipe demande de l’avoir déjà fait ; le profil Head of Data en demande 10 (repère sur la barre).",
  },
  metiers: raise("data-manager", "Data Manager", 1, "le cap manque côté priorités, il faudra arbitrer entre les demandes des métiers.", "priorités des métiers", metiersLines),
  technique: raise("lead-data-engineer", "Lead Data Engineer", 2, "le cap manque côté technique, il faudra trancher les choix de la plateforme.", "choix techniques à trancher", {
    ...techLines,
    ops: [checkOp("lead-data-engineer"), { id: "data-manager", fit: 2 }],
  }),
  task: "Prioriser les demandes de reporting avec les métiers",
});

const platform = track({
  id: "platform",
  produces: "qui construit la plateforme de données",
  objet: "qui construit la plateforme de données",
  why: "redonner un cap à une équipe qui construit une plateforme demande de trancher les choix techniques et de les expliquer aux métiers.",
  targets: () => [
    leadDE(4),
    target({
      id: "data-architect",
      title: "Data Architect",
      pitch: "Pose l’architecture cible et les standards de l’équipe.",
      risk: "Risque : le management n’est pas toujours son cœur de métier.",
      fit: 3,
      roles: ["Data Architect"],
      min: 8,
      count: [17, 110],
      alias: /architect/,
      card: ["8 ans et plus, dont l’architecture d’une plateforme de données", "Fixer une architecture cible et la faire tenir", "Goût pour le management à vérifier en entretien"],
    }),
    headOfData(3),
    dataManager(2, true),
  ],
  experience: {
    min: 7,
    max: 15,
    note: "J’ai proposé 7 à 15 ans : 7 ans suffisent pour un·e lead data engineer, le profil Head of Data en demande 10 (repère sur la barre).",
  },
  metiers: raise("head-of-data", "Head of Data", 1, "le cap manque côté priorités, il faudra porter une feuille de route auprès des métiers.", "priorités des métiers", {
    ...metiersLines,
    ops: [{ id: "data-manager", fit: 3, tag: null, checked: true }],
  }),
  technique: raise("data-architect", "Data Architect", 1, "le cap manque côté technique, il faudra d’abord une architecture cible.", "choix techniques à trancher", techLines),
  task: "Faire évoluer la plateforme de données et ses standards",
});

const science = track({
  id: "science",
  produces: "qui fait de la data science",
  objet: "qui conçoit des modèles de data science",
  why: "redonner un cap à une équipe de data science demande de choisir les cas d’usage qui comptent, pas seulement les modèles.",
  targets: () => [
    target({
      id: "lead-data-scientist",
      title: "Lead Data Scientist",
      pitch: "Choisit les bons cas d’usage et entraîne l’équipe.",
      risk: "Risque : moins à l’aise pour mettre les modèles en production.",
      fit: 4,
      roles: ["Lead Data Scientist"],
      min: 7,
      count: [10, 70],
      alias: /data scien/,
      card: ["7 ans et plus, dont un rôle de référent", "Choisir des cas d’usage utiles et les livrer", "Un profil uniquement recherche, sans mise en production", "Ne cherche pas"],
    }),
    headOfData(3),
    dataManager(3),
    target({
      id: "ml-engineer",
      title: "Machine Learning Engineer",
      pitch: "Met les modèles en production et les fait tenir.",
      risk: "Risque : ne fixera pas seul·e le cap de l’équipe.",
      fit: 2,
      planB: true,
      roles: ["Machine Learning Engineer"],
      min: 5,
      count: [18, 130],
      alias: /machine learning|\bml\b/,
    }),
  ],
  experience: {
    min: 7,
    max: 15,
    note: "J’ai proposé 7 à 15 ans : 7 ans suffisent pour un·e lead data scientist, le profil Head of Data en demande 10 (repère sur la barre).",
  },
  metiers: raise("head-of-data", "Head of Data", 1, "le cap manque côté priorités, il faudra choisir les cas d’usage avec les métiers.", "priorités des métiers", metiersLines),
  technique: keep("Lead Data Scientist", "le cap manque côté technique, il faudra trancher les choix de modèles et de mise en production.", {
    ...techLines,
    ops: [{ id: "ml-engineer", to: 2, fit: 3, tag: { kind: "raised", text: "remonté · mise en production" }, checked: true }],
  }),
  task: "Choisir les cas d’usage de data science qui comptent",
});

export const dataLead: DomainSpec = {
  id: "dataLead",
  keywords: [
    [/equipe (data|bi|de data|donnees)|team data|data team|head of data|responsable (data|bi)|lead data|data manager|manager data|chief data|\bcdo\b|direct\w* (de la )?data/, 3],
    [/reprendre (une|l'|la|son|leur) equipe|encadrer|diriger|manager une equipe|management|manque de cap|cap\b|vision/, 1.5],
    [/\bdata\b|donnees|reporting|data scien|plateforme de donnees/, 1],
  ],
  name: () => "Reprise de l’équipe data",
  draftHeadline: (ctx) => `Reprendre ${team(ctx)}${ctx.missing && /cap/.test(ctx.missing.value.toLowerCase()) ? " et lui redonner un cap" : ""}`,
  mission: {
    ask: "Que fait l’équipe aujourd’hui ?",
    lead: () => "Aidez-moi d’abord à comprendre la mission : le bon profil dépend de ce que l’équipe produit.",
    pending: "Reporting, plateforme de données ou data science ?",
    choices: [
      { label: "Des tableaux de bord et du reporting", match: /tableaux? de bord|reporting|dashboard|\bbi\b|power ?bi|qlik|looker|tableau|indicateurs|kpi/, track: "bi" },
      { label: "Une plateforme de données", match: /plateforme|pipeline|ingestion|data ?lake|entrepot|warehouse|snowflake|databricks|engineer|flux/, track: "platform" },
      { label: "Des modèles de data science", match: /data scien|modele|machine learning|\bml\b|\bia\b|intelligence artificielle|predict|algorithm/, track: "science" },
    ],
    fallback: "platform",
  },
  tracks: [bi, platform, science],
};
