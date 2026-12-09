import { DAY, HOUR, MIN, dayAt } from "../../../../../packages/socle/domaine/data/seed";
import type { Interview, InterviewDecision, Question, SlotProposal } from "../../../../../packages/socle/domaine/data/pipeline/types";

// Slice: slot proposals (07) and interviews (08 → 09b).

export interface InterviewsState {
  proposals: SlotProposal[];
  interviews: Interview[];
}

export type InterviewsAction =
  | { type: "proposalSave"; proposal: SlotProposal }
  | { type: "proposalUpdate"; id: string; patch: Partial<SlotProposal> }
  | { type: "proposalAccept"; id: string; chosen: number; interview: Interview }
  | { type: "interviewCreate"; interview: Interview }
  | { type: "interviewUpdate"; id: string; patch: Partial<Interview> }
  | { type: "interviewDecide"; id: string; kind: InterviewDecision; by: string; opinion?: string };

export function interviewsReducer(state: InterviewsState, action: InterviewsAction): InterviewsState {
  switch (action.type) {
    case "proposalSave": {
      const exists = state.proposals.some((p) => p.id === action.proposal.id);
      return {
        ...state,
        proposals: exists ? state.proposals.map((p) => (p.id === action.proposal.id ? action.proposal : p)) : [...state.proposals, action.proposal],
      };
    }
    case "proposalUpdate":
      return { ...state, proposals: state.proposals.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)) };
    case "proposalAccept":
      return {
        proposals: state.proposals.map((p) => (p.id === action.id ? { ...p, status: "accepted", chosen: action.chosen } : p)),
        interviews: [...state.interviews, action.interview],
      };
    case "interviewCreate":
      return { ...state, interviews: [...state.interviews, action.interview] };
    case "interviewUpdate":
      return { ...state, interviews: state.interviews.map((i) => (i.id === action.id ? { ...i, ...action.patch } : i)) };
    case "interviewDecide":
      return {
        ...state,
        interviews: state.interviews.map((i) =>
          i.id === action.id
            ? {
                ...i,
                decision: { kind: action.kind, at: Date.now(), by: action.by },
                opinion: action.opinion ? { text: action.opinion, at: Date.now() } : i.opinion,
              }
            : i,
        ),
      };
  }
}

// ---------- Seed ----------

/** Next quarter hour at least 25 minutes from now (« dans 25 min »). */
function soon(): number {
  const t = Date.now() + 25 * MIN;
  return Math.ceil(t / (15 * MIN)) * 15 * MIN;
}

let q = 0;
const qs = (text: string, tag: string, covered?: boolean, short?: string): Question => ({ id: `q${++q}`, text, tag, covered, short });

export function sarahQuestions(): Question[] {
  return [
    qs("Racontez-moi comment vous avez structuré la data chez Néobanque Ilot : par où avez-vous commencé ?", "Séniorité", undefined, "Comment avez-vous structuré la data chez Néobanque Ilot ?"),
    qs("Avez-vous déjà travaillé sur une plateforme comme Databricks ou Snowflake ? Qu’en avez-vous retiré ?", "Compétences", undefined, "Databricks ou Snowflake ?"),
    qs("Quelle est la place de dbt dans votre façon de travailler aujourd’hui ?", "Compétences", undefined, "La place de dbt aujourd’hui"),
    qs("Quel est votre parcours de formation, et qu’en utilisez-vous encore ?", "Diplôme", undefined, "Parcours de formation"),
    qs("Quel type de contrat recherchez-vous, et à partir de quand seriez-vous disponible ?", "Type de contrat", undefined, "Type de contrat et disponibilité"),
    qs("Qu’est-ce qui vous ferait quitter votre poste actuel ?", "Motivation", undefined, "Qu’est-ce qui vous ferait partir ?"),
  ];
}

function doneInterview(
  id: string,
  campaignId: string,
  candidateId: string,
  n: 1 | 2 | 3,
  interviewerId: string,
  start: number,
  summary: string,
  decision?: InterviewDecision,
): Interview {
  return {
    id,
    campaignId,
    candidateId,
    n,
    interviewerId,
    start,
    minutes: 45,
    status: "done",
    questions: [],
    notes: "",
    consentAt: start + MIN,
    durationMin: 44,
    transcript: [],
    report: { status: "ready", summary, items: [] },
    opinion: { text: summary, at: start + 3 * HOUR },
    decision: decision ? { kind: decision, at: start + 20 * HOUR, by: interviewerId } : undefined,
  };
}

