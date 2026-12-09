import type { Need, NeedLine, TargetProfile } from "../../../../modules/scoping/domaine/data/need";
import type { Campaign, Message } from "./types";

// Speedway demo data: the campaigns of « Le besoin » (01 → 01b), as the mockups show them.
// - Mission migration cloud: 01 « Le besoin challengé », two questions answered, the last one
//   (Snowflake) still open. Validating leads to 01b.
// - Sans titre: a draft started yesterday, three elements understood (00, 00b, 01·0 « Brouillons »).

const MIN = 60_000;
const HOUR = 60 * MIN;

function base(partial: Partial<Campaign> & Pick<Campaign, "id">): Campaign {
  return {
    status: "scoping",
    fields: {},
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

const line = (key: string, label: string, value: string, provenance: NeedLine["provenance"], section: NeedLine["section"] = "mission"): NeedLine => ({
  key,
  label,
  value,
  provenance,
  section,
});

function reply(id: string, replyTo: string, text: string, extra: { challenge?: boolean; choices?: string[] } = {}): Message {
  return { id, role: "assistant", kind: "reply", recap: [], text, status: "done", replyTo, ...extra };
}

// ---------- Mission migration cloud ----------
const MIGRATION_TARGETS: TargetProfile[] = [
  {
    id: "po-data",
    title: "PO Data",
    pitch: "Connaît les données et sait piloter un backlog de migration.",
    risk: "Risque : peut manquer de profondeur sur l’architecture cible.",
    fit: 4,
    inBase: 22,
    total: 180,
    checked: true,
    minYears: 5,
    typicalYears: [4, 12],
    query: { roles: ["PO Data"] },
    card: {
      experience: "5 ans et plus comme PO sur des sujets data",
      mustKnow: "Prioriser un backlog de migration, parler aux métiers",
      caveat: { label: "Ne cherche pas", text: "Un PO uniquement orienté produit web" },
      rankLabel: "1er choix · très adapté",
    },
  },
  {
    id: "architecte-cloud-data",
    title: "Architecte cloud data",
    pitch: "Tranche les choix techniques que personne ne porte aujourd’hui.",
    risk: "Risque : moins à l’aise avec le pilotage et les métiers.",
    fit: 4,
    inBase: 17,
    total: 95,
    checked: true,
    tag: { kind: "raised", text: "remonté · aucun architecte chez le client" },
    minYears: 8,
    typicalYears: [8, 18],
    query: { roles: ["Architecte cloud data", "Data Architect"] },
    card: {
      experience: "8 ans et plus, dont 3 en architecture data cloud",
      mustKnow: "Concevoir l’architecture cible et la défendre",
      caveat: { label: "Point de vigilance", text: "Goût pour le pilotage à vérifier en entretien" },
      rankLabel: "2ᵉ choix · très adapté",
    },
  },
  {
    id: "po-technique",
    title: "PO technique, profil architecte",
    pitch: "La double compétence idéale, produit et architecture.",
    risk: "Risque : profil rare, recherche plus longue.",
    fit: 3,
    inBase: 8,
    total: 40,
    checked: true,
    minYears: 7,
    typicalYears: [7, 15],
    // Same queries as the assistant (lib/scoping/need/domains/migration.ts), so the two paths agree.
    query: { roles: ["Product Owner technique", "Chef·fe de projet"], skills: ["AWS", "Snowflake", "Terraform"] },
    card: {
      experience: "PO ou chef de projet avec un passé d’architecte",
      mustKnow: "Les deux casquettes, produit et technique",
      caveat: { label: "Point de vigilance", text: "Recherche plus longue" },
      rankLabel: "3ᵉ choix · adapté, rare",
    },
  },
  {
    id: "po-data-engineer",
    title: "PO Data Engineer",
    pitch: "Ancien data engineer devenu PO : solide sur la migration.",
    risk: "Risque : moins expérimenté sur le cadrage et le pilotage.",
    fit: 2,
    inBase: 31,
    total: 210,
    checked: false,
    tag: { kind: "planB", text: "plan B" },
    minYears: 4,
    typicalYears: [3, 10],
    query: { roles: ["Lead Data Engineer", "Data Engineer"], skills: ["Méthodes agiles", "Scrum"] },
  },
  {
    id: "po-classique",
    title: "PO classique, orienté métier",
    pitch: "Le titre demandé au départ.",
    risk: "Ne pourra pas trancher les choix techniques sans architecte chez le client.",
    fit: 1,
    inBase: 58,
    total: 640,
    checked: false,
    tag: { kind: "discouraged", text: "déconseillé" },
    minYears: 3,
    typicalYears: [3, 14],
    query: { roles: ["Product Owner", "Product Manager"] },
  },
];

function migrationNeed(): Need {
  return {
    origin: "written",
    name: "Mission migration cloud",
    client: "Une banque",
    headline: "Piloter la migration d’un entrepôt de données vers Snowflake, sans architecte côté client",
    summary:
      "Piloter la migration de l’entrepôt de données d’une banque vers Snowflake sur AWS, et trancher les choix techniques à la place d’un architecte absent.",
    lines: [
      line("objet", "Objet", "Migration de l’entrepôt de données on-premise vers Snowflake sur AWS", "said"),
      line("client", "Client", "Une banque", "said"),
      line("equipe", "Équipe en place", "Data engineers déjà présents", "said"),
      line("manque", "Ce qui manque", "Le pilotage, et les arbitrages techniques que personne ne porte", "deduced"),
      line("tech:snowflake", "Snowflake", "Indispensable, ou toute plateforme cloud data ?", "asking"),
      line("dureeLieu", "Durée et lieu", "Non abordés", "unclear"),
    ],
    experience: {
      min: 5,
      max: 12,
      byAssistant: true,
      note: "J’ai proposé 5 à 12 ans : 5 ans suffisent pour un PO Data, l’architecte en demande 8 (repère sur la barre). Au-delà de 12 ans, les profils visent plutôt des postes de direction.",
    },
    targets: MIGRATION_TARGETS,
    tasks: [
      "Piloter le plan de migration et le backlog avec l’équipe data en place",
      "Trancher les choix d’architecture cible sur Snowflake et AWS",
      "Rendre compte au client et sécuriser la bascule",
    ],
    evolution: [
      { from: "« Un PO »", to: "**3 profils** capables de piloter *et* d’arbitrer" },
      { from: "« Il manque quelqu’un pour piloter »", to: "Il manque aussi un décideur technique" },
    ],
    common: [
      { text: "A déjà mené une migration de données vers le cloud" },
      { text: "AWS" },
      { text: "Secteur banque · apprécié", kind: "appreciated" },
      // Outlined in 03-01b, like « Secteur banque · apprécié ».
      { text: "Anglais professionnel", kind: "appreciated" },
      { text: "Durée et lieu à préciser", kind: "toClarify" },
    ],
    toClarify: [],
    internal: [],
    inContact: 9,
    toResume: 4,
    linkedin: 315,
  };
}

function migrationCloud(): Campaign {
  return base({
    id: "mission-migration-cloud",
    title: "Mission migration cloud",
    createdAt: Date.now() - 25 * MIN,
    need: migrationNeed(),
    messages: [
      { id: "mmc-u1", role: "user", text: "Je cherche un PO pour une mission de migration cloud chez un client, une banque." },
      reply(
        "mmc-a1",
        "mmc-u1",
        "Avant de chercher un PO, aidez-moi à comprendre la mission : c’est elle qui dira qui peut la tenir. **Que migre-t-on exactement ?**",
        { choices: ["L’entrepôt de données", "Des applications métier", "Toute l’infrastructure"] },
      ),
      {
        id: "mmc-u2",
        role: "user",
        text: "Leur entrepôt de données, de l’on-premise vers Snowflake sur AWS. L’équipe data est déjà là, il manque quelqu’un pour piloter.",
      },
      reply(
        "mmc-a2",
        "mmc-u2",
        "Un PO **classique** risque de ne pas suffire : piloter une migration d’entrepôt demande de comprendre les données et l’architecture cible. **Quatre profils** peuvent tenir ce rôle, je les ai classés à droite.\n\nUne question décide de l’ordre : **qui tranche les choix techniques côté client aujourd’hui ?**",
        { challenge: true, choices: ["Un architecte interne", "Personne", "Je ne sais pas"] },
      ),
      { id: "mmc-u3", role: "user", text: "Personne, c’est bien le problème." },
      reply(
        "mmc-a3",
        "mmc-u3",
        "Alors je remonte **l’architecte cloud** en 2ᵉ position : sans architecte chez le client, la personne devra trancher elle-même. Et je déconseille le PO classique. **Dernier point : Snowflake est-il indispensable, ou une autre plateforme cloud data suffit ?**",
        { choices: ["Snowflake indispensable", "Toute plateforme cloud data", "Je ne sais pas"] },
      ),
    ],
  });
}

// ---------- Sans titre: started yesterday, three elements understood ----------
function draftCampaign(): Campaign {
  return base({
    id: "sans-titre",
    fields: { seniority: "5 ans minimum", location: "Bordeaux", contract: "CDI" },
    createdAt: Date.now() - 26 * HOUR,
    need: {
      origin: "written",
      lines: [
        line("objet", "Objet", "Pas encore décrit", "unclear"),
        line("contrat", "Contrat", "CDI", "said", "conditions"),
        line("lieu", "Lieu", "Bordeaux", "said", "conditions"),
        line("experience", "Expérience", "5 ans minimum", "said", "conditions"),
      ],
      experience: { min: 5, max: 20, byAssistant: false },
      targets: [],
      tasks: [],
      evolution: [],
      common: [],
      toClarify: [],
      internal: [],
    },
    messages: [
      { id: "st-u1", role: "user", text: "Il me faut quelqu’un avec 5 ans minimum, à Bordeaux, en CDI." },
      reply(
        "st-a1",
        "st-u1",
        "C’est noté : un CDI à Bordeaux, 5 ans minimum. Avant de parler du profil, aidez-moi à comprendre la mission : **que devra faire cette personne, et avec quelle équipe ?**",
      ),
    ],
  });
}

/** The Speedway campaigns of the demo, in the order of the home screen. */
export function speedwaySeeds(): Campaign[] {
  return [migrationCloud(), draftCampaign()];
}
