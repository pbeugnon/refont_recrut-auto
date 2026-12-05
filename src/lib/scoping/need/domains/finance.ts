// Finance: the DAF example of 01·0 (« Un·e DAF pour structurer la consolidation d’un groupe qui
// vient d’entrer en bourse ») and the contrôle de gestion.

import type { CommonPoint } from "../../../../data/need";
import { techOf } from "../extract";
import { cap, norm } from "../text";
import type { Ctx, DecideEffect, DomainSpec, LastEffect, QuestionSpec, TargetSpec, TrackSpec } from "../types";
import {
  asks,
  clientIn,
  conditionsToClarify,
  deadlineQuestion,
  freeDecide,
  freeLast,
  keep,
  languagePoints,
  line,
  managesQuestion,
  NOT,
  raise,
  saidTech,
  says,
  sectorPoint,
  target,
  unknownAnswer,
} from "./shared";

const DAF = /\bdaf\b|directeur financier|directrice financiere|direct\w* administrati\w* et financi|\bcfo\b|direction financiere/;
const LISTED = /bourse|\bipo\b|\bcotee?\b|introduction en bourse|marche regle/;
const TOOLS = ["Tagetik", "OneStream", "Anaplan", "SAP S/4HANA", "SAP"];

const listed = (ctx: Ctx) => says(ctx, LISTED);
/** « du groupe », or what the recruiter said (« d’un groupe qui vient d’entrer en bourse »). */
const ofGroup = (ctx: Ctx) => ctx.client?.of ?? "du groupe";

// ---------- Targets ----------

const respConso = (fit: 3 | 4) =>
  target({
    id: "resp-consolidation",
    title: "Responsable consolidation",
    pitch: "Fait tourner la consolidation IFRS et tient le calendrier des clôtures.",
    risk: "Risque : moins à l’aise pour porter la finance face à la direction.",
    fit,
    roles: ["Responsable consolidation"],
    min: 8,
    count: [12, 70],
    alias: /consolidation/,
    card: ["8 ans et plus, dont des clôtures de groupe en IFRS", "Construire le calendrier de clôture et le paquet de consolidation", "Un profil uniquement comptable, sans consolidation", "Ne cherche pas"],
  });

const consultantConso = (fit: 3 | 4) =>
  target({
    id: "consultant-conso",
    title: "Consultant·e consolidation IFRS",
    pitch: "A structuré des consolidations chez plusieurs clients, souvent après une opération de marché.",
    risk: "Risque : peut préférer les missions courtes.",
    fit,
    roles: ["Consultant·e finance"],
    skills: ["Consolidation IFRS", "Tagetik", "Anaplan"],
    min: 6,
    count: [11, 60],
    alias: /consultant/,
    card: ["6 ans et plus de conseil, dont des missions de consolidation", "Mettre en place un processus et un outil de consolidation", "Goût pour un poste durable à vérifier en entretien"],
  });

const rafGroupe = (fit: 3 | 4) =>
  target({
    id: "raf-groupe",
    title: "RAF de groupe",
    pitch: "Tient les clôtures et peut grandir avec le groupe.",
    risk: "Risque : consolidation IFRS à vérifier.",
    fit,
    roles: ["RAF"],
    min: 10,
    count: [10, 55],
    alias: /\braf\b|responsable administratif et financier/,
    card: ["10 ans et plus, dont une clôture de groupe", "Fiabiliser les clôtures et encadrer l’équipe comptable", "Expérience de la consolidation IFRS à vérifier"],
  });

const respComptable = target({
  id: "resp-comptable",
  title: "Responsable comptable",
  pitch: "Solide sur les clôtures, peut monter en consolidation.",
  risk: "Risque : n’a pas toujours consolidé un groupe.",
  fit: 2,
  planB: true,
  roles: ["Responsable comptable"],
  skills: ["IFRS", "Clôture"],
  min: 8,
  count: [16, 120],
  alias: /comptable/,
});

/** The title asked at first, when the mission does not need a direction. */
const dafAsked = target({
  id: "daf",
  title: "DAF",
  pitch: "Le titre demandé au départ.",
  risk: "Risque : vise un poste de direction, plus large que la consolidation.",
  fit: 2,
  naive: true,
  roles: ["DAF"],
  min: 14,
  count: [11, 90],
  alias: DAF,
});

// ---------- Questions ----------

interface DafAnswers {
  present: DecideEffect;
  vacant: DecideEffect;
}

