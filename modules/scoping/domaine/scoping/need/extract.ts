// What the recruiter's words say, read with plain patterns (Speedway 01). Values are copied from
// the message wherever possible (REC-212): a clause as typed, only its first letter in capital.

import { cap, clean, joinFr, lowerFirst, norm, parseNumber } from "./text";

/** The title the recruiter asked for: « un PO » (phrase), « PO » (title, as typed). */
export interface Requested {
  phrase: string;
  title: string;
  /** Quoted in « Comment le besoin a évolué » when the phrase is not the recruiter's (a posting, a reused fiche). */
  quote?: string;
}

export interface ClientInfo {
  /** « Une banque », « Banque Saône », « Un groupe qui vient d’entrer en bourse ». */
  value: string;
  /** Inside a sentence: « une banque ». */
  inSentence: string;
  /** « d’une banque », « de Banque Saône ». */
  of: string;
  /** « banque », « assurance »… for « Secteur banque · apprécié ». */
  sector?: string;
}

export interface TeamInfo {
  /** Clause as said, capitalised: « Une équipe data de six personnes ». */
  value: string;
  size?: number;
  /** « data », « développement »… when said. */
  kind?: string;
  /** « L’équipe data est déjà là ». */
  present: boolean;
}

export interface MissingInfo {
  /** The recruiter's clause, as typed: « il manque quelqu’un pour piloter ». */
  clause: string;
  /** The line value: « Le pilotage ». */
  value: string;
}

export interface MarketInfo {
  /** « Allemagne ». */
  country: string;
  /** « allemand » (marché allemand). */
  adjective: string;
  /** Language of the market, when it is not French. */
  language?: string;
  /** « en Allemagne ». */
  in: string;
}

/** A condition of the mission, as said (« 6 mois », « Avant l’été », « 3 jours par semaine sur site, à Lyon »). */
export interface ConditionLine {
  key: "contrat" | "duree" | "demarrage" | "echeance" | "lieu" | "rythme" | "deplacements" | "budget" | "experience";
  label: string;
  value: string;
}

export interface Words {
  requested?: Requested;
  client?: ClientInfo;
  team?: TeamInfo;
  missing?: MissingInfo;
  /** Technologies named, in the order they were said. */
  tech: string[];
  /** Data platform named (Snowflake, Databricks…). */
  platform?: string;
  /** Cloud provider named (AWS, Azure, Google Cloud). */
  cloud?: string;
  onPrem: boolean;
  market?: MarketInfo;
  /** « Anglais courant », « Allemand indispensable ». */
  languages: string[];
  conditions: ConditionLine[];
  /** Years of experience said (« 8 à 12 ans », « 5 ans minimum »). */
  years?: { min: number; max: number };
}

// ---------- Requested title ----------

const ART = "(un·e|un\\.e|un\\(e\\)|une·un|une|un|quelqu['’]un)";
const STOP =
  "(?=\\s+(?:pour|afin|qui|avec|chez|sur|dans|capable|bas[ée]e?|à|en|de\\s+\\d|d['’]ici|avant|dès|ayant|maîtrisant)(?:\\s|$)|\\s*[,.;:!?()\\n]|$)";
const REQUEST_PATTERNS = [
  new RegExp(
    `(?:cherche|recherche|recrute|recrutons|cherchons|recherchons|voudrais|voudrait|aimerais|souhaite|souhaitons|veut|veulent)\\s+(?:à\\s+recruter\\s+)?${ART}\\s+([^,.;:!?()\\n]+?)${STOP}`,
    "iu",
  ),
  new RegExp(`(?:il\\s+(?:me|nous|leur|lui)\\s+faut|besoin\\s+d['’])\\s*${ART}\\s*([^,.;:!?()\\n]*?)${STOP}`, "iu"),
  new RegExp(`^\\s*${ART}\\s+([^,.;:!?()\\n]+?)${STOP}`, "iu"),
];

/**
 * « un PO » in « Je cherche un PO pour… ». A message that only starts with an article (« Un·e DAF
 * pour… ») names a title when it opens the conversation; later, « Une plateforme de données » is an
 * answer, not a title.
 */
