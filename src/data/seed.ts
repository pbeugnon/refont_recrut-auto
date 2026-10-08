import { makeCandidates } from "../lib/candidates";
import { composeDraft, draftText, newDraft } from "../lib/drafts";
import { readReply } from "../lib/replies";
import type { Campaign, Candidate, Intent } from "./types";
import { CURRENT_USER } from "./user";

export { CURRENT_USER };

// Demo data. One coherent story across the screens (today = the day the demo runs):
// - Responsable data: the campaign of the mockups. Sarah has her first interview today,
//   Karim has not chosen a slot yet, Inès Benali just answered, Hugo is set aside…
// - Directeur·rice financier: Inès Okafor in interview 2, Élise Moreau signing her contract.
// - Contrôleur·se de gestion: two offers, one being written, one waiting for validation.

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** Today (or another day) at a given time. */
export function dayAt(offsetDays: number, hour: number, minute = 0): number {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

type Base = Pick<Candidate, "name" | "role" | "company" | "location" | "years" | "why" | "match">;

function cand(id: string, base: Base, extra: Partial<Candidate> = {}): Candidate {
  return { id, status: "to_approach", ...base, ...extra };
}

function send(c: Candidate, campaign: Campaign, sentAt: number): Candidate {
  return { ...c, status: "sent", conversation: { sentAt, sentText: draftText(composeDraft(c, campaign)) } };
}

function reply(c: Candidate, text: string, intent: Intent, at: number, read = true): Candidate {
  const { reading, score } = readReply(c, text, intent);
  return { ...c, status: "replied", score, conversation: { ...c.conversation!, reply: { at, text }, reading, replyRead: read } };
}

function withDraft(c: Candidate, campaign: Campaign): Candidate {
  return { ...c, status: "draft_ready", draft: newDraft(c, campaign) };
}

function campaignBase(partial: Partial<Campaign> & Pick<Campaign, "id" | "fields">): Campaign {
  return {
    status: "active",
    additions: [],
    freshKeys: [],
    extractingKeys: [],
    messages: [],
    createdAt: Date.now(),
    candidates: [],
    versions: [],
    ...partial,
  };
}

const me = CURRENT_USER.firstName;

// ---------- Responsable data ----------
function responsableData(): Campaign {
  const launchedAt = dayAt(-2, 7, 59);
  const c = campaignBase({
    id: "responsable-data",
    title: "Responsable data",
    fields: {
      seniority: "8 à 12 ans d’expé",
      location: "Lyon",
      skills: "Python et SQL indispensables, dbt c’est un plus",
      languages: "Anglais courant",
      excludedCompanies: "Capgemini ni Sopra Steria",
      sectors: "banque",
    },
    createdAt: launchedAt - 20 * MIN,
    launchedAt,
    eligible: 412,
  });

  const lea = cand("rd-lea", { name: "Léa Fontaine", role: "Head of Data", company: "Banque Saône", location: "Lyon", years: 11, why: "Python, SQL et dbt en production ; anglais courant", match: 98 });
  const mathieu = withDraft(cand("rd-mathieu", { name: "Mathieu Garnier", role: "Lead Data Engineer", company: "Crédit des Alpes", location: "Lyon", years: 9, why: "Pilote une équipe de six, stack dbt", match: 97 }), c);
  const sarah = reply(
    send(cand("rd-sarah", { name: "Sarah Morel", role: "Data Lead", company: "Néobanque Ilot", location: "Lyon", years: 8, why: "Secteur bancaire, SQL avancé, anglais courant", match: 97 }), c, dayAt(-3, 9, 12)),
    `Bonjour ${me}, merci pour votre message. Avec plaisir, le sujet m’intéresse. Je suis disponible jeudi après-midi ou vendredi matin.`,
    "interested",
    dayAt(-2, 10, 41),
  );
  const inesB = reply(
    send(cand("rd-ines", { name: "Inès Benali", role: "Data Manager", company: "Fintech Arpège", location: "Villeurbanne", years: 10, why: "Python et SQL, a monté la plateforme data", match: 96 }), c, Date.now() - 2 * DAY),
    `Bonjour ${me}, merci pour votre message. Avec plaisir, le sujet m’intéresse. Je suis disponible mardi en fin de journée.`,
    "interested",
    Date.now() - 2 * HOUR,
    false,
  );
  const thomas = cand("rd-thomas", { name: "Thomas Lefèvre", role: "Responsable BI", company: "Assurances Lumière", location: "Lyon", years: 12, why: "Python, SQL ; anglais professionnel", match: 96 });
  const julien = cand("rd-julien", { name: "Julien Perrin", role: "Analytics Manager", company: "Banque Saône", location: "Écully", years: 9, why: "SQL avancé, dbt ; équipe de quatre", match: 95 });
  const chloe = cand("rd-chloe", { name: "Chloé Dubreuil", role: "Head of Analytics", company: "Crédit des Alpes", location: undefined, years: 11, why: "Python, SQL ; localisation non renseignée sur le profil", match: 95 });
  const karim = reply(
    send(cand("rd-karim", { name: "Karim Aït-Saïd", role: "Data Platform Lead", company: "Crédit des Alpes", location: "Lyon", years: 10, why: "Databricks en production, Python et SQL", match: 99 }), c, Date.now() - 4 * DAY),
    `Bonjour ${me}, merci pour votre message. Avec plaisir, le sujet m’intéresse. Je suis disponible vendredi matin ou lundi.`,
    "interested",
    Date.now() - 3 * DAY,
  );
  // Interested but not before the end of a project: very good profile (A), as in the mockup.
  const hugoReply = reply(
    send(cand("rd-hugo", { name: "Hugo Martin", role: "Lead Data Engineer", company: "Mutuelle du Rhône", location: "Lyon", years: 8, why: "SQL avancé, Python ; secteur assurance", match: 96 }), c, dayAt(-93, 9)),
    "Bonjour, merci pour votre message. Le poste m’intéresse, mais pas avant la fin de mon projet, d’ici trois mois.",
    "later",
    dayAt(-92, 18),
  );
  const hugo: Candidate = { ...hugoReply, score: "A" };
  const nadia = send(cand("rd-nadia", { name: "Nadia Haddad", role: "Data Manager", company: "Banque Saône", location: "Lyon", years: 10, why: "Python et SQL ; anglais courant", match: 96 }), c, Date.now() - 3 * DAY - 2 * HOUR);
  const antoine = reply(
    send(cand("rd-antoine", { name: "Antoine Roux", role: "Head of BI", company: "Crédit des Alpes", location: "Villeurbanne", years: 12, why: "SQL, dbt ; équipe de cinq", match: 95 }), c, Date.now() - 4 * DAY),
    "Merci de penser à moi. Relancez-moi en début d’année, ce sera plus simple.",
    "later",
    Date.now() - 3 * DAY,
  );
  const claireV = send(cand("rd-claire", { name: "Claire Vidal", role: "Analytics Engineering Lead", company: "Néobanque Ilot", location: "Lyon", years: 8, why: "dbt et SQL en production", match: 95 }), c, Date.now() - 4 * DAY - HOUR);
  const yanis = reply(
    send(cand("rd-yanis", { name: "Yanis Chérif", role: "Data Platform Lead", company: "Fintech Arpège", location: "Lyon", years: 9, why: "Python, SQL ; plateforme data", match: 96 }), c, Date.now() - 5 * DAY),
    `Bonjour ${me}, avec plaisir. Je suis disponible lundi matin.`,
    "interested",
    Date.now() - 4 * DAY,
  );
  const emma = reply(
    send(cand("rd-emma", { name: "Emma Lambert", role: "Lead Data Engineer", company: "Assurances Lumière", location: "Caluire", years: 11, why: "Python, SQL et dbt", match: 95 }), c, Date.now() - 6 * DAY),
    "Merci, mais pas cette année : je viens de lancer un gros chantier.",
    "later",
    Date.now() - 5 * DAY,
  );

  const named = [lea, mathieu, sarah, inesB, thomas, julien, chloe, karim, hugo, nadia, antoine, claireV, yanis, emma];
  const taken = [...named.map((x) => x.name), "Camille Roussel", "Nicolas Bertin"];
  const others = makeCandidates("rd-gen", 10, { location: "Lyon", skills: c.fields.skills, sectors: "bancaire", seniority: c.fields.seniority }, taken).map((x, k) => {
    const y = { ...x, match: Math.min(x.match, 96) };
    return k < 4 ? withDraft(y, c) : y;
  });
  const removed = [
    cand("rd-camille", { name: "Camille Roussel", role: "Head of BI", company: "Assurances Lumière", location: "Lyon", years: 10, why: "SQL, Power BI ; secteur assurance", match: 96 }, { removedAt: Date.now() - 2 * DAY }),
    cand("rd-nicolas", { name: "Nicolas Bertin", role: "Data Engineering Manager", company: "Banque Saône", location: "Villeurbanne", years: 9, why: "Python, Spark ; équipe de six", match: 97 }, { removedAt: Date.now() - DAY }),
  ];

  c.candidates = [...named, ...others, ...removed];
  c.versions = [{ n: 1, at: launchedAt, origin: "launch", changes: [], filled: 6, aPlayers: 24, eligible: 412 }];
  return c;
}

// ---------- Directeur·rice financier ----------
function directeurFinancier(): Campaign {
  const launchedAt = dayAt(-20, 10);
  const c = campaignBase({
    id: "directeur-financier",
    title: "Directeur·rice financier",
    fields: { seniority: "15 ans et plus", location: "Paris", skills: "consolidation IFRS", languages: "anglais courant", companyTypes: "groupe coté" },
    createdAt: launchedAt - 30 * MIN,
    launchedAt,
    eligible: 286,
  });
  const ok = (name: string) => `Bonjour ${me}, merci pour votre message. Avec plaisir, le sujet m’intéresse. ${name}`;
  const okafor = reply(
    send(cand("df-okafor", { name: "Inès Okafor", role: "Directrice administrative et financière", company: "Groupe Hexa", location: "Paris", years: 18, why: "Consolidation IFRS, groupe coté ; anglais courant", match: 98 }), c, Date.now() - 16 * DAY),
    ok("Je suis disponible la semaine prochaine."),
    "interested",
    Date.now() - 15 * DAY,
  );
  const elise = reply(
    send(cand("df-elise", { name: "Élise Moreau", role: "DAF groupe", company: "Lyonnaise de Services", location: "Paris", years: 17, why: "Consolidation IFRS ; pilotage de la clôture", match: 97 }), c, Date.now() - 19 * DAY),
    ok("Je suis disponible jeudi."),
    "interested",
    Date.now() - 18 * DAY,
  );
  const paul = reply(
    send(cand("df-paul", { name: "Paul Vasseur", role: "Head of Finance", company: "Transports Confluence", location: "Paris", years: 16, why: "Consolidation IFRS, anglais courant", match: 96 }), c, Date.now() - 17 * DAY),
    ok("Je suis disponible lundi."),
    "interested",
    Date.now() - 16 * DAY,
  );
  const lucie = reply(
    send(cand("df-lucie", { name: "Lucie Fabre", role: "Group Controller", company: "Groupe Hexa", location: "Paris", years: 15, why: "Consolidation IFRS ; reporting groupe", match: 96 }), c, Date.now() - 14 * DAY),
    "Merci pour votre message. Je suis en congé parental jusqu’en janvier : revenons-en à ce moment-là.",
    "later",
    Date.now() - 13 * DAY,
  );
  const samir = reply(
    send(cand("df-samir", { name: "Samir Haddad", role: "Head of Consolidation", company: "Atelier Numérique", location: "Paris", years: 15, why: "Consolidation IFRS, normes US GAAP", match: 95 }), c, Date.now() - 12 * DAY),
    "Le poste m’intéresse, mais mon bonus est versé en janvier. Recontactez-moi en février ?",
    "later",
    Date.now() - 11 * DAY,
  );
  const named = [okafor, elise, paul, lucie, samir];
  const ctx = {
    location: "Paris",
    skills: "consolidation IFRS",
    sectors: "industrie",
    seniority: "15 à 22 ans",
    roles: ["DAF groupe", "Head of Finance", "Group Controller", "Responsable de la consolidation"],
    companies: ["Groupe Hexa", "Lyonnaise de Services", "Transports Confluence", "Atelier Numérique", "Mutuelle du Rhône"],
  };
  const others = makeCandidates("df-gen", 13, ctx, named.map((x) => x.name)).map((x, k) => {
    if (k < 3) {
      const sent = send(x, c, Date.now() - (4 - k) * DAY);
      return reply(sent, ok(`Je suis disponible ${["mardi en fin de journée", "lundi ou mardi matin", "mercredi midi"][k]}.`), "interested", Date.now() - (10 - k) * HOUR, false);
    }
    if (k < 9) return send(x, c, Date.now() - (2 + (k % 3)) * DAY);
    return x;
  });
  c.candidates = [...named, ...others];
  c.versions = [{ n: 1, at: launchedAt, origin: "launch", changes: [], filled: 5, aPlayers: 18, eligible: 286 }];
  return c;
}

// ---------- Contrôleur·se de gestion: offers (Omega) ----------
function controleurGestion(): Campaign {
  const launchedAt = dayAt(-34, 11);
  const c = campaignBase({
    id: "controleur-gestion",
    title: "Contrôleur·se de gestion",
    fields: {
      seniority: "7 à 10 ans",
      location: "Lyon",
      skills: "SAP et Excel avancé, consolidation",
      languages: "anglais professionnel",
      contract: "CDI",
      sectors: "industrie ou services",
    },
    createdAt: launchedAt - 25 * MIN,
    launchedAt,
    eligible: 198,
  });
  const ok = `Bonjour ${me}, merci pour votre message. Avec plaisir, le sujet m’intéresse.`;
  const bastien = reply(
    send(cand("cg-bastien", { name: "Bastien Caron", role: "Contrôleur de gestion senior", company: "Mutuelle du Rhône", location: "Lyon", years: 9, why: "SAP, Excel avancé ; consolidation mensuelle", match: 98 }), c, Date.now() - 30 * DAY),
    ok,
    "interested",
    Date.now() - 29 * DAY,
  );
  const agathe = reply(
    send(cand("cg-agathe", { name: "Agathe Lemoine", role: "Responsable contrôle de gestion", company: "Groupe Hexa", location: "Lyon", years: 8, why: "SAP, consolidation ; secteur industrie", match: 97 }), c, Date.now() - 28 * DAY),
    ok,
    "interested",
    Date.now() - 27 * DAY,
  );
  const named = [bastien, agathe];
  const ctx = {
    location: "Lyon",
    skills: "SAP et Excel avancé",
    sectors: "industrie",
    seniority: "7 à 10 ans",
    roles: ["Contrôleur de gestion", "Contrôleur de gestion industriel", "Business controller", "Responsable du contrôle de gestion"],
    companies: ["Groupe Hexa", "Lyonnaise de Services", "Transports Confluence", "Atelier Numérique", "Mutuelle du Rhône"],
  };
  const others = makeCandidates("cg-gen", 12, ctx, named.map((x) => x.name)).map((x, k) => (k < 7 ? send(x, c, Date.now() - (6 + k) * DAY) : x));
  c.candidates = [...named, ...others];
  c.versions = [{ n: 1, at: launchedAt, origin: "launch", changes: [], filled: 6, aPlayers: 14, eligible: 198 }];
  return c;
}

// ---------- Product Owner senior: search in progress ----------
function productOwner(): Campaign {
  return campaignBase({
    id: "product-owner",
    title: "Product Owner senior",
    status: "searching",
    fields: { seniority: "6 à 10 ans", location: "Nantes ou télétravail", skills: "méthodes agiles", sectors: "assurance" },
    createdAt: Date.now() - HOUR,
    launchedAt: Date.now() - 20 * MIN,
    search: { read: 198, total: 320 },
    candidates: makeCandidates("product-owner", 7, {
      location: "Nantes",
      skills: "méthodes agiles",
      sectors: "assurance",
      seniority: "6 à 10 ans",
      roles: ["Product Owner", "Lead Product Owner", "Product Manager"],
    }),
  });
}

// ---------- A conversation started but not launched ----------
function draftCampaign(): Campaign {
  return campaignBase({
    id: "sans-titre",
    status: "scoping",
    fields: { seniority: "5 ans minimum", location: "Bordeaux", contract: "CDI" },
    messages: [
      { id: "m1", role: "assistant", kind: "greeting", firstName: CURRENT_USER.firstName },
      { id: "m2", role: "user", text: "Il me faut quelqu’un avec 5 ans minimum, à Bordeaux, en CDI." },
      {
        id: "m3",
        role: "assistant",
        kind: "reply",
        recap: [
          { key: "seniority", value: "5 ans minimum" },
          { key: "location", value: "Bordeaux" },
          { key: "contract", value: "CDI" },
        ],
        text: "Il me manque encore trois essentiels : les compétences, les langues et le diplôme. Quelles compétences sont indispensables pour ce poste ?",
        status: "done",
        replyTo: "m2",
      },
    ],
    createdAt: Date.now() - 26 * HOUR,
  });
}

export function seedCampaigns(): Campaign[] {
  return [responsableData(), directeurFinancier(), productOwner(), controleurGestion(), draftCampaign()];
}
