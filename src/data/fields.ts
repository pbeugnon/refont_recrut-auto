// The 11 fields of the "fiche besoin", in the order of the form (brief §7, REC-215).
// "Poste" is not one of them: it is entered elsewhere.

export type FieldKey =
  | "seniority"
  | "location"
  | "skills"
  | "languages"
  | "degree"
  | "contract"
  | "currentCompanies"
  | "excludedCompanies"
  | "sectors"
  | "companyTypes"
  | "careerProgression";

export interface FieldDef {
  key: FieldKey;
  label: string;
  required: boolean;
  /** Words that precede the value in the portrait sentence (direction C, « La phrase »). */
  lead: string;
  /** Lead used in the launch screen sentence (02), which reads slightly differently. */
  launchLead?: string;
  /** What the launch sentence shows when a required field is empty. */
  launchEmpty?: string;
  /** Question the assistant asks when the field is still empty. */
  question: string;
}

export const FIELDS: FieldDef[] = [
  { key: "seniority", label: "Séniorité", required: true, lead: "avec", question: "Combien d’années d’expérience sur la fonction attendez-vous ?" },
  { key: "location", label: "Localisation", required: true, lead: ", basé·e à", question: "Où la personne sera-t-elle basée ?" },
  { key: "skills", label: "Compétences", required: true, lead: ", qui maîtrise", question: "Quelles compétences sont indispensables pour ce poste ?" },
  { key: "languages", label: "Langues", required: true, lead: ", parle", question: "Quelles langues le poste demande-t-il ?" },
  { key: "degree", label: "Diplôme", required: true, lead: ", titulaire de", launchEmpty: "diplôme à préciser", question: "Pour le diplôme, vous attendez un niveau précis ?" },
  { key: "contract", label: "Type de contrat", required: true, lead: ", en", launchEmpty: "contrat à préciser", question: "Quel type de contrat proposez-vous : CDI, CDD, freelance ?" },
  { key: "currentCompanies", label: "Entreprises actuelles", required: false, lead: "aujourd’hui chez", launchLead: "Aujourd’hui chez", question: "Avez-vous des entreprises en tête où la personne travaillerait aujourd’hui ?" },
  { key: "excludedCompanies", label: "Entreprises exclues", required: false, lead: ", mais jamais chez", launchLead: "Jamais chez", question: "Y a-t-il des entreprises à éviter ?" },
  { key: "sectors", label: "Secteurs", required: false, lead: ", venant du secteur", launchLead: "venant du secteur", question: "De quel secteur la personne devrait-elle venir ?" },
  { key: "companyTypes", label: "Types d’entreprise", required: false, lead: ", dans", launchLead: "dans", question: "Plutôt start-up, PME ou grand groupe ?" },
  { key: "careerProgression", label: "Progression de carrière", required: false, lead: ", avec", launchLead: "avec", question: "Attendez-vous une progression de carrière particulière ?" },
];

export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f])) as Record<FieldKey, FieldDef>;

export const REQUIRED_FIELDS = FIELDS.filter((f) => f.required);
export const OPTIONAL_FIELDS = FIELDS.filter((f) => !f.required);

/** Values are stored exactly as the recruiter typed them (REC-212). */
export type FieldValues = Partial<Record<FieldKey, string>>;

export function countFilled(values: FieldValues): number {
  return FIELDS.filter((f) => values[f.key]).length;
}

export function missingRequired(values: FieldValues): FieldDef[] {
  return REQUIRED_FIELDS.filter((f) => !values[f.key]);
}