export function requestedOf(text: string, opening = true): Requested | undefined {
  for (const re of opening ? REQUEST_PATTERNS : REQUEST_PATTERNS.slice(0, 2)) {
    const m = text.match(re);
    if (!m) continue;
    const article = m[1].toLocaleLowerCase("fr");
    const title = clean(m[2] ?? "").replace(/\s+de\s+\d+\s+(?:mois|ans?|semaines?)$/iu, "");
    if (!title || /^quelqu/.test(norm(article)) || title.split(" ").length > 6) return undefined;
    return { phrase: `${article} ${title}`, title };
  }
  return undefined;
}

// ---------- Client ----------

const CLIENT_KINDS =
  "banque|néobanque|fintech|assurance|assureur|mutuelle|start-?up|scale-?up|pme|eti|groupe|industriel|retailer|distributeur|enseigne|énergéticien|opérateur|éditeur|laboratoire|collectivité|hôpital|clinique|ministère|administration|cabinet|association|université|entreprise|société|marque|constructeur|équipementier|transporteur|logisticien|e-commerçant|acteur";

const SECTORS: [RegExp, string][] = [
  [/banque|bancaire|neobanque|fintech|credit/, "banque"],
  [/assur|mutuelle|prevoyance/, "assurance"],
  [/industri|usine|constructeur|equipementier|manufactur/, "industrie"],
  [/retail|distribut|enseigne|e-commer|magasin/, "distribution"],
  [/energ/, "énergie"],
  [/laboratoire|pharma|hopital|clinique|sante/, "santé"],
  [/collectivite|ministere|administration|public/, "secteur public"],
  [/transport|logisti/, "transport et logistique"],
  [/telecom|operateur/, "télécoms"],
];

function sectorOf(s: string): string | undefined {
  const n = norm(s);
  return SECTORS.find(([re]) => re.test(n))?.[1];
}

function ofPhrase(inSentence: string): string {
  if (/^une?\s/i.test(inSentence)) return `d’${inSentence}`;
  if (/^les?\s/i.test(inSentence)) return inSentence.replace(/^le\s/i, "du ").replace(/^les\s/i, "des ");
  return /^[aeiouyàâéèêîôûœh]/i.test(inSentence) ? `d’${inSentence}` : `de ${inSentence}`;
}

export function client(phrase: string): ClientInfo {
  const value = cap(clean(phrase));
  const inSentence = lowerFirst(value);
  return { value, inSentence, of: ofPhrase(inSentence), sector: sectorOf(value) };
}

/** Where a client phrase ends: « d’une banque vers le cloud » is « une banque ». */
const CLIENT_STOP = "vers|à|pour|sur|avec|dans|chez|afin|depuis|bas[ée]e?";

export function clientOf(text: string): ClientInfo | undefined {
  // A labelled line of a posting: « Client : une mutuelle de santé, Niort ».
  const labelled = text.match(/^[ \t]*(?:client|entreprise|soci[ée]t[ée])\s*:\s*([^,;.\n]*\p{L}[^,;.\n]*)/imu);
  if (labelled) return client(labelled[1]);
  const named = text.match(/(?:chez\s+)?(?:un|une|notre|leur|le|la)\s+client(?:e)?\s*,\s*((?:un|une)\s+[^,.;!?\n]+?)(?=\s*[,.;!?\n]|$)/iu);
  if (named) return client(named[1]);
  const kind = text.match(
    new RegExp(
      `(?:(?:pour|chez|dans|accompagner|aider|assister|conseiller)\\s+|auprès\\s+d['’]\\s*)((?:un|une)\\s+(?:${CLIENT_KINDS})(?:\\s+(?!pour\\s|qui\\s+(?:cherche|veut|souhaite)|avec\\s|sur\\s|à\\s|afin\\s|en\\s)[^,.;!?\\n]*?)?)(?=\\s*[,.;!?\\n]|\\s+(?:pour|qui\\s+(?:cherche|veut|souhaite)|avec|sur|à|afin|en)\\s|$)`,
      "iu",
    ),
  );
  if (kind) return client(kind[1]);
  const of = text.match(
    new RegExp(
      `d['’]((?:un|une)\\s+(?:groupe|entreprise|société|pme|eti|start-?up|scale-?up|banque|assureur|mutuelle|industriel|éditeur|enseigne|distributeur)(?:\\s+(?!(?:${CLIENT_STOP})\\s)[^,.;!?\\n]*?)?)(?=\\s*[,.;!?\\n]|\\s+(?:${CLIENT_STOP})\\s|$)`,
      "iu",
    ),
  );
  if (of) return client(of[1]);
  const proper = text.match(/chez\s+((?:[A-ZÀ-Ý][\p{L}’'-]+)(?:\s+(?:de\s+la\s+|du\s+|des\s+|de\s+|d’)?[A-ZÀ-Ý][\p{L}’'-]+){0,3})/u);
  if (proper && !/^(AWS|Azure|Google|Microsoft|SAP)$/.test(proper[1])) return client(proper[1]);
  return undefined;
}

