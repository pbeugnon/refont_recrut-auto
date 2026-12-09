import type { OfferConditions } from "../../../../packages/socle/domaine/data/pipeline/types";
import { isoLong, longDate, numberWord } from "./format";

// The offer letter (11). No Diametral template yet (Q17): a generic structure, written by the
// assistant from the conditions and updated live. TODO(Q17): replace with the Diametral template.
//
// A paragraph is a list of parts: text, or a « hole » for a condition not filled yet (shown as a
// dashed token). Paragraphs retouched by the recruiter are stored as plain text in
// `offer.letterEdits` (id → text), holes kept as `{{key}}` markers so they still fill in later.

export type HoleKey = "poste" | "contrat" | "lieu" | "fixe" | "debut" | "essai" | "teletravail" | "deadline";

export const HOLE_LABEL: Record<HoleKey, string> = {
  poste: "POSTE",
  contrat: "TYPE DE CONTRAT",
  lieu: "LIEU",
  fixe: "RÉMUNÉRATION",
  debut: "DATE DE DÉBUT",
  essai: "PÉRIODE D’ESSAI",
  teletravail: "TÉLÉTRAVAIL",
  deadline: "DATE LIMITE",
};

export type LetterPart = { text: string } | { hole: HoleKey };

export interface LetterParagraph {
  id: number;
  role: "date" | "greeting" | "body" | "signature";
  parts: LetterPart[];
  /** Written by the assistant and not retouched: highlighted. */
  ai: boolean;
  /** Retouched by the recruiter. */
  edited: boolean;
  editable: boolean;
}

export interface LetterInput {
  firstName: string;
  conditions: OfferConditions;
  /** Interviews held before the offer. */
  interviewCount: number;
  /** Date written at the top of the letter. */
  date: number;
  signature: string;
  edits?: Record<number, string>;
}

const t = (text: string): LetterPart => ({ text });

function noRemote(v: string): boolean {
  return /^(0|aucun|aucune|non|pas de|sans)\b/i.test(v.trim());
}

/** « 2 » → « 2 jours » ; « 2 jours par semaine » → « 2 jours » (the sentence says « par semaine »). */
function remoteDays(v: string): string {
  const s = v.trim().replace(/\s*(par|\/)\s*semaine\.?$/i, "");
  const n = s.match(/^(\d+(?:[.,]5)?)$/)?.[1];
  if (!n) return s;
  return `${n} jour${parseFloat(n.replace(",", ".")) > 1 ? "s" : ""}`;
}

/** Value of a condition as written in the letter, or undefined when missing. */
export function holeValue(c: OfferConditions, key: HoleKey): string | undefined {
  const raw = c[key]?.trim();
  if (!raw) return undefined;
  if (key === "deadline") return isoLong(raw);
  if (key === "teletravail") return remoteDays(raw);
  return raw;
}

function v(c: OfferConditions, key: HoleKey): LetterPart {
  const value = holeValue(c, key);
  return value ? t(value) : { hole: key };
}

function contractParts(c: OfferConditions): LetterPart[] {
  const raw = c.contrat?.trim();
  if (!raw) return [{ hole: "contrat" }];
  if (/^cdi$/i.test(raw)) return [t("contrat à durée indéterminée")];
  if (/^cdd$/i.test(raw)) return [t("contrat à durée déterminée")];
  return [t(raw)];
}

function interviewsPhrase(n: number): string {
  if (n <= 0) return "nos échanges";
  if (n === 1) return "notre entretien";
  return `nos ${numberWord(n)} entretiens`;
}