/** « le groupe a-t-il déjà un·e DAF ? » */
function dafQuestion(ctx: Ctx, id: string, effects: DafAnswers, can: string): QuestionSpec<DecideEffect> {
  const group = !ctx.client || /groupe/.test(norm(ctx.client.value));
  return {
    id,
    ask: group ? "le groupe a-t-il déjà un·e DAF ?" : "l’entreprise a-t-elle déjà un·e DAF ?",
    why: "Avec un·e DAF en poste, la personne structure sous sa direction ; sans, elle porte aussi la finance : cela change l’ordre des profils.",
    answers: [
      {
        id: "present",
        label: "Oui, en poste",
        match: /^(?!.*\b(pas|non|vacant|aucun|aucune|personne|parti|partie)\b).*(oui|en poste|deja|il y a|existe|present|nous avons|ils ont|elle a|il a)/,
        effect: effects.present,
      },
      {
        id: "vacant",
        label: "Non, le poste est vacant",
        match: /(^non\b|vacant|personne|pas de daf|pas encore|aucun|aucune|parti|depart|n'a pas|n'ont pas|a pourvoir|libre)/,
        effect: effects.vacant,
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client si un·e DAF est en poste**.",
        lines: [line("daf", "DAF", "En poste ou non : à vérifier", "unclear")],
        toClarify: "La présence d’un·e DAF en poste",
      }),
    ],
    free: freeDecide("daf", "DAF", can),
  };
}

function toolEffect(tool: string): LastEffect {
  return {
    ack: `C’est noté : **${tool}**, je l’ajoute aux points communs.`,
    line: { value: tool, provenance: "said" },
    common: { point: { text: tool }, at: "afterFirst" },
  };
}

/** « la consolidation se fait-elle déjà dans un outil dédié ? » */
function toolQuestion(id: string): QuestionSpec<LastEffect> {
  return {
    id,
    ask: "la consolidation se fait-elle déjà dans un outil dédié ?",
    why: "C’est le dernier point qui change la recherche : la pratique de l’outil, ou d’une mise en place, devient un point commun.",
    line: line("outil", "Outil de consolidation", "Déjà en place ?", "asking"),
    answers: [
      {
        id: "tool",
        label: "Oui, un outil en place",
        match: /^(?!.*(tagetik|onestream|anaplan|hyperion|\bbfc\b|\bboard\b|\bsap\b|\bpas\b|\bnon\b|aucun|excel)).*(oui|outil|logiciel|en place)/,
        effect: {
          ack: "C’est noté : **un outil de consolidation est en place**, je l’ajoute aux points communs.",
          line: { value: "En place", provenance: "said" },
          common: { point: { text: "Pratique d’un outil de consolidation" }, at: "afterFirst" },
        },
      },
      {
        id: "excel",
        label: "Non, encore sur Excel",
        match: /(excel|^non\b|pas d'outil|aucun|tableur|a la main|manuel)/,
        effect: {
          ack: "C’est noté : **la consolidation se fait encore sur Excel**. Avoir déjà mis en place un outil de consolidation devient un plus.",
          line: { value: "Encore sur Excel", provenance: "said" },
          common: { point: { text: "A déjà mis en place un outil de consolidation · apprécié", kind: "appreciated" }, at: "beforeAppreciated" },
        },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **l’outil de consolidation à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "L’outil de consolidation en place",
      }),
    ],
    free: (text) => {
      const tool = techOf(text).find((t) => TOOLS.includes(t)) ?? text.match(/\b(Hyperion|BFC|Board)\b/i)?.[1];
      return tool ? toolEffect(tool) : freeLast()(text);
    },
  };
}

function financeCommon(ctx: Ctx, first: CommonPoint[]): CommonPoint[] {
  return [
    ...first,
    ...(listed(ctx) ? [{ text: "A déjà travaillé pour un groupe coté" }] : []),
    ...saidTech(ctx, TOOLS).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx, listed(ctx) ? "Anglais professionnel" : undefined),
    ...conditionsToClarify(ctx),
  ];
}

// ---------- DAF: three tracks ----------

const notForcement = (phrase: string) => `${cap(phrase)} n’est **pas forcément** le bon profil`;

