// Sales: the example of 01·0 « Un·e responsable commercial·e pour ouvrir le marché allemand ».

import type { CommonPoint } from "../../../../data/need";
import { cap, norm } from "../text";
import type { Ctx, DecideEffect, DomainSpec, LastEffect, QuestionSpec, TargetSpec, TrackSpec } from "../types";
import {
  clientIn,
  conditionsToClarify,
  freeDecide,
  freeLast,
  keep,
  languagePoints,
  line,
  managesQuestion,
  NOT,
  raise,
  saidTech,
  sectorPoint,
  target,
  unknownAnswer,
} from "./shared";

const SPEAKER: Record<string, string> = {
  allemand: "germanophone",
  espagnol: "hispanophone",
  italien: "italophone",
  anglais: "anglophone",
  "néerlandais": "néerlandophone",
};

/** « l’allemand », « le néerlandais ». */
const theLanguage = (language: string) => (/^[aeiouyàâéèêîôû]/i.test(language) ? `l’${language}` : `le ${language}`);

/** The market language is required unless the recruiter already said its level. */
function languageSaid(ctx: Ctx): boolean {
  const language = ctx.market?.language;
  return !!language && ctx.languages.some((l) => norm(l).startsWith(norm(language)));
}

const market = (ctx: Ctx) => (ctx.market ? `le marché ${ctx.market.adjective}` : "de nouveaux marchés");

function seller(ctx: Ctx, pitch: string): TargetSpec {
  const language = ctx.market?.language;
  const speaker = language ? SPEAKER[language] : undefined;
  return target({
    id: "ida-marche",
    title: speaker ? `Ingénieur·e d’affaires ${speaker}` : "Ingénieur·e d’affaires",
    pitch,
    risk: ctx.market ? `Risque : profil rare côté France, souvent basé ${ctx.market.in}.` : "Risque : connaissance du secteur à vérifier.",
    fit: 4,
    roles: ["Ingénieur·e d’affaires", "Business Manager"],
    min: 5,
    count: [27, 190],
    alias: /ingenieur d'affaires|business developer|bizdev|business manager|commercial terrain/,
    card: [
      "5 ans et plus de vente en B2B, dont de la prospection",
      language ? `Prospecter et négocier en ${language}` : "Prospecter et négocier seul·e",
      "Un profil uniquement en gestion de comptes existants",
      "Ne cherche pas",
    ],
  });
}

const respAgence = (fit: 2 | 3) =>
  target({
    id: "resp-agence",
    title: "Responsable d’agence",
    pitch: "A déjà ouvert une agence et monté sa première équipe commerciale.",
    risk: "Risque : voudra vite une équipe à diriger.",
    fit,
    roles: ["Responsable d’agence"],
    min: 10,
    count: [9, 60],
    alias: /responsable d'agence|directeur d'agence|directrice d'agence/,
    card: ["10 ans et plus, dont l’ouverture d’une agence", "Ouvrir un bureau et le rendre rentable", "Envie de terrain à vérifier en entretien"],
  });

const dirCommercial = (fit: 2 | 3) =>
  target({
    id: "dir-commercial",
    title: "Directeur·rice commercial·e",
    pitch: "Porte la stratégie d’ouverture et la défend en direction.",
    risk: "Risque : profil senior, voudra une équipe.",
    fit,
    roles: ["Directeur·rice commercial"],
    min: 12,
    count: [10, 70],
    alias: /direct\w* commercia|direct\w* des ventes|head of sales/,
    card: ["12 ans et plus, dont une direction commerciale", "Construire une stratégie d’ouverture et la chiffrer", "Envie de prospecter soi-même à vérifier en entretien"],
  });

const accountManager = (fit: 2 | 3, planB: boolean) =>
  target({
    id: "account-manager",
    title: "Account Manager",
    pitch: "Développe les premiers comptes une fois ouverts.",
    risk: "Risque : moins à l’aise pour prospecter à froid.",
    fit,
    ...(planB ? { planB: true as const } : {}),
    roles: ["Account Manager"],
    min: 4,
    count: [18, 140],
    alias: /account manager|key account|\bkam\b|charge d'affaires/,
  });

