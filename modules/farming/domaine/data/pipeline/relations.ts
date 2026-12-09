import { dayDiff } from "../../../../../packages/socle/domaine/dates";
import { DAY, dayAt } from "../../../../../packages/socle/domaine/data/seed";
import type { Segment } from "../../../../../packages/socle/domaine/data/types";
import type { FollowUp, Relation } from "../../../../../packages/socle/domaine/data/pipeline/types";

// Slice: candidates set aside, with their follow-ups (10 · À reprendre). Follow-ups leave
// automatically at their date (Q13), editable until then.

export type RelationsAction =
  | { type: "relationCreate"; relation: Relation }
  | { type: "relationUpdate"; id: string; patch: Partial<Relation> }
  /** New resume date: moves the scheduled follow-up that leaves on that date with it. */
  | { type: "relationReschedule"; id: string; resumeAt: number }
  | { type: "followUpUpdate"; id: string; stepId: string; patch: Partial<FollowUp> }
  /** « Envoyer maintenant »: the step leaves now; when it was the resume message, the resume date becomes now. */
  | { type: "followUpSendNow"; id: string; stepId: string; at?: number };

/** The scheduled follow-up tied to the resume date (the one leaving that day, or the first scheduled one). */
export function resumeStep(r: Relation): FollowUp | undefined {
  const scheduled = r.steps.filter((s) => s.status === "scheduled");
  return scheduled.find((s) => s.at === r.resumeAt) ?? scheduled[0];
}

export function relationsReducer(state: Relation[], action: RelationsAction): Relation[] {
  switch (action.type) {
    case "relationCreate":
      return [...state.filter((r) => r.candidateId !== action.relation.candidateId || r.status !== "active"), action.relation];
    case "relationUpdate":
      return state.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r));
    case "relationReschedule":
      return state.map((r) => {
        if (r.id !== action.id) return r;
        const linked = resumeStep(r);
        return { ...r, resumeAt: action.resumeAt, steps: r.steps.map((s) => (s === linked ? { ...s, at: action.resumeAt } : s)) };
      });
    case "followUpUpdate":
      return state.map((r) => (r.id === action.id ? { ...r, steps: r.steps.map((s) => (s.id === action.stepId ? { ...s, ...action.patch } : s)) } : r));
    case "followUpSendNow": {
      const at = action.at ?? Date.now();
      return state.map((r) => {
        if (r.id !== action.id) return r;
        const linked = resumeStep(r)?.id === action.stepId;
        return {
          ...r,
          resumeAt: linked ? at : r.resumeAt,
          steps: r.steps.map((s) => (s.id === action.stepId ? { ...s, status: "sent" as const, at } : s)),
        };
      });
    }
  }
}

// ---------- Selectors and helpers (10 · À reprendre, sidebar, home) ----------

/** Relations waiting for their resume date, soonest first. */
export function relationsToResume(p: { relations: Relation[] }): Relation[] {
  return p.relations.filter((r) => r.status === "active").sort((a, b) => a.resumeAt - b.resumeAt);
}

/** Count for the « À reprendre » entry of the sidebar. */
export function relationsToResumeCount(p: { relations: Relation[] }): number {
  return relationsToResume(p).length;
}

/** Relations whose resume date is today or past: they come back in « À faire aujourd’hui » (home). */
export function relationsDueToday(p: { relations: Relation[] }, now = Date.now()): Relation[] {
  return relationsToResume(p).filter((r) => dayDiff(r.resumeAt, now) <= 0);
}

/** Plain text of edited paragraphs. */
export function paragraphsText(paragraphs: Segment[][]): string {
  return paragraphs.map((p) => p.map((s) => s.text).join("")).join("\n\n");
}

/**
 * Paragraphs of a follow-up for the editor: the recruiter's version when retouched, otherwise the
 * assistant's text, highlighted except the greeting (« Bonjour Hugo, ») and the signature line.
 */
export function followUpParagraphs(step: FollowUp): Segment[][] {
  if (step.draft) return step.draft;
  const parts = (step.text ?? "").split(/\n{2,}/);
  return parts.map((par, i) => {
    const greeting = i === 0 ? (par.match(/^Bonjour[^,\n]{0,40},\s*/)?.[0] ?? "") : "";
    const rest = par.slice(greeting.length);
    const signature = i === parts.length - 1 ? (rest.match(/\n[^\n]{1,40}$/)?.[0] ?? "") : "";
    const body = signature ? rest.slice(0, -signature.length) : rest;
    const segments: Segment[] = [];
    if (greeting) segments.push({ text: greeting, ai: false });
    if (body) segments.push({ text: body, ai: true });
    if (signature) segments.push({ text: signature, ai: false });
    return segments;
  });
}

