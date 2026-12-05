// Ressources humaines: recruiting, supporting managers, payroll and administration.

import { cap } from "../text";
import type { DecideEffect, DomainSpec, QuestionSpec, TrackSpec } from "../types";
import { clientIn, clientOfPhrase, conditionsToClarify, freeDecide, keep, languagePoints, line, managesQuestion, raise, saidTech, sectorPoint, target, unknownAnswer } from "./shared";

const tam = (fit: 2 | 3 | 4, planB = false) =>
  target({
    id: "talent-acquisition",
    title: "Talent Acquisition Manager",
    pitch: "Organise les recrutements et porte la marque employeur.",
    risk: "Risque : moins à l’aise sur l’administration du personnel.",
    fit,
    ...(planB ? { planB: true as const } : {}),
    roles: ["Talent Acquisition Manager"],
    min: 5,
    count: [13, 90],
    alias: /talent acquisition|responsable (du )?recrutement/,
    card: ["5 ans et plus en recrutement, dont l’organisation d’une équipe", "Organiser des recrutements en volume et la marque employeur", "Un profil uniquement en cabinet, sans recrutement interne", "Ne cherche pas"],
  });

const recruiter = (fit: 2 | 3) =>
  target({
    id: "charge-recrutement",
    title: "Chargé·e de recrutement",
    pitch: "Trouve, rencontre et convainc les candidat·es, au quotidien.",
    risk: "Risque : n’organisera pas seul·e une démarche de recrutement.",
    fit,
    roles: ["Chargé·e de recrutement"],
    min: 2,
    count: [42, 330],
    alias: /charge\w* de recrutement|recruteu/,
    card: ["2 ans et plus en recrutement", "Sourcer et mener des entretiens", "Autonomie à vérifier en entretien"],
  });

const hrbp = (fit: 2 | 3 | 4) =>
  target({
    id: "hrbp",
    title: "HRBP",
    pitch: "Accompagne les managers au quotidien, du recrutement aux talents.",
    risk: "Risque : moins expert·e du droit social.",
    fit,
    roles: ["HRBP"],
    min: 5,
    count: [14, 95],
    alias: /\bhrbp\b|business partner/,
    card: ["5 ans et plus comme HRBP ou en RH de proximité", "Accompagner des managers dans leurs décisions", "Expertise en droit social à vérifier"],
  });

const respRH = (fit: 2 | 3 | 4, title = "Responsable RH", skills?: string[]) =>
  target({
    id: skills ? "responsable-paie" : "responsable-rh",
    title,
    pitch: skills ? "Tient la paie, l’administration et le SIRH." : "Tient l’ensemble de la fonction RH, du droit social à la paie.",
    risk: skills ? "Risque : moins tourné·e vers l’accompagnement des managers." : "Risque : peut viser une direction RH.",
    fit,
    roles: ["Responsable RH"],
    ...(skills ? { skills } : {}),
    min: 6,
    count: skills ? [9, 60] : [15, 110],
    alias: skills ? /paie|administration du personnel|\bsirh\b/ : /responsable rh|responsable ressources humaines|\bdrh\b|rrh/,
    card: skills
      ? ["6 ans et plus, dont la paie d’une entreprise", "Fiabiliser la paie et l’administration du personnel", "Un profil uniquement en recrutement", "Ne cherche pas"]
      : ["6 ans et plus en RH généraliste", "Droit social, relations sociales et paie", "Envie d’opérationnel à vérifier en entretien"],
  });

const officeManager = target({
  id: "office-manager",
  title: "Office manager",
  pitch: "Tient l’administration courante et les services généraux.",
  risk: "Risque : ne portera pas la paie seul·e.",
  fit: 2,
  planB: true,
  roles: ["Office manager"],
  min: 2,
  count: [12, 90],
  alias: /office manager|assistant/,
});