const cloture: TrackSpec = {
  id: "cloture",
  objet: (ctx) => `Structurer les clôtures et la consolidation du groupe${listed(ctx) ? ", nouvellement coté" : ""}`,
  lines: (ctx) => (listed(ctx) ? [line("enjeu", "Enjeu", "Publier des comptes consolidés dans les délais d’une société cotée", "deduced")] : []),
  headline: (ctx) => `Fiabiliser les clôtures et la consolidation ${listed(ctx) ? "d’un groupe nouvellement coté" : "du groupe"}`,
  summary: (ctx, decided) => {
    const start = `Structurer les clôtures et la consolidation IFRS ${ofGroup(ctx)}`;
    if (decided === "present") return `${start}, aux côtés de la direction financière en place.`;
    if (decided === "vacant") return `${start}, et porter la finance du groupe en l’absence de DAF.`;
    return `${start}.`;
  },
  why: (ctx) =>
    listed(ctx)
      ? "structurer une consolidation après une entrée en bourse demande d’abord une expertise IFRS et des clôtures rapides, plus qu’un poste de direction."
      : "structurer une consolidation demande d’abord une expertise IFRS et des clôtures fiables, plus qu’un poste de direction.",
  naiveLead: notForcement,
  targets: () => [respConso(4), consultantConso(3), rafGroupe(3), respComptable, dafAsked],
  experience: {
    min: 8,
    max: 20,
    note: "J’ai proposé 8 ans et plus : 8 ans suffisent pour un·e responsable consolidation, le profil RAF de groupe en demande 10 (repère sur la barre).",
  },
  decide: (ctx) => {
    const naive = asks(ctx, DAF);
    return dafQuestion(
      ctx,
      "daf.cloture.decide",
      {
        present: keep("Responsable consolidation", `la personne travaillera avec la direction financière en place.${naive ? " Et je déconseille un second poste de DAF." : ""}`, {
          ops: [{ id: "daf", fit: 1, tag: { kind: "discouraged", text: "déconseillé · un·e DAF est en poste" }, risk: "Ferait doublon avec la direction financière en place." }],
          lines: [line("daf", "DAF", "En poste", "said")],
          headlineSuffix: ", aux côtés de la direction financière",
          can: "capables de tenir la consolidation",
        }),
        vacant: raise("raf-groupe", "RAF de groupe", 2, `la personne devra aussi porter la finance du groupe.${naive ? " Le profil DAF reste possible, pour un poste plus large." : ""}`, "pas de DAF en poste", {
          ops: [{ id: "daf", fit: 3, risk: "Risque : poste plus large que la consolidation, recherche plus longue." }],
          lines: [line("daf", "DAF", "Poste vacant", "said"), line("manque", "Ce qui manque", "La consolidation, et une direction financière", "deduced")],
          headlineSuffix: ", sans DAF en poste",
          can: "capables de tenir la consolidation *et* la finance du groupe",
        }),
      },
      "capables de tenir la consolidation",
    );
  },
  last: () => toolQuestion("daf.cloture.last"),
  tasks: (ctx, decided) => [
    "Fiabiliser et accélérer les clôtures du groupe",
    listed(ctx) ? "Produire la consolidation IFRS dans les délais d’une société cotée" : "Produire la consolidation IFRS du groupe",
    decided === "vacant" ? "Porter la finance du groupe en l’absence de DAF" : "Structurer l’équipe et les processus de consolidation",
  ],
  common: (ctx) => financeCommon(ctx, [{ text: "Consolidation IFRS" }]),
  can: "capables de tenir la consolidation",
};

