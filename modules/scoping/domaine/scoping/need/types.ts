// Types of the need assistant (Speedway 01 « Je challenge le besoin »): the domain catalogue the
// mock reasons with, and the plan of one exchange that both the mock and the Groq server stream.

import type { CommonPoint, ExperienceRange, Fit, Need, NeedOrigin, NeedSection, Provenance, TargetProfile, TargetQuery } from "../../data/need";
import type { OwnQuestion } from "../../data/myQuestions";
import type { Words } from "./extract";

/** Everything the assistant knows when it answers. */
export interface Ctx extends Words {
  /** How a model read each message of `said` (need/converse.ts), when it did. */
  readings?: (import("./converse").MessageReading | undefined)[];
  /** The recruiter’s own questions, asked at the end of every brief (data/myQuestions.ts). */
  own?: OwnQuestion[];
  /** The recruiter's new message, as typed. */
  text: string;
  /** Every message of the recruiter in this conversation, the new one last. */
  said: string[];
  /** The first message (the description of the need). */
  first: string;
  /** Every message, joined: for the keywords. */
  all: string;
  origin: NeedOrigin;
  /** The need before this exchange. */
  need: Need;
  /** The recruiter’s answer to the mission question, as typed (when it was typed, not clicked). */
  missionAnswer?: string;
}

/** A line of the need to write (the store stamps `freshAt`). */
export interface LineDraft {
  key: string;
  label: string;
  value: string;
  provenance: Provenance;
  section?: NeedSection;
}

/** A target profile of the catalogue. `inBase` is the count shown for the track's proposed range. */
export interface TargetSpec {
  id: string;
  title: string;
  pitch: string;
  risk: string;
  fit: Fit;
  inBase: number;
  total: number;
  checked: boolean;
  tag?: TargetProfile["tag"];
  minYears: number;
  typicalYears: [number, number];
  query: TargetQuery;
  card?: {
    experience: string;
    mustKnow: string;
    caveat: { label: "Ne cherche pas" | "Point de vigilance"; text: string };
  };
  /** Words of a requested title that designate this profile (« PO », « architecte »), on the normalised title. */
  alias?: RegExp;
  /** The literal title asked for (« PO classique, orienté métier »): listed only when it was asked for. */
  naive?: boolean;
}

/** A change of a target after an answer: position (1-based), fit, pill, texts, search, checkbox. */
export interface TargetOp {
  id: string;
  to?: number;
  fit?: Fit;
  tag?: TargetProfile["tag"] | null;
  pitch?: string;
  risk?: string;
  title?: string;
  query?: TargetQuery;
  /** New count for the track's range when the search changes. */
  inBase?: number;
  total?: number;
  /** Only when the answer changes what should be searched (the target then gets a new id, so the store takes it). */
  checked?: boolean;
}

export interface AnswerSpec<E> {
  id: string;
  /** One-click answer (the first three answers are offered). */
  label: string;
  /** Recognises a typed answer (on the normalised text). */
  match?: RegExp;
  /** « Je ne sais pas ». */
  unknown?: boolean;
  effect: E;
}

export interface QuestionSpec<E> {
  /** Unique in the catalogue: « migration.data.decide ». */
  id: string;
  /** The question as asked, in bold in the reply. */
  ask: string;
  /** Why it is asked, when the recruiter asks why. */
  why?: string;
  /** Line shown « question en cours » while the question is pending. */
  line?: LineDraft;
  answers: AnswerSpec<E>[];
  /** A typed answer that matches no choice: accepted as said, never asked twice. */
  free: (text: string) => E;
}

/** After the deciding question (2nd reply → 3rd): the targets are re-ranked. */
export interface DecideEffect {
  /** What changes, said before « Dernier point » (**bold** allowed). */
  reply: string;
  ops?: TargetOp[];
  lines?: LineDraft[];
  /** Appended to the track's headline (« , sans architecte côté client »). */
  headlineSuffix?: string;
  toClarify?: string;
  evolution?: { from: string; to: string };
  /** « capables de piloter *et* d’arbitrer » for « **3 profils** … » (01b « Comment le besoin a évolué »). */
  can?: string;
}

