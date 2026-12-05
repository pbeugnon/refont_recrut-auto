// Delivery and product: the example of 01·0 « Un renfort de 6 mois pour livrer une refonte
// d’application mobile avant l’été », web delivery, and product (PO, product manager).

import type { CommonPoint } from "../../../../data/need";
import { lowerFirst } from "../text";
import type { Ctx, DecideEffect, DomainSpec, LastEffect, QuestionSpec, TrackSpec } from "../types";
import {
  clientIn,
  clientOfPhrase,
  conditionsToClarify,
  deadlineQuestion,
  freeDecide,
  freeLast,
  keep,
  languagePoints,
  line,
  NOT,
  raise,
  saidTech,
  says,
  sectorPoint,
  target,
  unknownAnswer,
} from "./shared";

const MOBILE = /mobile|\bios\b|android|flutter|react[- ]?native|swift|kotlin|\bappli\b|\bapp\b/;
const STACK = ["Flutter", "React Native", "React", "Swift", "Kotlin", "Java", ".NET", "Python", "TypeScript"];

const isMobile = (ctx: Ctx) => says(ctx, MOBILE);
const what = (ctx: Ctx) => (isMobile(ctx) ? "d’une application mobile" : says(ctx, /\bsite\b|web/) ? "d’un site web" : "d’une application");
/** « avant l’été », when a deadline was said. */
const deadline = (ctx: Ctx) => {
  const said = ctx.conditions.find((c) => c.key === "echeance")?.value;
  return said ? ` ${lowerFirst(said)}` : "";
};

const devMobile = target({
  id: "dev-mobile",
  title: "Développeur·se mobile",
  pitch: "Opérationnel·le dès le premier jour sur l’application.",
  risk: "Risque : la technologie de l’application compte (native ou multiplateforme).",
  fit: 4,
  roles: ["Développeur·se mobile"],
  min: 3,
  typical: [2, 10],
  count: [33, 280],
  alias: /developpeu\w* mobile|dev mobile|mobile/,
  card: ["3 ans et plus sur des applications mobiles en production", "Livrer des écrans et des parcours, vite et proprement", "Un profil uniquement web", "Ne cherche pas"],
});

const techLead = (fit: 3 | 4) =>
  target({
    id: "tech-lead-mobile",
    title: "Tech Lead mobile",
    pitch: "Tient la technique et fait monter l’équipe en cadence.",
    risk: "Risque : peu de tech leads ont fait du mobile, à vérifier.",
    fit,
    roles: ["Tech Lead", "Lead Developer"],
    min: 6,
    count: [21, 150],
    alias: /tech lead|lead dev|lead developer|referent/,
    card: ["6 ans et plus, dont un rôle de référent technique", "Tenir l’architecture de l’application et les revues de code", "Expérience du mobile à vérifier en entretien"],
  });

const devFront = target({
  id: "dev-front-react",
  title: "Développeur·se front-end React",
  pitch: "Passe vite au mobile si l’application est en React Native.",
  risk: "Risque : à écarter si l’application est native.",
  fit: 3,
  roles: ["Développeur·se front-end"],
  skills: ["React"],
  min: 3,
  typical: [2, 10],
  count: [40, 380],
  alias: /front|react/,
  card: ["3 ans et plus sur React", "Passer de React à React Native", "Expérience du mobile à vérifier en entretien"],
});

const devFullstack = target({
  id: "dev-fullstack",
  title: "Développeur·se full stack",
  pitch: "Peut prendre l’API et les écrans.",
  risk: "Risque : moins pointu·e sur le mobile.",
  fit: 2,
  planB: true,
  roles: ["Développeur·se full stack"],
  min: 3,
  typical: [2, 10],
  count: [70, 620],
  alias: /full ?stack/,
});