/** First line of a message, cut at a word (« Bonjour Hugo, j’espère que votre projet avance bien… »). */
export function excerpt(text: string, max = 90): string {
  const line = text.split("\n")[0].trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : max).replace(/[\s,;:]+$/, "")}…`;
}

/** A date in the coming year (« 5 janvier »). */
function nextDate(month: number, day: number): number {
  const now = new Date();
  const d = new Date(now.getFullYear(), month, day, 9);
  if (d.getTime() < now.getTime()) d.setFullYear(d.getFullYear() + 1);
  return d.getTime();
}

const LAST_STEP: FollowUp = { id: "last", label: "Dernière relance", status: "later", rule: "Automatique 15 jours plus tard, sans réponse" };

export function defaultSteps(firstName: string, resumeAt: number, campaignTitle: string, city: string): FollowUp[] {
  return [
    {
      id: "resume",
      label: "Reprise du contact",
      status: "scheduled",
      at: resumeAt,
      text: `Bonjour ${firstName}, vous m’aviez dit que le moment n’était pas idéal. Le poste de ${campaignTitle} à ${city} est toujours ouvert : seriez-vous disponible pour en parler la semaine prochaine ?\nPierre`,
    },
    LAST_STEP,
  ];
}

export function seedRelations(): Relation[] {
  const hugoResume = dayAt(1, 9);
  return [
    {
      id: "rel-hugo",
      campaignId: "responsable-data",
      candidateId: "rd-hugo",
      since: dayAt(-92, 18),
      resumeAt: hugoResume,
      origin: "« pas avant la fin de mon projet, d’ici trois mois »",
      quote: "Le poste m’intéresse, mais pas avant la fin de mon projet, d’ici trois mois.",
      status: "active",
      steps: [
        { id: "news", label: "Prise de nouvelles", status: "sent", at: dayAt(-61, 9), text: "Bonjour Hugo, j’espère que votre projet avance bien…" },
        {
          id: "resume",
          label: "Reprise du contact",
          status: "scheduled",
          at: hugoResume,
          text: "Bonjour Hugo, vous m’aviez dit en juillet que votre projet se terminerait à l’automne. Le poste de Responsable data à Lyon est toujours ouvert : seriez-vous disponible pour en parler la semaine prochaine ?\nPierre",
        },
        LAST_STEP,
      ],
    },
    {
      id: "rel-paul",
      campaignId: "directeur-financier",
      candidateId: "df-paul",
      since: dayAt(-6, 18),
      resumeAt: dayAt(2, 9),
      origin: "retour après l’entretien 2",
      quote: "Le poste me plaît beaucoup, mais je ne serai pas disponible avant le printemps.",
      status: "active",
      steps: defaultSteps("Paul", dayAt(2, 9), "Directeur·rice financier", "Paris"),
    },
    {
      id: "rel-antoine",
      campaignId: "responsable-data",
      candidateId: "rd-antoine",
      since: Date.now() - 3 * DAY,
      resumeAt: nextDate(0, 5),
      origin: "« relancez-moi en début d’année »",
      quote: "Merci de penser à moi. Relancez-moi en début d’année, ce sera plus simple.",
      status: "active",
      steps: defaultSteps("Antoine", nextDate(0, 5), "Responsable data", "Lyon"),
    },
    {
      id: "rel-lucie",
      campaignId: "directeur-financier",
      candidateId: "df-lucie",
      since: Date.now() - 13 * DAY,
      resumeAt: nextDate(0, 12),
      origin: "en congé parental",
      quote: "Je suis en congé parental jusqu’en janvier : revenons-en à ce moment-là.",
      status: "active",
      steps: defaultSteps("Lucie", nextDate(0, 12), "Directeur·rice financier", "Paris"),
    },
    {
      id: "rel-samir",
      campaignId: "directeur-financier",
      candidateId: "df-samir",
      since: Date.now() - 11 * DAY,
      resumeAt: nextDate(1, 2),
      origin: "bonus versé en janvier",
      quote: "Le poste m’intéresse, mais mon bonus est versé en janvier. Recontactez-moi en février ?",
      status: "active",
      steps: defaultSteps("Samir", nextDate(1, 2), "Directeur·rice financier", "Paris"),
    },
    {
      id: "rel-emma",
      campaignId: "responsable-data",
      candidateId: "rd-emma",
      since: Date.now() - 5 * DAY,
      resumeAt: nextDate(2, 1),
      origin: "« pas cette année »",
      quote: "Merci, mais pas cette année : je viens de lancer un gros chantier.",
      status: "active",
      steps: defaultSteps("Emma", nextDate(2, 1), "Responsable data", "Lyon"),
    },
  ];
}