/** After the last question (3rd reply → 4th): the need is complete. */
export interface LastEffect {
  /** « C’est noté : **Snowflake indispensable**, je l’ajoute aux points communs. » */
  ack: string;
  /** New value of the question's line. */
  line?: { value: string; provenance: Provenance };
  common?: { point: CommonPoint; at: "afterFirst" | "beforeAppreciated" | "end" };
  evolution?: { from: string; to: string };
  toClarify?: string;
  ops?: TargetOp[];
  lines?: LineDraft[];
}

export interface MissionChoice {
  label: string;
  /** On the normalised answer. */
  match: RegExp;
  track: string;
}

export interface TrackSpec {
  id: string;
  /** Campaign name when the need has none yet (the domain's name otherwise). */
  name?: (ctx: Ctx) => string;
  /** « Objet » once the mission is understood. */
  objet: (ctx: Ctx) => string;
  /** Other mission lines (team, what is missing…), from what was said. */
  lines?: (ctx: Ctx) => LineDraft[];
  /** « Le besoin, tel que je le comprends ». */
  headline: (ctx: Ctx) => string;
  /** One sentence for 01b, knowing the answer to the deciding question. */
  summary: (ctx: Ctx, decided?: string) => string;
  /** Why the title alone is not enough (challenge card), a sentence ending with a full stop. */
  why: (ctx: Ctx) => string;
  /** Lead of the challenge when the literal title was asked (default « Un PO **classique** risque de ne pas suffire »). */
  naiveLead?: (phrase: string) => string;
  targets: (ctx: Ctx) => TargetSpec[];
  experience: { min: number; max: number; note: string };
  decide: (ctx: Ctx) => QuestionSpec<DecideEffect>;
  last: (ctx: Ctx) => QuestionSpec<LastEffect>;
  tasks: (ctx: Ctx, decided?: string) => string[];
  common: (ctx: Ctx) => CommonPoint[];
  /** « capables de piloter la migration »: what the target profiles can do, when no answer says better. */
  can: string;
}

export interface DomainSpec {
  id: string;
  /** Weighted patterns recognising the domain in the recruiter's words (normalised text). */
  keywords: [RegExp, number][];
  /** Short campaign name (« Mission migration cloud »); undefined leaves « Sans titre ». */
  name: (ctx: Ctx) => string | undefined;
  /** Headline after the first message, before the mission is clear. */
  draftHeadline: (ctx: Ctx) => string;
  /** Lines of the first message besides « Objet » and the conditions (client, team, market…). */
  firstLines?: (ctx: Ctx) => LineDraft[];
  mission: {
    ask: string;
    /** Why the mission comes first (« c’est elle qui dira qui peut la tenir »). */
    lead?: (ctx: Ctx) => string;
    /** Other wordings of the same question (the draft of the demo asks it differently). */
    aliases?: string[];
    /** « Objet » while the question is pending (« question en cours »). */
    pending: string;
    choices: MissionChoice[];
    /** Track of an answer that matches no choice. */
    fallback: string;
  };
  tracks: TrackSpec[];
}

export type Stage = "mission" | "challenge" | "rerank" | "final" | "reask" | "refine" | "confirm" | "probe" | "criteria" | "closing";

/** One exchange, ready to stream: the need events first, then the reply, then the choices. */
export interface Plan {
  stage: Stage;
  name?: string;
  headline?: string;
  lines: LineDraft[];
  targets?: TargetProfile[];
  experience?: ExperienceRange;
  patch?: Partial<Omit<Need, "lines" | "targets">>;
  challenge?: boolean;
  /** The reply before the question (**bold** allowed, paragraphs separated by a blank line). */
  lead: string;
  /** The question, in bold after the lead. */
  question?: string;
  /** Before the question: « Une question décide de l’ordre : » (new paragraph), « Dernier point : ». */
  questionLead?: string;
  choices?: string[];
  /** What the reply asked (« migration.data.decide »). */
  topic?: string;
  /** The catalogue understood this exchange: the local assistant answers. Otherwise Groq may do better. */
  confident: boolean;
  /** A question the recruiter keeps for their next briefs, or drops (data/myQuestions.ts). */
  keep?: OwnQuestion;
  drop?: string;
  /** The mission is complete with this exchange: the commitments not given go to the sheet (Mom Test). */
  complete?: boolean;
}