function naiveSeller(ctx: Ctx): TargetSpec {
  const language = ctx.market?.language;
  return target({
    id: "resp-commercial",
    title: ctx.market ? "Responsable commercial·e France" : "Responsable commercial·e généraliste",
    pitch: "Le titre demandé au départ.",
    risk: ctx.market
      ? `Risque : ne parle pas forcément ${language ?? "la langue"} et ne connaît pas ce marché.`
      : "Risque : vendre ne suffit pas, il faut connaître ces acheteurs.",
    fit: 1,
    naive: true,
    roles: ["Business Manager"],
    min: 5,
    count: [40, 400],
    alias: /responsable commercia|responsable des ventes|commercial|sales/,
  });
}

/** « la personne travaillera-t-elle depuis la France, ou sur place en Allemagne ? » */
function whereQuestion(ctx: Ctx, id: string): QuestionSpec<DecideEffect> {
  const m = ctx.market;
  const here = m ? new RegExp(`(sur place|${norm(m.country)}|${norm(m.adjective)}|berlin|munich|francfort|hambourg|dusseldorf|cologne|stuttgart|madrid|barcelone|milan|rome|londres|amsterdam|expatri|local|la-bas)`) : /(sur place|terrain|chez les clients|region|itinerant|deplacements)/;
  const there = m ? `sur place ${m.in}` : "au plus près des clients";
  return {
    id,
    ask: m ? `la personne travaillera-t-elle depuis la France, ou sur place ${m.in} ?` : "la personne travaillera-t-elle depuis le siège, ou au plus près des clients ?",
    why: "Sur place, il faudra ouvrir un bureau ; depuis la France, il faudra surtout vendre et voyager : cela change l’ordre.",
    answers: [
      {
        id: "france",
        label: m ? "Depuis la France" : "Depuis le siège",
        match: /^(?!.*sur place).*(france|paris|lyon|depuis ici|a distance|siege|ici|bureaux? (en|de) france)/,
        effect: keep(seller(ctx, "").title, `il faudra des déplacements réguliers${m ? ` ${m.in}` : ""}. Je passe le profil Responsable d’agence en plan B : sans bureau à ouvrir, il devient moins utile.`, {
          ops: [{ id: "resp-agence", to: 4, fit: 2, tag: { kind: "planB", text: "plan B · pas de bureau à ouvrir" } }],
          lines: [line("base", "Basé·e", m ? `En France, avec des déplacements ${m.in}` : "Au siège, avec des déplacements", "said", "conditions")],
          can: m ? `capables d’ouvrir ${market(ctx)} depuis la France` : "capables de développer les ventes",
        }),
      },
      {
        id: "onsite",
        label: m ? `Sur place, ${m.in}` : "Au plus près des clients",
        match: here,
        effect: raise("resp-agence", "Responsable d’agence", 2, `${there}, il faudra ouvrir un bureau et le faire tourner.`, m ? `basé·e ${m.in}` : "au plus près des clients", {
          lines: [line("base", "Basé·e", m ? `Sur place, ${m.in}` : "Au plus près des clients", "said", "conditions")],
          can: m ? `capables d’ouvrir un bureau ${m.in}` : "capables de développer les ventes sur le terrain",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client où la personne sera basée**.",
        lines: [line("base", "Basé·e", "À vérifier avec le client", "unclear", "conditions")],
        toClarify: "Où la personne sera basée",
      }),
    ],
    free: freeDecide("base", "Basé·e", `capables d’ouvrir ${market(ctx)}`),
  };
}

/** « l’allemand courant est-il indispensable ? » */
function languageQuestion(ctx: Ctx, id: string): QuestionSpec<LastEffect> {
  const language = ctx.market!.language!;
  const the = theLanguage(language);
  const label = cap(language);
  return {
    id,
    ask: `${the} courant est-il indispensable ?`,
    why: "C’est le dernier point qui change la recherche : la langue réduit beaucoup le nombre de profils.",
    line: line("langue", label, "Courant, indispensable ?", "asking"),
    answers: [
      {
        id: "required",
        label: "Oui, indispensable",
        match: new RegExp(`${NOT}.*(oui|indispensable|obligatoire|imperati|courant|bilingue|natif|absolument)`),
        effect: {
          ack: `C’est noté : **${language} courant indispensable**, je l’ajoute aux points communs.`,
          line: { value: "Courant, indispensable", provenance: "said" },
          common: { point: { text: `${label} courant` }, at: "afterFirst" },
        },
      },
      {
        id: "english",
        label: language === "anglais" ? "Non, le français suffit" : "L’anglais suffit",
        match: /(anglais|english|pas indispensable|^non\b|pas besoin|suffit|apprecie|un plus)/,
        effect: {
          ack: `C’est noté : **${language === "anglais" ? "le français" : "l’anglais"} suffit**, ${the} reste un plus.`,
          line: { value: `${language === "anglais" ? "Français suffisant" : "Anglais suffisant"}, ${language} apprécié`, provenance: "said" },
          common: { point: { text: `${label} · apprécié`, kind: "appreciated" }, at: "beforeAppreciated" },
          ops: [{ id: "ida-marche", title: "Ingénieur·e d’affaires international·e" }],
        },
      },
      unknownAnswer<LastEffect>({
        ack: `D’accord, je note **${the} à confirmer avec le client**.`,
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: `Le niveau d’${language} attendu`,
      }),
    ],
    free: freeLast(),
  };
}

function salesCommon(ctx: Ctx, first: string): CommonPoint[] {
  return [
    { text: first },
    ...languagePoints(ctx),
    ...saidTech(ctx, ["Salesforce", "HubSpot"]).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...conditionsToClarify(ctx),
  ];
}

function salesTrack(spec: {
  id: string;
  sells: string;
  pitch: string;
  first: string;
  others: (ctx: Ctx) => TargetSpec[];
  experience: TrackSpec["experience"];
}): TrackSpec {
  return {
    id: spec.id,
    objet: (ctx) => `Vendre ${spec.sells}${ctx.market ? ` ${ctx.market.in}` : ""}`,
    headline: (ctx) => (ctx.market ? `Ouvrir ${market(ctx)} et y vendre ${spec.sells}` : `Développer les ventes ${spec.sells.replace(/^des /, "de ").replace(/^un /, "d’un ")}`),
    summary: (ctx, decided) => {
      const start = ctx.market ? `Ouvrir ${market(ctx)} pour vendre ${spec.sells}, et y signer les premiers clients` : `Vendre ${spec.sells} et signer de nouveaux clients`;
      if (decided === "onsite" && ctx.market) return `${start}, sur place.`;
      if (decided === "france" && ctx.market) return `${start}, depuis la France.`;
      return `${start}.`;
    },
    why: (ctx) =>
      ctx.market
        ? `ouvrir ${market(ctx)} demande d’abord d’en connaître les acheteurs${ctx.market.language ? ` et d’en parler la langue` : ""}, plus qu’un titre de responsable.`
        : "développer les ventes demande d’abord de connaître les acheteurs, plus qu’un titre de responsable.",
    targets: (ctx) => [seller(ctx, spec.pitch), ...spec.others(ctx), naiveSeller(ctx)],
    experience: spec.experience,
    decide: (ctx) => whereQuestion(ctx, `sales.${spec.id}.decide`),
    last: (ctx) => (ctx.market?.language && !languageSaid(ctx) ? languageQuestion(ctx, `sales.${spec.id}.last`) : managesQuestion(`sales.${spec.id}.manages`)),
    tasks: (ctx) =>
      ctx.market
        ? [`Prospecter et signer les premiers clients ${ctx.market.in}`, "Construire un réseau de partenaires et d’acheteurs sur place", "Rendre compte des ventes et préparer la suite de l’ouverture"]
        : ["Prospecter et signer de nouveaux clients", "Développer les comptes signés", "Rendre compte des ventes et du portefeuille"],
    common: (ctx) => salesCommon(ctx, ctx.market ? spec.first : "A déjà développé un portefeuille de clients"),
    can: "capables d’ouvrir le marché",
  };
}

const services = salesTrack({
  id: "services",
  sells: "des services aux entreprises",
  pitch: "Prospecte et signe des contrats de services, avec un réseau d’acheteurs sur place.",
  first: "A déjà ouvert un marché à l’international",
  others: () => [respAgence(3), dirCommercial(3), accountManager(2, true)],
  experience: {
    min: 6,
    max: 15,
    note: "J’ai proposé 6 à 15 ans : ouvrir un marché demande d’avoir déjà prospecté seul·e ; le profil Directeur·rice commercial·e en demande 12 (repère sur la barre).",
  },
});

const saas = salesTrack({
  id: "saas",
  sells: "un logiciel en abonnement",
  pitch: "Vend un logiciel en abonnement, du premier rendez-vous à la signature.",
  first: "A déjà vendu un logiciel sur un nouveau marché",
  others: () => [
    target({
      id: "head-of-sales",
      title: "Head of Sales",
      pitch: "A déjà lancé les ventes d’un logiciel sur un nouveau marché.",
      risk: "Risque : profil rare, voudra une équipe.",
      fit: 3,
      roles: ["Head of Sales"],
      min: 10,
      count: [4, 30],
      alias: /head of sales|direct\w* des ventes/,
      card: ["10 ans et plus, dont le lancement d’un marché", "Construire le processus de vente d’un logiciel", "Recherche plus longue"],
    }),
    accountManager(3, false),
    { ...respAgence(2), checked: false, tag: { kind: "planB", text: "plan B" } },
  ],
  experience: {
    min: 5,
    max: 15,
    note: "J’ai proposé 5 à 15 ans : 5 ans suffisent pour vendre un logiciel, le profil Head of Sales en demande 10 (repère sur la barre).",
  },
});

const industrie = salesTrack({
  id: "industrie",
  sells: "des produits industriels",
  pitch: "Vend des produits techniques à des acheteurs industriels.",
  first: "A déjà vendu des produits techniques à l’international",
  others: () => [dirCommercial(3), respAgence(3), accountManager(2, true)],
  experience: {
    min: 6,
    max: 15,
    note: "J’ai proposé 6 à 15 ans : vendre des produits techniques demande du métier ; le profil Directeur·rice commercial·e en demande 12 (repère sur la barre).",
  },
});

export const sales: DomainSpec = {
  id: "sales",
  keywords: [
    [/commercia|business develop|bizdev|ingenieur d'affaires|account (manager|executive)|key account|\bkam\b|head of sales|direct\w* des ventes|responsable des ventes|\bventes?\b|\bsales\b/, 3],
    [/ouvrir (le|un|les) marche|marche (allemand|espagnol|italien|britannique|americain|belge|suisse|neerlandais|nordique)|export|international|prospect|developpement commercial|chiffre d'affaires|portefeuille/, 2],
    [/clients|signer|negoci/, 0.5],
  ],
  name: (ctx) => (ctx.market ? `Ouverture du marché ${ctx.market.adjective}` : "Développement commercial"),
  draftHeadline: (ctx) => (ctx.market ? `Ouvrir le marché ${ctx.market.adjective}, offre encore à préciser` : `Développer les ventes${clientIn(ctx)}, offre encore à préciser`),
  firstLines: (ctx) => (ctx.market ? [line("marche", "Marché", ctx.market.country === "pays nordiques" ? "Pays nordiques" : ctx.market.country, "said")] : []),
  mission: {
    ask: "Que vend-on, et à qui ?",
    pending: "Ce qu’on vend, et à qui ?",
    choices: [
      { label: "Des services, à des entreprises", match: /service|conseil|prestation|\besn\b|ingenierie|regie|formation|maintenance/, track: "services" },
      { label: "Un logiciel, en abonnement", match: /logiciel|saas|abonnement|plateforme|application|licence|editeur|software/, track: "saas" },
      { label: "Des produits industriels", match: /produit|industri|equipement|machine|materiel|composant|piece|fabric/, track: "industrie" },
    ],
    fallback: "services",
  },
  tracks: [services, saas, industrie],
};