export function seedInterviews(): InterviewsState {
  const sarahStart = soon();
  const okaforStart = sarahStart + 2.5 * HOUR;
  const yanisStart = dayAt(-1, 10);

  const proposals: SlotProposal[] = [
    {
      id: "prop-sarah-1",
      campaignId: "responsable-data",
      candidateId: "rd-sarah",
      n: 1,
      participantIds: ["pierre", "marc"],
      minutes: 45,
      slots: [sarahStart, sarahStart + 2.5 * HOUR, dayAt(1, 9, 30)],
      hint: "jeudi après-midi ou vendredi matin",
      status: "accepted",
      sentAt: dayAt(-2, 11, 30),
      chosen: sarahStart,
    },
    {
      id: "prop-karim-1",
      campaignId: "responsable-data",
      candidateId: "rd-karim",
      n: 1,
      participantIds: ["pierre", "marc"],
      minutes: 45,
      slots: [dayAt(1, 9, 30), dayAt(4, 9), dayAt(4, 14, 30)],
      hint: "vendredi matin ou lundi",
      status: "sent",
      sentAt: Date.now() - 2 * DAY,
    },
    {
      id: "prop-yanis-1",
      campaignId: "responsable-data",
      candidateId: "rd-yanis",
      n: 1,
      participantIds: ["pierre", "marc"],
      minutes: 45,
      slots: [yanisStart, dayAt(-1, 14)],
      hint: "lundi matin",
      status: "accepted",
      sentAt: Date.now() - 4 * DAY + 2 * HOUR,
      chosen: yanisStart,
    },
  ];

  const interviews: Interview[] = [
    // Today, in 25 minutes: preparation (08), then the live interview (08b).
    {
      id: "int-sarah-1",
      campaignId: "responsable-data",
      candidateId: "rd-sarah",
      n: 1,
      interviewerId: "marc",
      start: sarahStart,
      minutes: 45,
      status: "confirmed",
      questions: sarahQuestions(),
      notes: "",
      transcript: [],
    },
    // Yesterday: report ready, Marc has not decided yet (09, 09b).
    {
      id: "int-yanis-1",
      campaignId: "responsable-data",
      candidateId: "rd-yanis",
      n: 1,
      interviewerId: "marc",
      start: yanisStart,
      minutes: 45,
      status: "done",
      questions: [
        qs("Racontez-moi la plateforme data que vous avez lancée chez Fintech Arpège.", "Séniorité", true),
        qs("Quelle place pour dbt dans votre équipe ?", "Compétences", true),
        qs("Quel est votre parcours de formation ?", "Diplôme", true),
        qs("Quel type de contrat recherchez-vous ?", "Type de contrat", true),
        qs("Qu’est-ce qui vous ferait partir ?", "Motivation", true),
      ],
      notes: "Très à l’aise techniquement. Plus réservé sur le management.",
      consentAt: yanisStart + MIN,
      durationMin: 41,
      transcript: [
        { t: "03:12", who: "Pierre", text: "Racontez-moi la plateforme data que vous avez lancée chez Fintech Arpège." },
        { t: "03:40", who: "Yanis", text: "On est partis d’un entrepôt PostgreSQL saturé. J’ai porté la migration vers Databricks, avec deux ingénieurs." },
        { t: "11:05", who: "Marc", text: "Et dbt, vous l’utilisez au quotidien ?" },
        { t: "11:20", who: "Yanis", text: "Oui, depuis trois ans : tous nos modèles métier y sont." },
        { t: "19:48", who: "Yanis", text: "J’ai un diplôme d’ingénieur, spécialité données, obtenu en 2016." },
        { t: "27:30", who: "Yanis", text: "Je cherche un CDI ; j’ai deux mois de préavis." },
        { t: "33:02", who: "Marc", text: "Vous avez déjà encadré une équipe ?" },
        { t: "33:15", who: "Yanis", text: "Deux personnes, de façon informelle. C’est ce que je veux développer." },
      ],
      report: {
        status: "ready",
        summary: "Profil technique très solide. Yanis coche les attendus du portrait, avec une réserve sur le management : deux personnes encadrées seulement, de façon informelle.",
        emphasis: "une réserve sur le management",
        items: [
          { label: "Compétences", text: "Python, SQL au quotidien, dbt depuis trois ans. A mené la migration vers Databricks.", at: "11:20", verdict: "Correspond" },
          { label: "Diplôme", text: "Diplôme d’ingénieur, spécialité données, 2016.", at: "19:48", verdict: "Vérifié pendant l’entretien" },
          { label: "Type de contrat", text: "Cherche un CDI, préavis de deux mois.", at: "27:30", verdict: "Vérifié pendant l’entretien" },
          { label: "Management", text: "A encadré deux personnes, de façon informelle ; veut développer ce rôle.", at: "33:15", verdict: "Correspond en partie" },
        ],
      },
    },
    // Directeur·rice financier: interview 2 today with Claire Lenoir.
    doneInterview("int-okafor-1", "directeur-financier", "df-okafor", 1, "claire", dayAt(-7, 15), "Très solide sur la consolidation IFRS, posée et précise.", "next"),
    {
      id: "int-okafor-2",
      campaignId: "directeur-financier",
      candidateId: "df-okafor",
      n: 2,
      interviewerId: "claire",
      start: okaforStart,
      minutes: 60,
      status: "confirmed",
      questions: [
        qs("Comment avez-vous organisé la clôture consolidée chez Groupe Hexa ?", "Compétences"),
        qs("Quelle relation avez-vous avec les commissaires aux comptes ?", "Séniorité"),
        qs("Comment pilotez-vous une équipe finance à distance ?", "Management"),
        qs("Qu’attendez-vous de votre prochain poste ?", "Motivation"),
      ],
      notes: "",
      transcript: [],
    },
    // Élise Moreau: three interviews, then the offer (signing).
    doneInterview("int-elise-1", "directeur-financier", "df-elise", 1, "claire", dayAt(-16, 10), "Excellente première impression, très claire sur ses priorités.", "next"),
    doneInterview("int-elise-2", "directeur-financier", "df-elise", 2, "claire", dayAt(-13, 14), "Réserve levée sur l’international avec le directeur général.", "next"),
    doneInterview("int-elise-3", "directeur-financier", "df-elise", 3, "claire", dayAt(-11, 11), "Passer à l’offre.", "offer"),
    // Paul Vasseur: set aside after interview 2.
    doneInterview("int-paul-1", "directeur-financier", "df-paul", 1, "claire", dayAt(-10, 16), "Bon profil, consolidation solide.", "next"),
    doneInterview("int-paul-2", "directeur-financier", "df-paul", 2, "claire", dayAt(-6, 10), "Intéressant, mais pas disponible avant le printemps.", "aside"),
    // Contrôleur·se de gestion: two candidates at the offer.
    doneInterview("int-bastien-1", "controleur-gestion", "cg-bastien", 1, "marc", dayAt(-24, 10), "Solide, très à l’aise sur SAP.", "next"),
    doneInterview("int-bastien-2", "controleur-gestion", "cg-bastien", 2, "marc", dayAt(-18, 14), "Réserve levée sur la consolidation avec l’équipe.", "next"),
    doneInterview("int-bastien-3", "controleur-gestion", "cg-bastien", 3, "marc", dayAt(-4, 11), "Passer à l’offre.", "offer"),
    doneInterview("int-agathe-1", "controleur-gestion", "cg-agathe", 1, "marc", dayAt(-22, 9, 30), "Très bonne impression, précise et pédagogue.", "next"),
    doneInterview("int-agathe-2", "controleur-gestion", "cg-agathe", 2, "marc", dayAt(-15, 15), "Confirme son niveau sur la consolidation.", "next"),
    doneInterview("int-agathe-3", "controleur-gestion", "cg-agathe", 3, "marc", dayAt(-1, 11), "Passer à l’offre.", "offer"),
  ];

  return { proposals, interviews };
}