const outil: TrackSpec = {
  id: "outil",
  objet: (ctx) => `Mettre en place un outil de consolidation pour ${ctx.client?.inSentence ?? "le groupe"}`,
  headline: (ctx) => `Mettre en place l’outil de consolidation ${listed(ctx) ? "d’un groupe nouvellement coté" : "du groupe"}`,
  summary: (ctx, decided) => {
    const start = `Mettre en place l’outil de consolidation ${ofGroup(ctx)}`;
    if (decided === "toChoose") return `${start}, en commençant par le choisir.`;
    return `${start}, puis y faire tourner les clôtures.`;
  },
  why: () => "mettre en place un outil de consolidation demande quelqu’un qui l’a déjà fait, plus qu’un poste de direction.",
  naiveLead: notForcement,
  targets: () => [
    consultantConso(4),
    respConso(3),
    target({
      id: "cp-erp-finance",
      title: "Chef·fe de projet outils finance",
      pitch: "Mène le projet de bout en bout, du choix de l’outil à la mise en service.",
      risk: "Risque : la consolidation elle-même n’est pas son métier.",
      fit: 3,
      roles: ["Chef·fe de projet ERP"],
      min: 8,
      count: [9, 70],
      alias: /chef(?:fe)? de projet/,
      card: ["8 ans et plus, dont des projets d’outils finance", "Conduire un projet d’outil avec la finance et l’éditeur", "Connaissance de la consolidation à vérifier"],
    }),
    respComptable,
    { ...dafAsked, fit: 1, risk: "Risque : pilotera l’outil sans le mettre en place." },
  ],
  experience: {
    min: 6,
    max: 20,
    note: "J’ai proposé 6 ans et plus : 6 ans suffisent pour un·e consultant·e qui a déjà déployé un outil, le profil Responsable consolidation en demande 8 (repère sur la barre).",
  },
  decide: () => ({
    id: "daf.outil.decide",
    ask: "l’outil est-il déjà choisi ?",
    why: "Déployer un outil choisi ou d’abord le choisir ne demande pas le même profil : cela change l’ordre.",
    answers: [
      {
        id: "chosen",
        label: "Oui, déjà choisi",
        match: new RegExp(`${NOT}.*(oui|choisi|tagetik|onestream|anaplan|hyperion|\\bbfc\\b|signe|achete)`),
        effect: keep("Consultant·e consolidation IFRS", "il s’agit surtout de déployer l’outil.", {
          lines: [line("outil", "Outil de consolidation", "Déjà choisi", "said")],
          can: "capables de déployer l’outil",
        }),
      },
      {
        id: "toChoose",
        label: "Non, à choisir",
        match: /(non|a choisir|pas encore|pas choisi|en cours|appel d'offres|comparer)/,
        effect: raise("resp-consolidation", "Responsable consolidation", 1, "il faudra d’abord écrire le besoin de la consolidation, avant de choisir l’outil.", "outil encore à choisir", {
          lines: [line("outil", "Outil de consolidation", "À choisir", "said")],
          can: "capables de choisir *et* de déployer l’outil",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client si l’outil est choisi**.",
        lines: [line("outil", "Outil de consolidation", "Choisi ou non : à vérifier", "unclear")],
        toClarify: "Le choix de l’outil de consolidation",
      }),
    ],
    free: freeDecide("outil", "Outil de consolidation", "capables de mettre l’outil en place"),
  }),
  last: (ctx) => deadlineQuestion("daf.outil.last", ctx),
  tasks: () => [
    "Choisir ou paramétrer l’outil de consolidation",
    "Reprendre les données et le paquet de consolidation",
    "Former l’équipe et sécuriser les premières clôtures dans l’outil",
  ],
  common: (ctx) => financeCommon(ctx, [{ text: "A déjà mis en place un outil de consolidation" }, { text: "Consolidation IFRS" }]),
  can: "capables de mettre l’outil en place",
};

const dafDirection: TargetSpec = {
  ...target({
    id: "daf-direction",
    title: "DAF",
    pitch: "Structure la fonction financière et la porte face à la direction et aux investisseurs.",
    risk: "Risque : recherche plus longue, poste exposé.",
    fit: 4,
    roles: ["DAF"],
    min: 14,
    count: [11, 90],
    alias: DAF,
    card: ["14 ans et plus, dont une direction financière", "Organiser la finance et la communication financière", "Un profil uniquement opérationnel, sans expérience de direction", "Ne cherche pas"],
  }),
};

const fonction: TrackSpec = {
  id: "fonction",
  objet: (ctx) => `Structurer toute la fonction financière ${ofGroup(ctx)}`,
  headline: (ctx) => `Structurer la fonction financière ${listed(ctx) ? "d’un groupe nouvellement coté" : "du groupe"}`,
  summary: (ctx, decided) => {
    const start = `Structurer toute la fonction financière ${ofGroup(ctx)}`;
    if (decided === "present") return `${start}, sous la direction du ou de la DAF en place.`;
    return `${start}, et la diriger.`;
  },
  why: () => "structurer toute la fonction financière demande une vraie direction, et quelqu’un pour tenir les clôtures pendant ce temps.",
  targets: () => [
    dafDirection,
    rafGroupe(3),
    respConso(3),
    target({
      id: "consultant-transition",
      title: "Consultant·e finance de transition",
      pitch: "Structure vite, le temps de recruter une direction durable.",
      risk: "Risque : ne restera pas au-delà de la mission.",
      fit: 2,
      planB: true,
      roles: ["Consultant·e finance"],
      min: 8,
      count: [14, 90],
    }),
  ],
  experience: {
    min: 12,
    max: 20,
    note: "J’ai proposé 12 ans et plus : structurer une fonction financière demande une expérience de direction ; le profil DAF en demande 14 (repère sur la barre).",
  },
  decide: (ctx) =>
    dafQuestion(
      ctx,
      "daf.fonction.decide",
      {
        present: raise("raf-groupe", "RAF de groupe", 1, "la personne structurera sous la direction du ou de la DAF en poste, et le poste de DAF ne fait plus partie de la recherche.", "un·e DAF est en poste", {
          ops: [{ id: "daf-direction", fit: 1, tag: { kind: "discouraged", text: "déconseillé · un·e DAF est en poste" }, checked: false, risk: "Ferait doublon avec la direction financière en place." }],
          lines: [line("daf", "DAF", "En poste", "said")],
          headlineSuffix: ", sous la direction financière en place",
          can: "capables de structurer la finance",
        }),
        vacant: keep("DAF", "c’est bien un poste de direction.", {
          lines: [line("daf", "DAF", "Poste vacant", "said")],
          headlineSuffix: ", sans DAF en poste",
          can: "capables de diriger la finance du groupe",
        }),
      },
      "capables de structurer la finance du groupe",
    ),
  last: () => toolQuestion("daf.fonction.last"),
  tasks: (ctx) => [
    "Organiser la fonction financière et son équipe",
    "Fiabiliser les clôtures, la consolidation et le reporting",
    listed(ctx) ? "Porter la communication financière d’une société cotée" : "Piloter le budget et la trésorerie du groupe",
  ],
  common: (ctx) => financeCommon(ctx, [{ text: "A déjà structuré une fonction financière" }, { text: "Consolidation IFRS" }]),
  can: "capables de structurer la finance du groupe",
};

export const daf: DomainSpec = {
  id: "daf",
  keywords: [
    [DAF, 3],
    [/consolidation|\bconso\b|cloture|\bifrs\b|ias ?\d/, 2.5],
    [LISTED, 1.5],
    [/\braf\b|tresorerie|reporting financier|comptab|liasse|commissaire aux comptes/, 1.5],
    [/financ/, 1],
  ],
  name: (ctx) => (listed(ctx) ? "Consolidation d’un groupe coté" : says(ctx, /consolidation/) ? "Consolidation du groupe" : "Direction financière"),
  draftHeadline: (ctx) => `Structurer la ${says(ctx, /consolidation/) ? "consolidation" : "finance"} ${ofGroup(ctx)}, encore à préciser`,
  mission: {
    ask: "Que faut-il structurer exactement ?",
    pending: "Clôtures, outil ou toute la fonction financière ?",
    choices: [
      { label: "Les clôtures et la consolidation", match: /clotur|consolid|\bifrs\b|comptes|delais|publication/, track: "cloture" },
      { label: "L’outil de consolidation", match: /outil|logiciel|tagetik|onestream|\bbfc\b|hyperion|\bboard\b|excel|systeme|automatis/, track: "outil" },
      { label: "Toute la fonction financière", match: /\btout\b|toute|fonction|equipe|direction|organisation|ensemble|tresorerie|controle de gestion/, track: "fonction" },
    ],
    fallback: "cloture",
  },
  tracks: [cloture, outil, fonction],
};

// ---------- Contrôle de gestion ----------

const cdgIndus = target({
  id: "cdg-industriel",
  title: "Contrôleur·se de gestion industriel·le",
  pitch: "Connaît les coûts de revient et le terrain de l’usine.",
  risk: "Risque : moins à l’aise sur la consolidation du groupe.",
  fit: 4,
  roles: ["Contrôleur·se de gestion industriel"],
  min: 4,
  count: [14, 110],
  alias: /industriel/,
  card: ["4 ans et plus en contrôle de gestion industriel", "Calculer des coûts de revient et les expliquer au terrain", "Un profil uniquement siège, sans expérience d’usine", "Ne cherche pas"],
});

const cdg = (fit: 3 | 4, title = "Contrôleur·se de gestion") =>
  target({
    id: "cdg",
    title,
    pitch: "Construit le budget, suit les écarts et les explique.",
    risk: "Risque : connaissance du métier à vérifier.",
    fit,
    roles: ["Contrôleur·se de gestion"],
    min: 3,
    count: [48, 400],
    alias: /controle|controleur|controleuse|business controller|controller/,
    card: ["3 ans et plus en contrôle de gestion", "Construire un budget et analyser les écarts", "Aisance avec les opérationnels à vérifier en entretien"],
  });

const analyste = (fit: 2 | 3, planB = false) =>
  target({
    id: "analyste-financier",
    title: "Analyste financier·ère",
    pitch: "Rigoureux·se sur le reporting et les modèles financiers.",
    risk: "Risque : moins tourné·e vers les opérationnels.",
    fit,
    ...(planB ? { planB: true as const } : {}),
    roles: ["Analyste financier"],
    min: 3,
    count: [21, 160],
    alias: /analyste/,
    card: ["3 ans et plus en analyse financière", "Construire un reporting fiable et le faire vivre", "Goût pour le terrain à vérifier en entretien"],
  });

const industriel: TrackSpec = {
  id: "industriel",
  objet: (ctx) => `Contrôle de gestion d’un site industriel${ctx.client ? `, ${ctx.client.inSentence}` : ""}`,
  headline: () => "Tenir le contrôle de gestion d’un site industriel",
  summary: (_ctx, decided) =>
    decided === "budget"
      ? "Construire et suivre le budget d’un site industriel, avec la direction du site."
      : "Calculer et suivre les coûts de revient d’un site industriel, au plus près de la production.",
  why: () => "le contrôle de gestion d’un site industriel demande de connaître les coûts de revient et la production, pas seulement les chiffres.",
  targets: () => [
    cdgIndus,
    cdg(3),
    target({
      id: "consultant-sap-co",
      title: "Consultant·e SAP CO",
      pitch: "Connaît le calcul des coûts de revient dans l’ERP.",
      risk: "Risque : plus outil que pilotage.",
      fit: 3,
      roles: ["Consultant·e SAP FI/CO"],
      min: 5,
      count: [12, 90],
      alias: /\bsap\b/,
      card: ["5 ans et plus sur SAP CO", "Paramétrer et fiabiliser le calcul des coûts", "Goût pour le pilotage à vérifier en entretien"],
    }),
    analyste(2, true),
  ],
  experience: {
    min: 3,
    max: 12,
    note: "J’ai proposé 3 à 12 ans : 3 ans suffisent pour un·e contrôleur·se de gestion, le profil SAP CO en demande 5 (repère sur la barre).",
  },
  decide: () => ({
    id: "controle.industriel.decide",
    ask: "la priorité est-elle le calcul des coûts de revient, ou le pilotage du budget ?",
    why: "Les coûts de revient demandent un profil industriel ; le budget, un profil de pilotage : cela change l’ordre.",
    answers: [
      {
        id: "couts",
        label: "Les coûts de revient",
        match: /(cout|revient|analytique|marge|production|prix)/,
        effect: raise("consultant-sap-co", "Consultant·e SAP CO", 2, "les coûts de revient se calculent dans l’ERP.", "coûts de revient", { can: "capables de fiabiliser les coûts de revient" }),
      },
      {
        id: "budget",
        label: "Le budget et les prévisions",
        match: /(budget|prevision|forecast|pilotage|reporting|ecarts)/,
        effect: raise("cdg", "Contrôleur·se de gestion", 1, "piloter le budget compte plus que la comptabilité analytique.", "budget et prévisions", {
          ops: [{ id: "consultant-sap-co", fit: 2 }],
          can: "capables de piloter le budget du site",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier la priorité avec le client**.",
        lines: [line("priorite", "Priorité", "Coûts de revient ou budget : à vérifier", "unclear")],
        toClarify: "La priorité : coûts de revient ou budget",
      }),
    ],
    free: freeDecide("priorite", "Priorité", "capables de tenir le contrôle de gestion du site"),
  }),
  last: () => ({
    id: "controle.industriel.last",
    ask: "la personne devra-t-elle être présente sur le site tous les jours ?",
    why: "C’est le dernier point qui change la recherche : la présence sur site limite la zone de recherche.",
    line: line("presence", "Présence sur site", "Tous les jours ?", "asking", "conditions"),
    answers: [
      {
        id: "onsite",
        label: "Oui, sur site",
        match: new RegExp(`${NOT}.*(oui|sur site|tous les jours|presentiel|sur place|100)`),
        effect: {
          ack: "C’est noté : **présence sur site tous les jours**, je l’ajoute aux points communs.",
          line: { value: "Tous les jours, sur site", provenance: "said" },
          common: { point: { text: "Présence quotidienne sur le site" }, at: "end" },
        },
      },
      {
        id: "hybrid",
        label: "En partie, avec du télétravail",
        match: /(partie|teletravail|remote|hybride|jours? par semaine|non)/,
        effect: { ack: "C’est noté : **une présence en partie sur site**, avec du télétravail.", line: { value: "En partie, avec du télétravail", provenance: "said" } },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **la présence sur site à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "La présence sur site attendue",
      }),
    ],
    free: freeLast(),
  }),
  tasks: () => ["Calculer et suivre les coûts de revient du site", "Construire et suivre le budget avec la direction du site", "Analyser les écarts et proposer des actions"],
  common: (ctx) => [
    { text: "A déjà travaillé en contrôle de gestion industriel" },
    ...saidTech(ctx, ["SAP", "SAP S/4HANA", "Power BI"]).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ],
  can: "capables de tenir le contrôle de gestion du site",
};

const groupe: TrackSpec = {
  id: "groupe",
  objet: (ctx) => `Contrôle de gestion du siège et du groupe${ctx.client ? `, ${ctx.client.inSentence}` : ""}`,
  headline: () => "Tenir le contrôle de gestion du groupe",
  summary: (_ctx, decided) =>
    decided === "reporting" ? "Fiabiliser le reporting et les prévisions du groupe." : "Piloter la performance du groupe avec les opérationnels, du budget aux écarts.",
  why: () => "le contrôle de gestion d’un groupe demande autant de rigueur sur le reporting que d’aisance avec les opérationnels.",
  targets: () => [
    cdg(4, "Contrôleur·se de gestion groupe"),
    analyste(3),
    target({
      id: "consultant-finance-perf",
      title: "Consultant·e performance financière",
      pitch: "A refondu des processus budgétaires chez plusieurs clients.",
      risk: "Risque : peut préférer les missions courtes.",
      fit: 3,
      roles: ["Consultant·e finance"],
      skills: ["Anaplan"],
      min: 4,
      count: [9, 70],
      alias: /consultant/,
    }),
    target({
      id: "auditeur",
      title: "Auditeur·rice",
      pitch: "Rigueur et vue d’ensemble des comptes, un parcours classique vers le contrôle.",
      risk: "Risque : n’a pas encore piloté un budget.",
      fit: 2,
      planB: true,
      roles: ["Auditeur·rice"],
      min: 3,
      count: [8, 120],
      alias: /audit/,
    }),
  ],
  experience: {
    min: 3,
    max: 12,
    note: "J’ai proposé 3 à 12 ans : 3 ans suffisent pour un·e contrôleur·se de gestion, le profil Consultant·e en demande 4 (repère sur la barre).",
  },
  decide: () => ({
    id: "controle.groupe.decide",
    ask: "la personne fera-t-elle surtout du reporting, ou accompagnera-t-elle les opérationnels ?",
    why: "Le reporting demande de la rigueur ; l’accompagnement, de l’aisance avec le terrain : cela change l’ordre.",
    answers: [
      {
        id: "reporting",
        label: "Surtout du reporting",
        match: /(reporting|tableaux? de bord|consolid|chiffres|prevision|modele)/,
        effect: raise("analyste-financier", "Analyste financier·ère", 2, "le reporting demande de la rigueur et de la modélisation.", "reporting avant tout", { can: "capables de fiabiliser le reporting" }),
      },
      {
        id: "operationnels",
        label: "Accompagner les opérationnels",
        match: /(operationnel|terrain|accompagn|business|metier|manager|partenaire)/,
        effect: keep("Contrôleur·se de gestion groupe", "accompagner les opérationnels demande d’abord du terrain.", {
          ops: [{ id: "consultant-finance-perf", fit: 2 }],
          can: "capables d’accompagner les opérationnels",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier le rôle attendu avec le client**.",
        lines: [line("role", "Rôle attendu", "Reporting ou accompagnement : à vérifier", "unclear")],
        toClarify: "Le rôle attendu : reporting ou accompagnement",
      }),
    ],
    free: freeDecide("role", "Rôle attendu", "capables de tenir le contrôle de gestion"),
  }),
  last: () => managesQuestion("controle.groupe.last"),
  tasks: () => ["Construire le budget et les prévisions du groupe", "Produire le reporting mensuel et expliquer les écarts", "Accompagner les opérationnels dans le pilotage de leur activité"],
  common: (ctx) => [
    { text: "A déjà travaillé en contrôle de gestion de groupe" },
    ...saidTech(ctx, ["SAP", "Power BI", "Anaplan"]).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ],
  can: "capables de tenir le contrôle de gestion",
};

const bu: TrackSpec = {
  id: "bu",
  objet: (ctx) => `Contrôle de gestion d’une business unit commerciale${ctx.client ? `, ${ctx.client.inSentence}` : ""}`,
  headline: () => "Piloter la performance d’une business unit commerciale",
  summary: (_ctx, decided) =>
    decided === "couts" ? "Suivre les coûts d’une business unit commerciale et aider à les maîtriser." : "Suivre les ventes et les marges d’une business unit commerciale, avec ses responsables.",
  why: () => "le contrôle de gestion d’une business unit commerciale demande de comprendre les ventes et les marges, pas seulement les comptes.",
  targets: () => [
    cdg(4, "Contrôleur·se de gestion commercial·e"),
    analyste(3),
    target({
      id: "data-analyst-ventes",
      title: "Data Analyst ventes",
      pitch: "Analyse les ventes et les marges au plus près des données.",
      risk: "Risque : moins de culture financière.",
      fit: 2,
      planB: true,
      roles: ["Data Analyst"],
      min: 2,
      count: [30, 260],
      alias: /data analyst/,
    }),
    target({
      id: "consultant-finance-bu",
      title: "Consultant·e finance",
      pitch: "Met en place des outils de pilotage des ventes et des marges.",
      risk: "Risque : peut préférer les missions courtes.",
      fit: 3,
      roles: ["Consultant·e finance"],
      min: 4,
      count: [15, 110],
      alias: /consultant/,
    }),
  ],
  experience: {
    min: 3,
    max: 12,
    note: "J’ai proposé 3 à 12 ans : 3 ans suffisent pour un·e contrôleur·se de gestion, le profil Consultant·e finance en demande 4 (repère sur la barre).",
  },
  decide: () => ({
    id: "controle.bu.decide",
    ask: "la personne suivra-t-elle surtout les ventes et les marges, ou les coûts ?",
    why: "Les ventes et les marges demandent un profil proche du commerce ; les coûts, un profil de contrôle : cela change l’ordre.",
    answers: [
      {
        id: "ventes",
        label: "Les ventes et les marges",
        match: /(vente|marge|chiffre d'affaires|\bca\b|prix|commercial)/,
        effect: raise("data-analyst-ventes", "Data Analyst ventes", 3, "suivre les ventes demande d’être à l’aise avec les données.", "ventes et marges", {
          ops: [{ id: "data-analyst-ventes", checked: true }],
          can: "capables de suivre les ventes et les marges",
        }),
      },
      {
        id: "couts",
        label: "Les coûts",
        match: /(cout|depense|frais|budget|economie)/,
        effect: keep("Contrôleur·se de gestion commercial·e", "suivre les coûts reste du contrôle de gestion.", { can: "capables de maîtriser les coûts" }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier le périmètre suivi avec le client**.",
        lines: [line("perimetre", "Périmètre suivi", "Ventes ou coûts : à vérifier", "unclear")],
        toClarify: "Le périmètre suivi : ventes et marges, ou coûts",
      }),
    ],
    free: freeDecide("perimetre", "Périmètre suivi", "capables de piloter la business unit"),
  }),
  last: () => managesQuestion("controle.bu.last"),
  tasks: () => ["Suivre les ventes, les marges et les coûts de la business unit", "Construire le budget avec ses responsables", "Expliquer les écarts et proposer des actions"],
  common: (ctx) => [
    { text: "A déjà accompagné une équipe commerciale" },
    ...saidTech(ctx, ["Power BI", "SAP", "Salesforce"]).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ],
  can: "capables de piloter la business unit",
};

export const controle: DomainSpec = {
  id: "controle",
  keywords: [
    [/controle(?:ur|use)?s? de gestion|controleur|controleuse|business controller|\bcontroller\b|fp ?& ?a|\bfpa\b/, 3.5],
    [/budget|reforecast|prevision|couts? de revient|comptabilite analytique|marges?\b|reporting mensuel/, 1.5],
    [/usine|site industriel|industriel|production/, 1],
  ],
  name: (ctx) => (says(ctx, /industri|usine/) ? "Contrôle de gestion industriel" : "Contrôle de gestion"),
  draftHeadline: (ctx) => `Un contrôle de gestion${clientIn(ctx)}, encore à préciser`,
  mission: {
    ask: "Sur quel périmètre la personne interviendra-t-elle ?",
    pending: "Site industriel, siège ou business unit ?",
    choices: [
      { label: "Un site industriel", match: /usine|\bsite\b|industri|production|atelier|manufactur/, track: "industriel" },
      { label: "Le siège et le groupe", match: /siege|groupe|holding|consolid|corporate|central/, track: "groupe" },
      { label: "Une business unit commerciale", match: /business unit|\bbu\b|commercial|ventes|filiale|agence|marque|retail|magasin/, track: "bu" },
    ],
    fallback: "groupe",
  },
  tracks: [industriel, groupe, bu],
};