function hrTrack(spec: {
  id: string;
  objet: string;
  headline: string;
  why: string;
  targets: TrackSpec["targets"];
  experience: TrackSpec["experience"];
  decide: () => QuestionSpec<DecideEffect>;
  tasks: string[];
  first: string;
  can: string;
}): TrackSpec {
  return {
    id: spec.id,
    objet: (ctx) => `${spec.objet}${clientIn(ctx)}`,
    headline: () => spec.headline,
    summary: (ctx, decided) => `${spec.headline}${clientOfPhrase(ctx)}${decided === "many" ? ", sur un volume de recrutements important" : ""}.`,
    why: () => spec.why,
    targets: spec.targets,
    experience: spec.experience,
    decide: spec.decide,
    last: () => managesQuestion(`hr.${spec.id}.last`),
    tasks: () => spec.tasks,
    common: (ctx) => [
      { text: spec.first },
      ...saidTech(ctx, ["SAP"]).map((text) => ({ text })),
      ...sectorPoint(ctx),
      ...languagePoints(ctx),
      ...conditionsToClarify(ctx),
    ],
    can: spec.can,
  };
}

const recrutement = hrTrack({
  id: "recrutement",
  objet: "Organiser et mener les recrutements",
  headline: "Organiser et mener les recrutements",
  why: "recruter bien demande d’abord quelqu’un qui sait trouver et convaincre, avant un titre RH.",
  targets: () => [tam(4), recruiter(3), hrbp(3), { ...respRH(2), checked: false, tag: { kind: "planB", text: "plan B" } }],
  experience: {
    min: 3,
    max: 12,
    note: "J’ai proposé 3 à 12 ans : 3 ans suffisent pour un·e chargé·e de recrutement, le profil HRBP en demande 5 (repère sur la barre).",
  },
  decide: () => ({
    id: "hr.recrutement.decide",
    ask: "combien de recrutements sont prévus sur l’année ?",
    why: "Quelques recrutements demandent de l’exécution ; un gros volume, de l’organisation : cela change l’ordre.",
    answers: [
      {
        id: "few",
        label: "Quelques-uns",
        match: /(quelques|peu|un ou deux|deux|trois|moins de (dix|10)|une? dizaine)/,
        effect: raise("charge-recrutement", "Chargé·e de recrutement", 1, "quelques recrutements demandent surtout de l’exécution.", "quelques recrutements", { can: "capables de recruter vite" }),
      },
      {
        id: "many",
        label: "Plusieurs dizaines",
        match: /(dizaines|centaine|beaucoup|volume|massif|\d{2,})/,
        effect: keep("Talent Acquisition Manager", "un gros volume demande une organisation et une marque employeur.", {
          ops: [{ id: "charge-recrutement", fit: 2 }],
          lines: [line("volume", "Recrutements prévus", "Plusieurs dizaines", "said")],
          can: "capables d’organiser des recrutements en volume",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier le volume de recrutements avec le client**.",
        lines: [line("volume", "Recrutements prévus", "À vérifier avec le client", "unclear")],
        toClarify: "Le nombre de recrutements prévus",
      }),
    ],
    free: freeDecide("volume", "Recrutements prévus", "capables de recruter"),
  }),
  tasks: ["Trouver et rencontrer les candidat·es", "Organiser les recrutements avec les managers", "Faire connaître l’entreprise auprès des candidat·es"],
  first: "A déjà recruté en entreprise",
  can: "capables de recruter",
});

const managers = hrTrack({
  id: "managers",
  objet: "Accompagner les managers",
  headline: "Accompagner les managers au quotidien",
  why: "accompagner des managers demande d’être à leurs côtés, plus que de connaître les procédures.",
  targets: () => [
    hrbp(4),
    respRH(3),
    target({
      id: "hrbp-senior",
      title: "HRBP senior",
      pitch: "A déjà accompagné une direction et ses managers dans une transformation.",
      risk: "Risque : profil plus rare, recherche plus longue.",
      fit: 3,
      roles: ["HRBP"],
      min: 10,
      count: [6, 40],
      card: ["10 ans et plus comme HRBP, dont le périmètre d’une direction", "Accompagner des managers dans une transformation", "Recherche plus longue"],
    }),
    tam(2, true),
  ],
  experience: {
    min: 5,
    max: 15,
    note: "J’ai proposé 5 à 15 ans : accompagner des managers demande du recul ; le profil Responsable RH en demande 6 (repère sur la barre).",
  },
  decide: () => ({
    id: "hr.managers.decide",
    ask: "les managers ont-ils surtout besoin d’un accompagnement au quotidien, ou d’une expertise en droit social ?",
    why: "Le quotidien demande un profil de proximité ; le droit social, un profil expert : cela change l’ordre.",
    answers: [
      {
        id: "daily",
        label: "D’un accompagnement au quotidien",
        match: /(quotidien|accompagn|proximite|terrain|ecoute|coaching|talents)/,
        effect: keep("HRBP", "le quotidien des managers demande un profil de proximité.", { can: "capables d’accompagner les managers" }),
      },
      {
        id: "law",
        label: "D’une expertise en droit social",
        match: /(droit|juridique|social|contentieux|relations sociales|cse|syndic)/,
        effect: raise("responsable-rh", "Responsable RH", 1, "le droit social demande un profil expert.", "droit social", { can: "capables de sécuriser le droit social" }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier le besoin des managers avec le client**.",
        lines: [line("besoinManagers", "Besoin des managers", "À vérifier avec le client", "unclear")],
        toClarify: "Le besoin principal des managers",
      }),
    ],
    free: freeDecide("besoinManagers", "Besoin des managers", "capables d’accompagner les managers"),
  }),
  tasks: ["Accompagner les managers dans leurs décisions", "Suivre les talents et les évolutions", "Sécuriser les sujets de droit social"],
  first: "A déjà accompagné des managers",
  can: "capables d’accompagner les managers",
});

const paie = hrTrack({
  id: "paie",
  objet: "Tenir la paie et l’administration du personnel",
  headline: "Fiabiliser la paie et l’administration du personnel",
  why: "fiabiliser la paie demande un profil qui l’a déjà tenue, plus qu’un titre RH.",
  targets: () => [respRH(4, "Responsable paie et administration RH", ["Paie", "SIRH"]), respRH(3), hrbp(2), officeManager],
  experience: {
    min: 5,
    max: 15,
    note: "J’ai proposé 5 à 15 ans : la paie demande de l’avoir déjà tenue ; les profils Responsable RH en demandent 6 (repère sur la barre).",
  },
  decide: () => ({
    id: "hr.paie.decide",
    ask: "la paie est-elle faite en interne, ou externalisée ?",
    why: "Une paie interne demande de la produire ; une paie externalisée, de la contrôler : cela change l’ordre.",
    answers: [
      {
        id: "internal",
        label: "En interne",
        match: /^(?!.*externa).*(interne|nous|maison|logiciel|sirh)/,
        effect: keep("Responsable paie et administration RH", "une paie interne demande de la produire chaque mois.", { can: "capables de produire la paie" }),
      },
      {
        id: "outsourced",
        label: "Externalisée",
        match: /(externa|prestataire|cabinet|expert-comptable|sous-trait)/,
        effect: raise("responsable-rh", "Responsable RH", 1, "une paie externalisée demande surtout de la contrôler, avec une vue d’ensemble.", "paie externalisée", { can: "capables de contrôler la paie" }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client comment la paie est faite**.",
        lines: [line("paie", "Paie", "Interne ou externalisée : à vérifier", "unclear")],
        toClarify: "La paie : interne ou externalisée",
      }),
    ],
    free: freeDecide("paie", "Paie", "capables de tenir la paie"),
  }),
  tasks: ["Produire ou contrôler la paie chaque mois", "Tenir l’administration du personnel", "Faire vivre le SIRH"],
  first: "A déjà tenu la paie d’une entreprise",
  can: "capables de tenir la paie",
});

export const hr: DomainSpec = {
  id: "hr",
  keywords: [
    [/\brh\b|ressources humaines|\bdrh\b|\brrh\b|hrbp|talent acquisition|recruteu|charge\w* de recrutement|\bpaie\b|\bsirh\b|gestion des talents/, 3],
    [/recrutement|onboarding|marque employeur|formation|relations sociales|droit social|administration du personnel/, 1.5],
  ],
  name: (ctx) => (ctx.requested ? cap(ctx.requested.title) : "Fonction RH"),
  draftHeadline: (ctx) => `Renforcer la fonction RH${clientIn(ctx)}, encore à préciser`,
  mission: {
    ask: "Sur quoi la personne interviendra-t-elle d’abord ?",
    pending: "Recrutement, managers, ou paie et administration ?",
    choices: [
      { label: "Recruter", match: /recrut|embauch|sourcing|candidat|talent acquisition|marque employeur/, track: "recrutement" },
      { label: "Accompagner les managers", match: /manager|accompagn|hrbp|talents|developpement|proximite|droit social/, track: "managers" },
      { label: "La paie et l’administration", match: /paie|administrati|sirh|contrats|gestion du personnel/, track: "paie" },
    ],
    fallback: "managers",
  },
  tracks: [recrutement, managers, paie],
};