/** Edited text back into parts: `{{key}}` markers become the value, or a hole while missing. */
export function partsFromEdit(text: string, c: OfferConditions): LetterPart[] {
  const parts: LetterPart[] = [];
  const re = /\{\{(\w+)\}\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(t(text.slice(last, m.index)));
    const key = m[1] as HoleKey;
    if (key in HOLE_LABEL) parts.push(v(c, key));
    else parts.push(t(m[0]));
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(t(text.slice(last)));
  return parts;
}

export function composeLetter(input: LetterInput): LetterParagraph[] {
  const c = input.conditions;
  const variable = c.variable?.trim();
  const remote = c.teletravail?.trim();
  const base: Omit<LetterParagraph, "edited">[] = [
    { id: 0, role: "date", parts: [v(c, "lieu"), t(`, le ${longDate(input.date)}`)], ai: false, editable: false },
    // Never inferred from the first name: « Bonjour », not « Cher » / « Chère ».
    { id: 1, role: "greeting", parts: [t(`Bonjour ${input.firstName},`)], ai: false, editable: true },
    {
      id: 2,
      role: "body",
      parts: [
        t(`À la suite de ${interviewsPhrase(input.interviewCount)}, nous avons le plaisir de vous proposer de rejoindre Diametral au poste de `),
        v(c, "poste"),
        t(", basé à "),
        v(c, "lieu"),
        t(", en "),
        ...contractParts(c),
        t("."),
      ],
      ai: true,
      editable: true,
    },
    {
      id: 3,
      role: "body",
      parts: [
        t("Votre rémunération fixe annuelle brute sera de "),
        v(c, "fixe"),
        ...(variable && !noRemote(variable) ? [t(`, complétée d’une part variable de ${variable}`)] : []),
        t(", avec une prise de poste le "),
        v(c, "debut"),
        t(", et une période d’essai de "),
        v(c, "essai"),
        t("."),
      ],
      ai: true,
      editable: true,
    },
    {
      id: 4,
      role: "body",
      parts:
        remote && noRemote(remote)
          ? [t("Le poste s’exerce sur site, sans télétravail.")]
          : [t("Le poste s’organise avec "), v(c, "teletravail"), t(" de télétravail par semaine.")],
      ai: true,
      editable: true,
    },
    {
      id: 5,
      role: "body",
      parts: [t("Nous serions ravis de vous compter parmi nous. Vous pouvez nous répondre jusqu’au "), v(c, "deadline"), t(".")],
      ai: true,
      editable: true,
    },
    { id: 6, role: "signature", parts: [t(`Bien à vous,\n${input.signature}`)], ai: false, editable: false },
  ];
  return base.map((p) => {
    const edit = input.edits?.[p.id];
    if (edit === undefined || !p.editable) return { ...p, edited: false };
    return { ...p, parts: partsFromEdit(edit, c), ai: false, edited: true };
  });
}

/** Plain text of a paragraph (holes as « [RÉMUNÉRATION] »). */
export function paragraphText(p: LetterParagraph): string {
  return p.parts.map((x) => ("text" in x ? x.text : `[${HOLE_LABEL[x.hole]}]`)).join("");
}

// ---------- Contract (14) ----------

export interface ContractArticle {
  title: string;
  text: string;
}

/** Generic employment contract generated from the validated offer. TODO(Q17): Diametral template. */
export function composeContract(name: string, c: OfferConditions): { title: string; articles: ContractArticle[] } {
  const contract = /^cdd$/i.test(c.contrat) ? "Contrat de travail à durée déterminée" : /^cdi$/i.test(c.contrat) ? "Contrat de travail à durée indéterminée" : `Contrat de travail · ${c.contrat}`;
  const val = (k: HoleKey) => holeValue(c, k) ?? `[${HOLE_LABEL[k]}]`;
  const variable = c.variable?.trim() && !noRemote(c.variable) ? ` Une part variable de ${c.variable.trim()} s’y ajoute, selon des objectifs fixés chaque année.` : "";
  const remote = c.teletravail?.trim() && noRemote(c.teletravail) ? "Le poste s’exerce sur site." : `Le poste ouvre droit à ${val("teletravail")} de télétravail par semaine, selon la charte en vigueur.`;
  return {
    title: contract,
    articles: [
      {
        title: "Entre les soussignés",
        text: `Diametral, représentée par son signataire habilité, ci-après « l’employeur », et ${name}, ci-après « la personne salariée ».`,
      },
      { title: "Article 1 · Engagement", text: `La personne salariée est engagée au poste de ${val("poste")}, à compter du ${val("debut")}.` },
      { title: "Article 2 · Lieu de travail", text: `Le poste est basé à ${val("lieu")}. ${remote}` },
      { title: "Article 3 · Période d’essai", text: `Le contrat ne deviendra définitif qu’à l’issue d’une période d’essai de ${val("essai")}.` },
      { title: "Article 4 · Rémunération", text: `La rémunération fixe annuelle brute est de ${val("fixe")}, versée en douze mensualités.${variable}` },
      { title: "Article 5 · Dispositions générales", text: "Le contrat est régi par la convention collective applicable à Diametral et par les dispositions légales en vigueur." },
      { title: "Signatures", text: `Fait en deux exemplaires, signés électroniquement via DocuSign. Paraphe de ${name} sur chaque page, signature des deux parties en page 4.` },
    ],
  };
}