/** « l’application est-elle native, ou multiplateforme ? » */
function stackQuestion(id: string, devId: string): QuestionSpec<DecideEffect> {
  return {
    id,
    ask: "l’application est-elle native, ou multiplateforme ?",
    why: "La technologie dit qui est opérationnel·le dès le premier jour : cela change l’ordre des profils.",
    answers: [
      {
        id: "native",
        label: "Native, iOS et Android",
        match: /^(?!.*react[- ]?native).*(natif|native|\bios\b|android|swift|kotlin)/,
        effect: {
          reply: "Alors je cible le **développement natif**, Swift pour iOS et Kotlin pour Android, et je déconseille le profil front-end React.",
          ops: [
            { id: devId, query: { roles: ["Développeur·se mobile"], skills: ["Swift", "Kotlin"] }, inBase: 24, total: 200 },
            { id: "dev-front-react", to: 4, fit: 1, tag: { kind: "discouraged", text: "déconseillé · application native" }, checked: false },
          ],
          lines: [line("techno", "Technologie", "Native, iOS et Android", "said")],
          can: "capables de livrer en natif",
        },
      },
      {
        id: "flutter",
        label: "Flutter",
        match: /flutter|\bdart\b/,
        effect: {
          reply: "Alors je cible **Flutter** pour le profil Développeur·se mobile, et je déconseille le profil front-end React.",
          ops: [
            { id: devId, query: { roles: ["Développeur·se mobile"], skills: ["Flutter"] }, inBase: 14, total: 110 },
            { id: "dev-front-react", to: 4, fit: 1, tag: { kind: "discouraged", text: "déconseillé · application en Flutter" }, checked: false },
          ],
          lines: [line("techno", "Technologie", "Flutter", "said")],
          can: "capables de livrer en Flutter",
        },
      },
      {
        id: "reactNative",
        label: "React Native",
        match: /react/,
        effect: raise("dev-front-react", "Développeur·se front-end React", 2, "passer à React Native est rapide quand on connaît React.", "application en React Native", {
          lines: [line("techno", "Technologie", "React Native", "said")],
          can: "capables de livrer en React Native",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier la technologie avec le client**.",
        lines: [line("techno", "Technologie", "Native ou multiplateforme : à vérifier", "unclear")],
        toClarify: "La technologie de l’application (native ou multiplateforme)",
      }),
    ],
    free: freeDecide("techno", "Technologie", "capables de livrer"),
  };
}

function deliveryCommon(ctx: Ctx, first: string): CommonPoint[] {
  return [
    { text: first },
    ...saidTech(ctx, STACK).map((text) => ({ text })),
    ...sectorPoint(ctx),
    ...languagePoints(ctx),
    ...conditionsToClarify(ctx),
  ];
}

function deliverySummary(ctx: Ctx, decided: string | undefined, how: string): string {
  const tech = decided === "native" ? ", en natif" : decided === "flutter" ? ", en Flutter" : decided === "reactNative" ? ", en React Native" : "";
  return `${how} la refonte ${what(ctx)}${clientOfPhrase(ctx)}${tech}${tech && deadline(ctx) ? "," : ""}${deadline(ctx)}.`;
}

const bras: TrackSpec = {
  id: "bras",
  objet: (ctx) => `Renforcer l’équipe pour livrer la refonte ${what(ctx)}`,
  headline: (ctx) => `Livrer la refonte ${what(ctx)}${deadline(ctx)}`,
  summary: (ctx, decided) => deliverySummary(ctx, decided, "Renforcer l’équipe en place pour livrer"),
  why: () => "pour livrer vite, il faut surtout quelqu’un d’opérationnel dès le premier jour, sur la bonne technologie.",
  targets: () => [devMobile, techLead(3), devFront, devFullstack],
  experience: {
    min: 3,
    max: 10,
    note: "J’ai proposé 3 à 10 ans : un renfort doit être autonome tout de suite, le profil Tech Lead en demande 6 (repère sur la barre). Au-delà de 10 ans, les profils visent plutôt l’encadrement.",
  },
  decide: () => stackQuestion("delivery.bras.decide", "dev-mobile"),
  last: (ctx) => deadlineQuestion("delivery.bras.last", ctx),
  tasks: (ctx) => ["Développer les écrans et les parcours de la nouvelle application", `Livrer par étapes jusqu’à la mise en production${deadline(ctx)}`, "S’intégrer à l’équipe en place dès le premier jour"],
  common: (ctx) => deliveryCommon(ctx, "A déjà livré une application mobile en production"),
  can: "capables de livrer vite",
};

const technique: TrackSpec = {
  id: "technique",
  objet: (ctx) => `Tenir la technique de la refonte ${what(ctx)}`,
  lines: () => [line("manque", "Ce qui manque", "Quelqu’un pour tenir la technique", "said")],
  headline: (ctx) => `Tenir la technique de la refonte ${what(ctx)}${deadline(ctx)}`,
  summary: (ctx, decided) => deliverySummary(ctx, decided, "Tenir la technique et faire avancer l’équipe sur"),
  why: () => "tenir la technique d’une refonte demande un référent qui code encore, pas seulement un renfort de plus.",
  targets: () => [
    techLead(4),
    { ...devMobile, fit: 3, title: "Développeur·se mobile senior", pitch: "Connaît l’application de l’intérieur et peut tenir la technique." },
    target({
      id: "architecte-logiciel",
      title: "Architecte logiciel",
      pitch: "Pose l’architecture de la refonte et la fait tenir.",
      risk: "Risque : code moins au quotidien.",
      fit: 3,
      roles: ["Architecte logiciel"],
      min: 10,
      count: [28, 210],
      alias: /architect/,
      card: ["10 ans et plus, dont des refontes d’applications", "Concevoir l’architecture et l’expliquer à l’équipe", "Goût pour le code au quotidien à vérifier en entretien"],
    }),
    { ...devFront, fit: 2, checked: false, tag: { kind: "planB", text: "plan B" } },
  ],
  experience: {
    min: 6,
    max: 15,
    note: "J’ai proposé 6 à 15 ans : tenir la technique demande d’avoir été référent ; le profil Architecte logiciel en demande 10 (repère sur la barre).",
  },
  decide: () => stackQuestion("delivery.technique.decide", "dev-mobile"),
  last: (ctx) => deadlineQuestion("delivery.technique.last", ctx),
  tasks: (ctx) => ["Tenir l’architecture et la qualité du code de la refonte", "Faire avancer l’équipe et relire son travail", `Sécuriser les mises en production${deadline(ctx)}`],
  common: (ctx) => deliveryCommon(ctx, "A déjà tenu la technique d’une application mobile"),
  can: "capables de tenir la technique",
};

const equipe: TrackSpec = {
  id: "equipe",
  objet: (ctx) => `Monter l’équipe qui livrera la refonte ${what(ctx)}`,
  lines: () => [line("equipe", "Équipe en place", "Pas encore d’équipe", "said")],
  headline: (ctx) => `Monter l’équipe et livrer la refonte ${what(ctx)}${deadline(ctx)}`,
  summary: (ctx, decided) => deliverySummary(ctx, decided, "Monter l’équipe et livrer"),
  why: () => "sans équipe en place, il faut d’abord quelqu’un pour la monter et tenir la technique, avant les bras.",
  targets: () => [
    techLead(4),
    target({
      id: "engineering-manager",
      title: "Engineering Manager",
      pitch: "Monte l’équipe, recrute et organise la livraison.",
      risk: "Risque : code peu, profil plus cher.",
      fit: 3,
      roles: ["Engineering Manager"],
      min: 9,
      count: [16, 110],
      alias: /engineering manager|manager/,
      card: ["9 ans et plus, dont la constitution d’une équipe", "Recruter et organiser une équipe de développement", "Culture du mobile à vérifier en entretien"],
    }),
    { ...devMobile, fit: 3 },
    devFullstack,
  ],
  experience: {
    min: 6,
    max: 15,
    note: "J’ai proposé 6 à 15 ans : monter une équipe demande d’avoir déjà été référent ; le profil Engineering Manager en demande 9 (repère sur la barre).",
  },
  decide: () => stackQuestion("delivery.equipe.decide", "dev-mobile"),
  last: (ctx) => deadlineQuestion("delivery.equipe.last", ctx),
  tasks: (ctx) => ["Recruter et organiser l’équipe de développement", "Tenir la technique de la refonte", `Livrer la nouvelle application${deadline(ctx)}`],
  common: (ctx) => deliveryCommon(ctx, "A déjà monté une équipe de développement"),
  can: "capables de monter l’équipe",
};

export const delivery: DomainSpec = {
  id: "delivery",
  keywords: [
    [/application mobile|appli(cation)? mobile|app mobile|\bios\b|android|flutter|react[- ]?native/, 3],
    [/refonte|livrer|livraison|mise en production|mep\b/, 1.5],
    [/developpeu|\bdev\b|front|back[- ]?end|full ?stack|tech lead|renfort/, 1.5],
    [/\bmobile\b|swift|kotlin|\breact\b|\bweb\b|\bsite\b/, 1],
  ],
  name: (ctx) => (isMobile(ctx) ? "Refonte d’application mobile" : says(ctx, /refonte/) ? "Refonte d’application" : "Renfort développement"),
  draftHeadline: (ctx) => `Livrer la refonte ${what(ctx)}${deadline(ctx)}`,
  mission: {
    ask: "Qu’est-ce qui manque à l’équipe pour livrer ?",
    pending: "Des bras, un référent technique, ou toute une équipe ?",
    choices: [
      { label: "Des bras pour développer", match: /bras|renfort|developp|capacit|monde|charge|retard|vitesse/, track: "bras" },
      { label: "Quelqu’un pour tenir la technique", match: /techni|lead|referent|architect|qualite|code|tenir/, track: "technique" },
      { label: "Il n’y a pas encore d’équipe", match: /pas (encore )?d'equipe|aucune equipe|personne|monter|constituer|from scratch|zero|seul/, track: "equipe" },
    ],
    fallback: "bras",
  },
  tracks: [bras, technique, equipe],
};

// ---------- Produit ----------

const productOwner = (fit: 3 | 4) =>
  target({
    id: "product-owner",
    title: "Product Owner",
    pitch: "Tient le backlog au quotidien avec l’équipe de développement.",
    risk: "Risque : moins à l’aise pour porter une vision produit.",
    fit,
    roles: ["Product Owner"],
    min: 3,
    count: [52, 420],
    alias: /\bpo\b|product owner/,
    card: ["3 ans et plus comme PO", "Écrire et prioriser un backlog avec l’équipe", "Un profil uniquement fonctionnel, sans pratique agile", "Ne cherche pas"],
  });

const productManager = (fit: 3 | 4) =>
  target({
    id: "product-manager",
    title: "Product Manager",
    pitch: "Porte la vision du produit et la confronte aux utilisateurs.",
    risk: "Risque : moins présent·e au quotidien avec l’équipe.",
    fit,
    roles: ["Product Manager"],
    min: 5,
    count: [24, 190],
    alias: /product manager|\bpm\b|chef(?:fe)? de produit/,
    card: ["5 ans et plus en gestion de produit", "Définir une vision produit et la tester auprès des utilisateurs", "Proximité avec l’équipe à vérifier en entretien"],
  });

const businessAnalyst = target({
  id: "business-analyst",
  title: "Business Analyst",
  pitch: "Traduit les besoins des métiers en spécifications claires.",
  risk: "Risque : ne portera pas seul·e les priorités du produit.",
  fit: 2,
  planB: true,
  roles: ["Business Analyst"],
  min: 3,
  count: [45, 380],
  alias: /business analyst|\bba\b|analyste metier/,
});

const headOfProduct = target({
  id: "head-of-product",
  title: "Head of Product",
  pitch: "Structure la démarche produit et la porte en direction.",
  risk: "Risque : profil senior, peut viser plus large.",
  fit: 3,
  roles: ["Head of Product"],
  min: 10,
  count: [5, 40],
  alias: /head of product|directeur produit|directrice produit|direct\w* produit/,
  card: ["10 ans et plus, dont la direction d’une équipe produit", "Fixer une vision produit et organiser l’équipe", "Recherche plus longue"],
});

/** « la vision du produit est-elle déjà claire ? » */
function visionQuestion(id: string): QuestionSpec<DecideEffect> {
  return {
    id,
    ask: "la vision du produit est-elle déjà claire ?",
    why: "Une vision à construire demande un profil qui la porte ; une vision claire, un profil qui la livre : cela change l’ordre.",
    answers: [
      {
        id: "clear",
        label: "Oui, il faut la livrer",
        match: new RegExp(`${NOT}.*(oui|claire|definie|livrer|roadmap|feuille de route|existe)`),
        effect: keep("Product Owner", "la vision existe, il faut surtout la livrer avec l’équipe.", {
          ops: [{ id: "product-owner", to: 1, fit: 4 }, { id: "head-of-product", fit: 2 }],
          lines: [line("vision", "Vision produit", "Déjà claire", "said")],
          can: "capables de livrer le produit",
        }),
      },
      {
        id: "toBuild",
        label: "Non, elle est à construire",
        match: /(non|a construire|floue|pas claire|a definir|pas encore|aucune|construire)/,
        effect: raise("product-manager", "Product Manager", 1, "la vision est à construire, il faudra la porter et la tester auprès des utilisateurs.", "vision à construire", {
          lines: [line("vision", "Vision produit", "À construire", "said")],
          can: "capables de construire la vision du produit",
        }),
      },
      unknownAnswer<DecideEffect>({
        reply: "D’accord, je garde cet ordre : il tient dans les deux cas. Je note de **vérifier avec le client si la vision du produit est claire**.",
        lines: [line("vision", "Vision produit", "Claire ou non : à vérifier", "unclear")],
        toClarify: "La clarté de la vision du produit",
      }),
    ],
    free: freeDecide("vision", "Vision produit", "capables de faire avancer le produit"),
  };
}

/** « l’équipe de développement est-elle en place ? » */
function devTeamQuestion(id: string): QuestionSpec<LastEffect> {
  return {
    id,
    ask: "l’équipe de développement est-elle en place ?",
    why: "C’est le dernier point qui change la recherche : sans équipe, la personne devra aussi la constituer.",
    line: line("equipeDev", "Équipe de développement", "En place ?", "asking"),
    answers: [
      {
        id: "yes",
        label: "Oui, elle est en place",
        match: new RegExp(`${NOT}.*(oui|en place|existe|deja|presente|constituee)`),
        effect: { ack: "C’est noté : **l’équipe de développement est en place**.", line: { value: "En place", provenance: "said" } },
      },
      {
        id: "no",
        label: "Non, elle est à monter",
        match: /(non|a monter|a constituer|pas encore|aucune|recrut|externe|prestataire)/,
        effect: {
          ack: "C’est noté : **l’équipe est à monter**. Avoir déjà travaillé avec une équipe naissante devient un point commun.",
          line: { value: "À monter", provenance: "said" },
          common: { point: { text: "A déjà lancé un produit avec une équipe naissante" }, at: "afterFirst" },
        },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **l’équipe de développement à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "L’équipe de développement en place",
      }),
    ],
    free: freeLast(),
  };
}

function productTrack(spec: { id: string; objet: string; for: string; first: string; task: string }): TrackSpec {
  return {
    id: spec.id,
    objet: (ctx) => `${spec.objet}${clientIn(ctx)}`,
    headline: () => `Faire avancer ${spec.for}`,
    summary: (ctx, decided) =>
      `${decided === "toBuild" ? "Construire la vision et faire avancer" : "Faire avancer"} ${spec.for}${clientOfPhrase(ctx)}, avec l’équipe de développement.`,
    why: () => "faire avancer un produit demande de savoir arbitrer les priorités, et de porter une vision quand elle manque.",
    targets: () => [productOwner(4), productManager(3), headOfProduct, businessAnalyst],
    experience: {
      min: 3,
      max: 12,
      note: "J’ai proposé 3 à 12 ans : 3 ans suffisent pour un·e Product Owner, le profil Head of Product en demande 10 (repère sur la barre).",
    },
    decide: () => visionQuestion(`product.${spec.id}.decide`),
    last: () => devTeamQuestion(`product.${spec.id}.last`),
    tasks: () => ["Tenir et prioriser le backlog avec l’équipe", spec.task, "Mesurer ce qui est livré et ajuster"],
    common: (ctx) => [{ text: spec.first }, ...sectorPoint(ctx), ...languagePoints(ctx), ...conditionsToClarify(ctx)],
    can: "capables de faire avancer le produit",
  };
}

export const product: DomainSpec = {
  id: "product",
  keywords: [
    [/\bpo\b|product owner|product manager|chef(?:fe)? de produit|head of product|\bproduit\b/, 2.5],
    [/backlog|roadmap|feuille de route|user stor|discovery|agile|scrum/, 1.5],
    [/utilisateurs|saas|plateforme|application|outil/, 0.5],
  ],
  name: (ctx) => (ctx.requested ? `Mission produit · ${ctx.requested.title}` : "Mission produit"),
  draftHeadline: (ctx) => `Faire avancer un produit${clientIn(ctx)}, encore à préciser`,
  mission: {
    ask: "Sur quel produit, et pour quels utilisateurs ?",
    pending: "Grand public, outil interne ou logiciel pour des entreprises ?",
    choices: [
      { label: "Un produit pour le grand public", match: /grand public|\bb2c\b|clients?|consommateurs|particuliers|application mobile|site/, track: "b2c" },
      { label: "Un outil métier interne", match: /intern|metier|collaborateurs|salaries|back[- ]?office|outil/, track: "interne" },
      { label: "Un logiciel vendu à des entreprises", match: /\bb2b\b|saas|logiciel|entreprises|editeur|abonnement/, track: "b2b" },
    ],
    fallback: "interne",
  },
  tracks: [
    productTrack({ id: "b2c", objet: "Faire avancer un produit grand public", for: "un produit grand public", first: "A déjà fait avancer un produit grand public", task: "Tester les nouveautés auprès des utilisateurs" }),
    productTrack({ id: "interne", objet: "Faire avancer un outil métier interne", for: "un outil métier interne", first: "A déjà travaillé sur un outil métier", task: "Recueillir les besoins des métiers et arbitrer" }),
    productTrack({ id: "b2b", objet: "Faire avancer un logiciel vendu à des entreprises", for: "un logiciel vendu à des entreprises", first: "A déjà travaillé sur un logiciel B2B", task: "Écouter les clients et arbitrer avec les équipes commerciales" }),
  ],
};