// ---------- Team, what is missing ----------

const SIZE = "(\\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente)";
const PEOPLE =
  "(?:personnes|développeur[·.]?s?e?s?|développeuses|devs?|consultant[·.]?e?s?|data engineers?|data analysts?|ingénieur[·.]?e?s?|analystes|contrôleur[·.]?s?e?s?|comptables|commerciaux|commercial[·.]?e?s|collaborat\\p{L}+|salarié[·.]?e?s|recruteur[·.]?s?e?s?|chargé[·.]?e?s de recrutement)";
const TEAM_KIND =
  "data|bi|de data|de développement|de dev|dev|mobile|finance|financière|comptable|produit|commerciale|rh|infra(?:structure)?|cloud|devops|technique|projet|métier|support|digitale?|web|consolidation";

export function teamOf(text: string): TeamInfo | undefined {
  const sized = text.match(
    new RegExp(`((?:une|l['’]|leur|notre|son|sa|cette)\\s*[ée]quipe(?:\\s+(${TEAM_KIND}))?\\s+(?:de|d['’])\\s*${SIZE}\\s+${PEOPLE})`, "iu"),
  );
  if (sized) return { value: cap(clean(sized[1])), size: parseNumber(sized[3]), kind: sized[2]?.toLocaleLowerCase("fr"), present: true };
  const present = text.match(
    new RegExp(`((?:l['’]|leur|notre|son|sa)\\s*[ée]quipe(?:\\s+(${TEAM_KIND}))?\\s+(?:est\\s+)?(?:d[ée]j[àa]\\s+)?(?:là|en place|présente|constituée|existe))`, "iu"),
  );
  if (present) return { value: cap(clean(present[1])), kind: present[2]?.toLocaleLowerCase("fr"), present: true };
  const people = text.match(new RegExp(`(${SIZE}\\s+${PEOPLE}(?:\\s+(?:en place|internes?|déjà là|déjà présent[·.]?e?s))?)`, "iu"));
  if (people) return { value: cap(clean(people[1])), size: parseNumber(people[2]), present: true };
  return undefined;
}

