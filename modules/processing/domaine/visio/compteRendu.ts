import type { InterviewReport, ReportItem, TranscriptLine } from "../../../../packages/socle/domaine/data/pipeline/types";

// The report of a real interview (08c), written by the assistant from the transcript of the
// Speedway video room. The model only states what the transcript says; every row points to the
// passage it comes from (« mm:ss »). Prompt and parsing live here; the call is in api/compteRendu.ts.

export interface ReportRequest {
  candidat: string;
  poste: string;
  questions: { id: string; text: string; tag: string }[];
  transcript: TranscriptLine[];
  notes: string;
}

export interface ReportAnswer {
  report: InterviewReport;
  /** Questions of the trame the transcript shows were discussed. */
  covered: string[];
}

const VERDICTS = ["Correspond", "Correspond en partie", "Ne correspond pas", "À vérifier"] as const;

export function reportPrompt(): string {
  return [
    "Tu es recruteur senior. Tu rédiges le compte rendu d’un entretien d’embauche à partir de sa transcription.",
    "Règles :",
    "- N’écris que ce que la transcription dit. Aucune supposition, aucun fait ajouté. Si un sujet n’a pas été abordé, ne l’invente pas.",
    "- Français sobre, phrases courtes, pas de superlatifs. Garde les mots de la personne candidate pour les faits (chiffres, outils, dates).",
    "- Ne déduis jamais le genre de la personne : jamais « il », « elle », « le candidat » ni « la candidate », aucun accord au masculin ou au féminin. Écris son prénom, ou une tournure neutre (« a supervisé », « vise »).",
    "- Une rubrique par sujet réellement abordé dans la transcription, dans l’ordre de l’entretien ; label = le thème en deux ou trois mots, majuscule initiale, sans identifiant.",
    `- verdict : l’un de ${VERDICTS.map((v) => `« ${v} »`).join(", ")}, par rapport à ce que le poste attend.`,
    "- at : l’horodatage « mm:ss » de la ligne de transcription qui appuie la rubrique.",
    "Réponds en JSON : {",
    '  "summary": "2 phrases : l’avis d’ensemble, puis la réserve principale s’il y en a une",',
    '  "emphasis": "la partie de summary à mettre en gras (la réserve), ou \\"\\"",',
    '  "items": [{ "label": "thème de la trame", "text": "ce que la personne a dit, reformulé en 1 à 2 phrases avec son prénom, chiffres gardés ; pas de citation à la première personne", "at": "mm:ss", "verdict": "…" }],',
    '  "covered": ["id des questions de la trame réellement abordées"]',
    "}",
  ].join("\n");
}

export function reportUser(r: ReportRequest): string {
  const trame = r.questions.map((q) => `- ${q.id} · ${q.tag} · ${q.text}`).join("\n");
  const lines = r.transcript.map((l) => `[${l.t}] ${l.who} : ${l.text}`).join("\n");
  return [
    `Candidat : ${r.candidat}`,
    `Poste : ${r.poste}`,
    "",
    "Trame de l’entretien :",
    trame || "(aucune)",
    "",
    "Notes du recruteur :",
    r.notes.trim() || "(aucune)",
    "",
    "Transcription :",
    lines,
  ].join("\n");
}

/**
 * Safety net behind the prompt: an id of the trame left in a label (« Compétences (q12) »), and
 * « elle » or « le candidat » used for the candidate, replaced by the first name (« elle » is never impersonal; « il »
 * can be, so it is left to the prompt).
 */
const noId = (t: string) => t.replace(/\s*[([]?\bq\d+\b[)\]]?\s*(·|:|-)?\s*/gi, " ").replace(/\s+/g, " ").trim();
const noElle = (t: string, first: string) =>
  first
    ? t
        .replace(/\b([Ll]e candidat|[Ll]a candidate)\b/g, first)
        .replace(/\b([Qq]u[’'])?[Ee]lle\b/g, (_m, qu: string | undefined) => `${qu ?? ""}${first}`)
    : t;

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** Keeps only what is well formed, and only passages that exist in the transcript. */
export function parseReport(raw: unknown, r: ReportRequest, now: number): ReportAnswer {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const times = new Set(r.transcript.map((l) => l.t));
  const ids = new Set(r.questions.map((q) => q.id));
  const first = r.candidat.trim().split(/\s+/)[0] ?? "";
  const items: ReportItem[] = (Array.isArray(o.items) ? o.items : [])
    .slice(0, 12)
    .map((it): ReportItem | undefined => {
      const x = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
      const label = capitalize(noId(str(x.label, 60)));
      const text = noElle(noId(str(x.text, 400)), first);
      if (!label || !text) return undefined;
      const at = str(x.at, 8);
      const verdict = str(x.verdict, 40);
      return {
        label,
        text,
        ...(times.has(at) ? { at } : {}),
        ...((VERDICTS as readonly string[]).includes(verdict) ? { verdict } : {}),
      };
    })
    .filter((x): x is ReportItem => !!x);
  const summary = noElle(str(o.summary, 600), first) || "Compte rendu rédigé à partir de la transcription.";
  const emphasis = noElle(str(o.emphasis, 200), first);
  return {
    report: {
      status: "writing",
      summary,
      ...(emphasis && summary.includes(emphasis) ? { emphasis } : {}),
      items,
      source: "transcript",
      startedAt: now,
    },
    covered: (Array.isArray(o.covered) ? o.covered : []).filter((id): id is string => typeof id === "string" && ids.has(id)),
  };
}
