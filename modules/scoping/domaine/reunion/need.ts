import type { AgendaMeeting } from "../data/meeting";
import { emptyNeed, type InternalConsultant, type Need, type NeedLine, type TargetProfile } from "../data/need";
import type { BaseConsultant } from "../../../sourcing/domaine/base/types";
import { AT, SUCCESS_QUOTE } from "./script";

// Speedway 01e · the need Speedway writes at the end of the scoping meeting with the Caisse
// Rhodanienne (« Terminer et préparer la fiche », or an imported recording): every line points to
// the second where it was said. The target profiles are counted in the base with roles that exist
// there (PO Data, Architecte cloud data, PO Data who knows AWS for the rare double profile).

/** The need of a campaign just started from a meeting: its name, its client, nothing understood yet. */
export function startNeed(meeting: AgendaMeeting): Need {
  return { ...emptyNeed("meeting"), name: meeting.campaignName, client: meeting.client, meetingId: meeting.id };
}

const said = (key: string, label: string, value: string, section: NeedLine["section"], at: number): NeedLine => ({
  key,
  label,
  value,
  provenance: "said",
  section,
  at,
});

const TARGETS: TargetProfile[] = [
  {
    id: "po-data",
    title: "PO Data",
    pitch: "Connaît les données et sait piloter un backlog de migration.",
    risk: "Risque : peut manquer de profondeur pour trancher l’architecture.",
    fit: 4,
    inBase: 22,
    total: 180,
    checked: true,
    minYears: 5,
    typicalYears: [4, 12],
    query: { roles: ["PO Data"] },
    budgetNote: "dans le budget",
    card: {
      experience: "5 ans et plus comme PO sur des sujets data",
      mustKnow: "Piloter un backlog de migration, parler aux métiers",
      caveat: { label: "Point de vigilance", text: "Trancher les choix d’architecture sans architecte chez le client" },
      rankLabel: "1er choix · très adapté, dans le budget",
    },
  },
  {
    id: "architecte-cloud-data",
    title: "Architecte cloud data",
    pitch: "Tranche les choix d’architecture que personne ne porte aujourd’hui.",
    risk: "Risque : moins à l’aise avec le pilotage, et au-dessus du budget.",
    fit: 4,
    inBase: 17,
    total: 95,
    checked: true,
    minYears: 8,
    typicalYears: [8, 18],
    // Same queries as the written scoping (lib/scoping/need/domains/migration.ts, data/seedSpeedway.ts):
    // a target counts the same in 01, 01b and 01e.
    query: { roles: ["Architecte cloud data", "Data Architect"] },
    budgetNote: "au-dessus du budget",
    card: {
      experience: "8 ans et plus, dont 3 en architecture data cloud",
      mustKnow: "Concevoir l’architecture cible sur Snowflake et AWS, et la défendre",
      caveat: { label: "Point de vigilance", text: "Le budget du client reste sous le marché d’un architecte" },
      rankLabel: "2ᵉ choix · très adapté, au-dessus du budget",
    },
  },
  {
    id: "po-technique",
    title: "PO technique, profil architecte",
    pitch: "Pilote et tranche : la double compétence que la mission demande.",
    risk: "Risque : profil rare, recherche plus longue.",
    fit: 3,
    inBase: 8,
    total: 40,
    checked: true,
    minYears: 7,
    typicalYears: [7, 15],
    query: { roles: ["Product Owner technique", "Chef·fe de projet"], skills: ["AWS", "Snowflake", "Terraform"] },
    budgetNote: "rare",
    card: {
      experience: "PO avec une solide pratique du cloud AWS",
      mustKnow: "Les deux casquettes, produit et architecture",
      caveat: { label: "Point de vigilance", text: "Profil rare : recherche plus longue" },
      rankLabel: "3ᵉ choix · adapté, rare",
    },
  },
];

/** « D’abord chez Diametral » without the base: the two consultants of the mockup. */
export const DEMO_CONSULTANTS: BaseConsultant[] = [
  {
    id: "cs-0001",
    name: "Julien Ravel",
    shortName: "Julien R.",
    initials: "JR",
    role: "Architecte data",
    years: 12,
    skills: ["Snowflake", "AWS", "dbt", "Terraform"],
    city: "Lyon",
    status: "mission",
    availability: "libre le 5 janvier",
    availableAt: 0,
    tjm: 820,
    client: "Banque Saône",
  },
  {
    id: "cs-0002",
    name: "Nadia Khelifi",
    shortName: "Nadia K.",
    initials: "NK",
    role: "PO Data",
    years: 9,
    skills: ["Méthodes agiles", "SQL", "Snowflake"],
    city: "Lyon",
    status: "mission",
    availability: "fin de mission le 19 décembre",
    availableAt: 0,
    tjm: 720,
    client: "Caisse Rhodanienne",
  },
];