export function missingOf(text: string): MissingInfo | undefined {
  const m = text.match(/(il\s+(?:nous\s+|leur\s+|lui\s+|me\s+)?manque\s+([^.;!?\n]+))/iu) ?? text.match(/((?:qui|elle|il)\s+manque\s+(?:de\s+|d['’])\s*([^,.;!?\n]+))/iu);
  if (!m) return undefined;
  const clause = clean(m[1]);
  const what = norm(m[2]);
  const value = /pilot/.test(what)
    ? "Le pilotage"
    : /\bcap\b|vision|direction|feuille de route|priorit/.test(what)
      ? "Un cap"
      : /bras|renfort|capacit|monde/.test(what)
        ? "Des bras pour livrer"
        : /architect/.test(what)
          ? "Un architecte"
          : cap(clean(m[2]).replace(/^(?:de|d['’])\s*/iu, ""));
  return { clause, value };
}

// ---------- Technologies ----------

const TECH: [string, RegExp][] = [
  ["Snowflake", /snowflake/i],
  ["Databricks", /databricks/i],
  ["BigQuery", /big ?query/i],
  ["Redshift", /redshift/i],
  ["Microsoft Fabric", /\bfabric\b/i],
  ["AWS", /\baws\b|amazon web services/i],
  ["Azure", /\bazure\b/i],
  ["Google Cloud", /\bgcp\b|google cloud/i],
  ["Kubernetes", /kubernetes|\bk8s\b/i],
  ["Terraform", /terraform/i],
  ["dbt", /\bdbt\b/i],
  ["Spark", /\bspark\b/i],
  ["Kafka", /kafka/i],
  ["Airflow", /airflow/i],
  ["Power BI", /power ?bi/i],
  ["Looker", /looker/i],
  ["Qlik", /\bqlik/i],
  ["SAP S/4HANA", /s\/?4 ?hana/i],
  ["SAP", /\bsap\b(?!\s*s\/?4)/i],
  ["Salesforce", /salesforce/i],
  ["HubSpot", /hubspot/i],
  ["Flutter", /flutter/i],
  ["React Native", /react[- ]?native/i],
  ["React", /\breact\b(?![- ]?native)/i],
  ["Swift", /\bswift\b/i],
  ["Kotlin", /kotlin/i],
  ["Java", /\bjava\b(?!script)/i],
  [".NET", /\.net\b|dotnet/i],
  ["Python", /python/i],
  ["TypeScript", /typescript/i],
  ["Tagetik", /tagetik/i],
  ["OneStream", /onestream/i],
  ["Anaplan", /anaplan/i],
  ["IFRS", /\bifrs\b/i],
  ["Kyriba", /kyriba/i],
];

export const DATA_PLATFORMS = ["Snowflake", "Databricks", "BigQuery", "Redshift", "Microsoft Fabric"];
export const CLOUDS = ["AWS", "Azure", "Google Cloud"];

export function techOf(text: string): string[] {
  return TECH.map(([name, re]) => ({ name, at: text.search(re) }))
    .filter((t) => t.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((t) => t.name);
}

// ---------- Market (sales) ----------

const MARKETS: [RegExp, MarketInfo][] = [
  [/march[ée]s?\s+(?:allemand|germanophone)|allemagne|\bdach\b/i, { country: "Allemagne", adjective: "allemand", language: "allemand", in: "en Allemagne" }],
  [/march[ée]s?\s+espagnol|espagne/i, { country: "Espagne", adjective: "espagnol", language: "espagnol", in: "en Espagne" }],
  [/march[ée]s?\s+italien|italie/i, { country: "Italie", adjective: "italien", language: "italien", in: "en Italie" }],
  [/march[ée]s?\s+(?:britannique|anglais)|royaume-uni|angleterre/i, { country: "Royaume-Uni", adjective: "britannique", language: "anglais", in: "au Royaume-Uni" }],
  [/march[ée]s?\s+(?:nord-)?am[ée]ricain|[ée]tats-unis/i, { country: "États-Unis", adjective: "américain", language: "anglais", in: "aux États-Unis" }],
  [/march[ée]s?\s+belge|belgique/i, { country: "Belgique", adjective: "belge", in: "en Belgique" }],
  [/march[ée]s?\s+suisse|\bsuisse\b/i, { country: "Suisse", adjective: "suisse", in: "en Suisse" }],
  [/march[ée]s?\s+n[ée]erlandais|pays-bas|hollande/i, { country: "Pays-Bas", adjective: "néerlandais", language: "néerlandais", in: "aux Pays-Bas" }],
  [/march[ée]s?\s+(?:nordique|scandinave)|pays nordiques|scandinavie/i, { country: "pays nordiques", adjective: "nordique", language: "anglais", in: "dans les pays nordiques" }],
  [/benelux/i, { country: "Benelux", adjective: "du Benelux", in: "au Benelux" }],
];

export function marketOf(text: string): MarketInfo | undefined {
  return MARKETS.find(([re]) => re.test(text))?.[1];
}

// ---------- Languages ----------

const LANGUAGE_NAMES = "anglais|allemand|espagnol|italien|n[ée]erlandais|portugais|chinois|arabe|japonais";
/** « germanophone » says the language as well. */
const SPEAKERS: [RegExp, string][] = [
  [/\banglophone\b/iu, "Anglais"],
  [/\bgermanophone\b/iu, "Allemand"],
  [/\bhispanophone\b/iu, "Espagnol"],
  [/\bitalophone\b/iu, "Italien"],
  [/\bn[ée]erlandophone\b/iu, "Néerlandais"],
  [/\blusophone\b/iu, "Portugais"],
];

export function languagesOf(text: string): string[] {
  const out: string[] = [];
  const re = new RegExp(
    `\\b(${LANGUAGE_NAMES})\\s+(courant|bilingue|professionnel|technique|natif|lu,? [ée]crit(?:,? parl[ée])?|indispensable|obligatoire|exig[ée]|appr[ée]ci[ée]|op[ée]rationnel)`,
    "giu",
  );
  for (const m of text.matchAll(re)) {
    const value = cap(clean(m[0]));
    if (!out.some((v) => norm(v) === norm(value))) out.push(value);
  }
  // « parler allemand », « maîtriser l’anglais », « germanophone »: the language, without a level.
  const language = (value: string) => norm(value).split(" ")[0];
  const add = (value: string) => {
    if (!out.some((v) => language(v) === language(value))) out.push(value);
  };
  const spoken = new RegExp(
    `\\b(?:parler|parle|parlant|ma[iî]triser|ma[iî]trise|ma[iî]trisant|pratiquer|pratique|bilingue)\\s+(?:couramment\\s+)?(?:l['’]\\s*|le\\s+)?(${LANGUAGE_NAMES})\\b`,
    "giu",
  );
  for (const m of text.matchAll(spoken)) add(cap(m[1].toLocaleLowerCase("fr")));
  for (const [speaks, value] of SPEAKERS) if (speaks.test(text)) add(value);
  return out;
}

/**
 * The languages line once the recruiter has said more (« il faudra aussi parler allemand »):
 * « Anglais professionnel » and « Allemand » give « Anglais professionnel et allemand »; a language
 * said again replaces its former level. Each part stays as the recruiter typed it (REC-212).
 */
export function mergeLanguages(before: string | undefined, said: string[]): string {
  const language = (value: string) => norm(value).split(" ")[0];
  const startsWithLanguage = new RegExp(`^(?:${LANGUAGE_NAMES})\\b`, "iu");
  const parts = before ? before.split(/\s*,\s*|\s+et\s+/u).map((p) => p.trim()) : [];
  const old = parts.length && parts.every((p) => startsWithLanguage.test(p)) ? parts : before ? [before] : [];
  const all = [...old.filter((p) => !said.some((s) => language(s) === language(p))), ...said];
  return cap(joinFr(all.map((v, i) => (i ? lowerFirst(v) : v))));
}

// ---------- Conditions ----------

const MONTHS = "janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre";
const CITIES =
  "Paris|La Défense|Lyon|Villeurbanne|Marseille|Aix-en-Provence|Toulouse|Nice|Sophia Antipolis|Nantes|Strasbourg|Montpellier|Bordeaux|Mérignac|Lille|Rennes|Reims|Grenoble|Dijon|Angers|Nîmes|Clermont-Ferrand|Saint-Étienne|Annecy|Chambéry|Genève|Lausanne|Bruxelles|Luxembourg|Rouen|Tours|Orléans|Metz|Nancy|Caen|Brest|Le Mans|Limoges|Poitiers|Pau|Bayonne|Mulhouse|Toulon|Perpignan|Amiens|Besançon|Valence|Niort|La Rochelle|Vannes|Saint-Nazaire|Berlin|Munich|Francfort|Hambourg|Düsseldorf|Cologne|Stuttgart|Londres|Madrid|Barcelone|Milan|Amsterdam|Zurich|Île-de-France|région parisienne|région lyonnaise";

function condition(key: ConditionLine["key"], label: string, value: string): ConditionLine {
  return { key, label, value: cap(clean(value)) };
}

export function conditionsOf(text: string): ConditionLine[] {
  const out: ConditionLine[] = [];
  const contract = text.match(/\b(CDI|CDD(?:\s+de\s+\d+\s+mois)?|freelance|free-lance|indépendant|portage salarial|intérim|alternance|stage|régie)\b/iu);
  if (contract) out.push(condition("contrat", "Contrat", /^cd[id]/i.test(contract[1]) ? contract[1].toUpperCase() : contract[1]));

  const duration =
    text.match(
      /(?:de|pour|sur|pendant|durée\s*:?)\s+((?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|dix-huit)\s+(?:mois|ans?|semaines?)(?!\s*d['’]exp)(?:\s*,?\s*(?:renouvelables?|minimum|au moins|environ|ferme))?)/iu,
    ) ??
    // « …, 9 mois à Lyon »: months or weeks need no preposition (years would be experience).
    text.match(/(?:^|[\s,;(])((?:\d+|six|neuf|douze|dix-huit)\s+(?:mois|semaines)(?:\s*,?\s*(?:renouvelables?|minimum|au moins|environ|ferme))?)(?=[\s,.;)!?]|$)/iu);
  if (duration) out.push(condition("duree", "Durée", duration[1]));

  const deadline =
    text.match(
      new RegExp(`((?:avant|d['’]ici|au plus tard)\\s+(?:l['’]été|l['’]hiver|le printemps|l['’]automne|la rentrée|noël|la fin de l['’]année|fin \\d{4}|(?:le\\s+)?(?:début|fin|mi-)?\\s*(?:${MONTHS})(?:\\s+\\d{4})?|\\d{4}))`, "iu"),
    ) ??
    // « fin mars au plus tard »: the date first.
    text.match(new RegExp(`((?:(?:début|fin|mi-)\\s*)?(?:${MONTHS})(?:\\s+\\d{4})?\\s+au plus tard)`, "iu"));
  if (deadline) out.push(condition("echeance", "Échéance", deadline[1]));

  const start = text.match(
    new RegExp(`((?:dès|à partir d[eu]|démarrage|prise de poste)\\s*:?\\s*(?:que possible|maintenant|demain|la rentrée|(?:le\\s+)?(?:début|fin|mi-)?\\s*(?:${MONTHS})(?:\\s+\\d{4})?)|(?:début|courant|mi-)\\s*(?:${MONTHS})(?:\\s+\\d{4})?|au plus vite|asap)`, "iu"),
  );
  if (start && !(deadline && deadline[1].includes(start[1])))
    out.push(condition("demarrage", "Démarrage", start[1].replace(/^(?:démarrage|prise de poste)\s*:?\s*/iu, "")));

  // « des déplacements à Genève une fois par mois »: travel, not the place of work
  // (« Déplacements · À Genève une fois par mois »: the label is not repeated in the value).
  const travel = text.match(
    new RegExp(`(?:des\\s+)?(?:d[ée]placements?|voyages?)\\s+((?:(?:r[ée]guliers|fr[ée]quents|ponctuels|à prévoir)\\s+)?(?:à|a|en|sur|vers)\\s+(?:${CITIES})(?![\\p{L}-])[^,.;!?()\\n]*)`, "iu"),
  );
  if (travel) out.push(condition("deplacements", "Déplacements", travel[1]));
  const city = cityIn(travel ? text.replace(travel[0], " ") : text);
  const rhythm = text.match(
    /((?:\d|un|deux|trois|quatre|cinq)\s+jours?\s+(?:par\s+semaine\s+)?(?:sur site|en présentiel|au bureau|chez le client|sur place)|(?:full|100\s*%)\s*(?:remote|télétravail)|télétravail\s+(?:partiel|possible|complet|total|\d+\s*jours?[^,.;\n]*))/iu,
  );
  if (rhythm) out.push(condition("rythme", "Rythme", city ? `${clean(rhythm[1])}, à ${city}` : rhythm[1]));
  else if (city) out.push(condition("lieu", "Lieu", city));

  const budget = text.match(
    /((?:entre\s+)?\d[\d   ]{1,6}(?:\s*(?:à|-|et)\s*\d[\d   ]{1,6})?\s*(?:€|euros?|k€|k\b|K€)(?:\s*(?:par jour|\/\s*j(?:our)?|HT|bruts?|annuels?|par an|\/\s*an))*|(?:tjm|taux journalier)\s*(?:de|:)?\s*\d[\d   ]*\s*€?)/iu,
  );
  if (budget) out.push(condition("budget", "Budget", budget[1]));

  const years = yearsOf(text);
  if (years) out.push(condition("experience", "Expérience", years.said));
  return out;
}

/**
 * The place of work said: « à Lyon », « basée à Nantes », or a labelled line of a posting
 * (« Localisation : Rennes », « Client : une mutuelle de santé, Niort »), as written.
 */
export function cityIn(text: string): string | undefined {
  const said = text.match(new RegExp(`(?:à|a|sur|basé·?e?\\s+à|basée?\\s+à|en|depuis|près de)\\s+(${CITIES})(?![\\p{L}-])`, "iu"));
  if (said) return said[1];
  const labelled = text.match(/^[ \t]*(?:lieu(?:\s+de\s+travail)?|localisation|ville)\s*:\s*([^\n]*\p{L}[^\n]*?)\s*\.?\s*$/imu);
  if (labelled) return clean(labelled[1]);
  const ofClient = text.match(new RegExp(`^[ \\t]*(?:client|entreprise)\\s*:[^\\n]*?,\\s*(${CITIES})\\s*\\.?\\s*$`, "imu"));
  return ofClient?.[1];
}

export function yearsOf(text: string): { min: number; max: number; said: string } | undefined {
  const range = text.match(/((\d{1,2})\s*(?:à|-|et)\s*(\d{1,2})\s*ans(?:\s+d['’]exp\p{L}*)?)/iu);
  if (range) return { min: Number(range[2]), max: Math.min(20, Number(range[3])), said: range[1] };
  const min =
    text.match(/((?:au moins|minimum|plus de)\s+(\d{1,2})\s*ans(?:\s+d['’]exp\p{L}*)?)/iu) ?? text.match(/((\d{1,2})\s*ans\s*(?:minimum|au moins|et plus|d['’]exp\p{L}*(?:\s+minimum)?))/iu);
  if (min) return { min: Number(min[2]), max: 20, said: min[1] };
  return undefined;
}

// ---------- Everything said ----------

/** What one message says (`opening`: the first message of the conversation). */
export function wordsOf(text: string, opening = true): Words {
  const tech = techOf(text);
  const years = yearsOf(text);
  return {
    requested: requestedOf(text, opening),
    client: clientOf(text),
    team: teamOf(text),
    missing: missingOf(text),
    tech,
    platform: tech.find((t) => DATA_PLATFORMS.includes(t)),
    cloud: tech.find((t) => CLOUDS.includes(t)),
    onPrem: /on[- ]?prem/i.test(text),
    market: marketOf(text),
    languages: languagesOf(text),
    conditions: conditionsOf(text),
    years: years ? { min: years.min, max: years.max } : undefined,
  };
}

/**
 * What the whole conversation says, the oldest message first: the first description gives the
 * requested title; a later message completes or corrects the rest (the latest value wins).
 */
export function mergeWords(texts: string[]): Words {
  const all = texts.map((t, i) => wordsOf(t, i === 0));
  function latest<T>(pick: (w: Words) => T | undefined): T | undefined {
    for (let i = all.length - 1; i >= 0; i--) {
      const v = pick(all[i]);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  const tech = [...new Set(all.flatMap((w) => w.tech))];
  const conditions = new Map<string, ConditionLine>();
  for (const w of all) for (const c of w.conditions) conditions.set(c.key, c);
  return {
    requested: all.find((w) => w.requested)?.requested,
    client: latest((w) => w.client),
    team: latest((w) => w.team),
    missing: latest((w) => w.missing),
    tech,
    platform: latest((w) => w.platform),
    cloud: latest((w) => w.cloud),
    onPrem: all.some((w) => w.onPrem),
    market: latest((w) => w.market),
    languages: [...new Set(all.flatMap((w) => w.languages))],
    conditions: [...conditions.values()],
    years: latest((w) => w.years),
  };
}
