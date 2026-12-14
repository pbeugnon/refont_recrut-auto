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
    "- Français sobre, phrases courtes, pas de superlatifs. Garde les mots du candidat pour les faits (chiffres, outils, dates).",
    "- Ne déduis jamais le genre de la personne : écris son prénom.",
    `- verdict : l’un de ${VERDICTS.map((v) => `« ${v} »`).join(", ")}, par rapport à ce que le poste attend.`,
    "- at : l’horodatage « mm:ss » de la ligne de transcription qui appuie la rubrique.",
    "Réponds en JSON : {",
    '  "summary": "2 phrases : l’avis d’ensemble, puis la réserve principale s’il y en a une",',
    '  "emphasis": "la partie de summary à mettre en gras (la réserve), ou \\"\\"",',
    '  "items": [{ "label": "thème de la trame", "text": "ce que le candidat a dit, 1 à 2 phrases", "at": "mm:ss", "verdict": "…" }],',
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

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** Keeps only what is well formed, and only passages that exist in the transcript. */
export function parseReport(raw: unknown, r: ReportRequest, now: number): ReportAnswer {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const times = new Set(r.transcript.map((l) => l.t));
  const ids = new Set(r.questions.map((q) => q.id));
  const items: ReportItem[] = (Array.isArray(o.items) ? o.items : [])
    .slice(0, 12)
    .map((it): ReportItem | undefined => {
      const x = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
      const label = str(x.label, 60);
      const text = str(x.text, 400);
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
  const summary = str(o.summary, 600) || "Compte rendu rédigé à partir de la transcription.";
  const emphasis = str(o.emphasis, 200);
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