export function internalOf(c: BaseConsultant): InternalConsultant {
  return { id: c.id, name: c.shortName, initials: c.initials, role: c.role, availability: c.availability };
}

/** Everything the meeting taught, merged into the campaign's need (needPatch). */
export function meetingNeed(meeting: AgendaMeeting): Need {
  return {
    ...startNeed(meeting),
    headline: "Piloter la migration de l’entrepôt de données vers Snowflake",
    summary:
      "La Caisse Rhodanienne cherche quelqu’un pour **piloter la migration de son entrepôt de données vers Snowflake** et trancher les choix d’architecture, à partir de **début janvier**, pour **9 mois**.",
    lines: [
      said("objet", "Objet", "Migration de l’entrepôt on-premise vers Snowflake sur AWS", "mission", AT.objet),
      { key: "client", label: "Client", value: "Caisse Rhodanienne, banque régionale", provenance: "deduced", section: "mission" },
      said("equipe", "Équipe en place", "4 data engineers internes, un chef de projet métier", "mission", AT.equipe),
      said("manque", "Ce qui manque", "Le pilotage, et quelqu’un pour trancher l’architecture", "mission", AT.manque),
      said("nonNegociable", "Non négociable", "Une migration Snowflake déjà menée en production", "mission", AT.nonNegociable),
      said("tech:snowflake", "Snowflake", "Une migration déjà menée en production", "mission", AT.nonNegociable),
      said("tech:aws", "AWS", "La plateforme cible, avec Snowflake", "mission", AT.objet),
      said("demarrage", "Démarrage", "Début janvier", "conditions", AT.demarrage),
      said("duree", "Durée", "9 mois au moins, renouvelable", "conditions", AT.duree),
      said("rythme", "Rythme", "3 jours par semaine sur site, à Lyon", "conditions", AT.rythme),
      said("budget", "Budget", "750 à 850 € par jour", "conditions", AT.budget),
    ],
    experience: {
      min: 5,
      max: 12,
      byAssistant: true,
      note: "L’expérience n’a pas été abordée en réunion. Je propose 5 à 12 ans : 5 ans suffisent pour un PO Data, l’architecte cloud data en demande 8.",
    },
    targets: TARGETS.map((t) => ({ ...t })),
    // 01b « Ce que la personne devra faire », « Comment le besoin a évolué », « Commun aux 3 profils ».
    tasks: [
      "Piloter la migration de l’entrepôt de données vers Snowflake, avec les 4 data engineers en place",
      "Trancher les choix d’architecture qui bloquent le projet",
      "Migrer les trois premiers domaines et couper l’ancien entrepôt pour la finance",
    ],
    evolution: [{ from: "« Il nous faut surtout quelqu’un qui pilote »", to: "Il manque aussi quelqu’un pour **trancher l’architecture**" }],
    common: [
      { text: "A déjà mené une migration Snowflake en production" },
      { text: "AWS" },
      { text: "Secteur banque · apprécié", kind: "appreciated" },
    ],
    // Estimates shown without the base (01b « dont 9 déjà en contact »…), as for the other demo needs.
    inContact: 9,
    toResume: 4,
    linkedin: 315,
    success: { quote: SUCCESS_QUOTE, by: "Hélène Vasseur", at: AT.reussite },
    toClarify: [
      { text: "Besoin d’un architecte ou non : Hélène et Thomas ne disent pas la même chose", at: [AT.manque, AT.conflict] },
      { text: "Le processus de sélection côté client n’a pas été abordé." },
      { text: "Ce qui donnera envie au candidat : rien de précis n’a été dit." },
    ],
    budget: {
      min: 750,
      max: 850,
      market: [
        { label: "PO Data", min: 650, max: 800 },
        { label: "architecte", min: 800, max: 950 },
      ],
      note: "Le budget couvre un PO Data, mais reste sous le marché pour un architecte : à rediscuter avec le client.",
    },
    internal: DEMO_CONSULTANTS.map(internalOf),
  };
}

/** Lines of the need that 01e lists under « La mission » and « Conditions ». */
export function ficheLines(need: Need): { mission: NeedLine[]; conditions: NeedLine[] } {
  // The client and the technologies are already said by « Objet » and « Non négociable ».
  const shown = need.lines.filter((l) => l.key !== "client" && !l.key.startsWith("tech:") && l.value.trim());
  return { mission: shown.filter((l) => l.section !== "conditions"), conditions: shown.filter((l) => l.section === "conditions") };
}
