import { firstName } from "../../../../packages/socle/domaine/data/campaign";
import type { Interview, InterviewReport, Question, ReportItem, TranscriptLine } from "../../../../packages/socle/domaine/data/pipeline/types";
import { fullName, member } from "../../../../packages/socle/domaine/data/team";
import type { Campaign, Candidate } from "../../../../packages/socle/domaine/data/types";
import { CURRENT_USER } from "../../../../packages/socle/domaine/data/user";
import { seeded } from "../../../scoring/domaine/candidates";
import { profileOf } from "../../../../packages/socle/domaine/profiles";
import { capitalize } from "../../../../packages/socle/domaine/beta/format";
import { isFieldMissing, techsIn } from "./portrait";

// Simulated interview (08b) and the assistant's report (09). The dialogue is built from the
// trame and the candidate's profile, deterministic per interview; each answer carries what
// the report will say about it, so every point of the report links to its passage.

export interface ScriptLine {
  who: string;
  text: string;
  questionId?: string;
  /** The candidate's answer that the report links to. */
  answer?: boolean;
}

export interface Finding {
  questionId: string;
  label: string;
  text: string;
  verdict?: string;
  reserve?: { topic: string; detail: string };
}

export interface Script {
  lines: ScriptLine[];
  findings: Finding[];
}

const PLATFORMS = ["Databricks", "Snowflake", "Spark", "AWS", "GCP"];
const ORDINAL: Record<number, string> = { 2: "deuxième", 3: "troisième" };

function lowerFirst(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

interface Answer {
  a1: string;
  follow?: string;
  a2?: string;
  finding: Omit<Finding, "questionId">;
}

function answerFor(question: Question, i: Interview, c: Campaign, x: Candidate): Answer {
  const rnd = seeded(`script:${i.id}:${question.text}`);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const p = profileOf(x);
  const team = pick(["quatre", "cinq", "six", "huit"]);
  const preavis = pick(["un mois", "deux mois", "trois mois"]);
  const verified = (label: string) => (isFieldMissing(c, label) ? "Vérifié pendant l’entretien" : "Correspond");
  const techs = techsIn(question.text);
  const tag = question.tag;

  if (tag === "Séniorité") {
    const years = Number(p.experiences[0]?.summary.match(/(\d+) ans/)?.[1] ?? Math.min(x.years, 4));
    return {
      a1: `J’ai rejoint ${x.company} il y a ${years} ans. On partait de presque rien : j’ai commencé par écouter les équipes métier, puis on a posé les bases, une brique après l’autre.`,
      follow: "Et aujourd’hui, combien de personnes travaillent avec vous ?",
      a2: `${capitalize(team)} personnes. J’en ai recruté la plupart.`,
      finding: { label: "Séniorité", text: `${x.years} ans d’expérience, dont ${years} chez ${x.company} ; travaille aujourd’hui avec ${team} personnes.`, verdict: "Correspond" },
    };
  }
  if (techs.length) {
    const base = techsIn(c.fields.skills).map((t) => t.toLowerCase());
    const outside = techs.filter((t) => !base.includes(t.toLowerCase()));
    if (!outside.length) {
      const tech = techs[0];
      const since = pick(["deux", "trois", "quatre"]);
      return {
        a1: `${capitalize(tech)}, au quotidien depuis ${since} ans : c’est devenu la base de notre façon de travailler.`,
        finding: { label: "Compétences", text: `${tech} au quotidien depuis ${since} ans.`, verdict: "Correspond" },
      };
    }
    const known = p.skills.tech.map((t) => t.toLowerCase());
    const tech = outside.find((t) => known.includes(t.toLowerCase())) ?? outside[outside.length - 1];
    return {
      a1: `${tech}, oui, côté usage, au quotidien. La mise en place était gérée par une autre équipe.`,
      follow: "Et si vous deviez la mener vous-même, par où commenceriez-vous ?",
      a2: "Par les usages : quelles équipes, quelles données, quels délais. L’outil vient après.",
      finding: {
        label: "Compétences",
        text: `${tech} utilisé, jamais mis en place.`,
        verdict: "Correspond en partie",
        reserve: { topic: PLATFORMS.includes(tech) ? "les plateformes" : tech, detail: `${tech} utilisé, jamais mis en place` },
      },
    };
  }
  switch (tag) {
    case "Compétences":
      return {
        a1: "Au quotidien, oui. J’ai construit la plupart de nos outils moi-même avant de les confier à l’équipe.",
        finding: { label: "Compétences", text: "Pratique quotidienne, illustrée par des exemples concrets.", verdict: "Correspond" },
      };
    case "Diplôme": {
      const edu = p.education[0];
      const year = edu?.period.match(/(\d{4})\s*$/)?.[1] ?? "2014";
      const before = p.experiences[1]?.company ?? x.company;
      return {
        a1: `J’ai un ${lowerFirst(edu?.title ?? "master")}, terminé en ${year}, et ensuite j’ai rejoint ${before}.`,
        finding: { label: "Diplôme", text: `${edu?.title ?? "Master"}, obtenu en ${year}.`, verdict: verified("Diplôme") },
      };
    }
    case "Type de contrat":
      return {
        a1: `Je cherche un ${c.fields.contract ?? "CDI"}. J’ai ${preavis} de préavis, ce qui reste raisonnable.`,
        finding: { label: "Type de contrat", text: `Cherche un ${c.fields.contract ?? "CDI"}, préavis de ${preavis}.`, verdict: verified("Type de contrat") },
      };
    case "Langues":
      return {
        a1: "Tous les jours : une partie de nos équipes travaille depuis Londres, et les comités se tiennent en anglais.",
        finding: { label: "Langues", text: `Anglais ${p.facts.english}, utilisé au quotidien.`, verdict: verified("Langues") },
      };
    case "Localisation":
      return {
        a1: x.location ? `Je vis à ${x.location}, c’est idéal pour moi. Deux jours de télétravail me conviendraient bien.` : `Je peux travailler depuis ${c.fields.location ?? "vos bureaux"} sans difficulté.`,
        finding: { label: "Localisation", text: x.location ? `Basé·e à ${x.location}.` : "Mobile.", verdict: verified("Localisation") },
      };
    case "Motivation":
      return {
        a1: `J’aimerais encadrer une équipe plus large, dans une structure plus établie. Chez ${x.company}, j’ai construit ce que je voulais construire.`,
        finding: { label: "Motivation", text: "Veut encadrer une équipe plus large, dans une structure plus établie." },
      };
    case "Management":
      return {
        a1: `J’encadre ${team} personnes aujourd’hui. Mon rôle, c’est de les faire grandir et de protéger leur temps.`,
        finding: { label: "Management", text: `Encadre ${team} personnes ; un management tourné vers la progression de chacun.`, verdict: "Correspond" },
      };
    case "Équipe":
      return {
        a1: "En commençant par écouter : je passerais mes premières semaines avec chacun, avant de changer quoi que ce soit.",
        finding: { label: "Équipe", text: "Veut d’abord écouter l’équipe avant de changer quoi que ce soit.", verdict: "Correspond" },
      };
    case "Projection":
      return {
        a1: "Comprendre les usages qui comptent le plus, puis livrer vite un premier résultat visible. La feuille de route viendra ensuite.",
        finding: { label: "Projection", text: "Priorité aux usages et à un premier résultat rapide." },
      };
    case "Rémunération": {
      const fixed = Math.round((40 + x.years * 4) / 5) * 5;
      return {
        a1: `Je suis aujourd’hui autour de ${fixed} k€ fixes, et je vise une progression raisonnable.`,
        finding: { label: "Rémunération", text: `Autour de ${fixed} k€ fixes aujourd’hui ; vise une progression raisonnable.` },
      };
    }
    case "Conditions":
      return {
        a1: `J’ai ${preavis} de préavis. Je peux en parler à mon employeur dès que les choses sont claires.`,
        finding: { label: "Conditions", text: `Préavis de ${preavis}.` },
      };
    case "Calendrier":
      return {
        a1: "J’ai un autre processus en cours, à un stade moins avancé. Je préfère vous le dire franchement.",
        finding: { label: "Calendrier", text: "Un autre processus en cours, moins avancé." },
      };
    case "Questions":
      return {
        a1: "Oui : comment l’équipe est organisée aujourd’hui, et qui seraient mes premiers interlocuteurs.",
        finding: { label: "Questions", text: "Questions précises sur l’organisation de l’équipe." },
      };
    default:
      return {
        a1: "Je dirais que c’est surtout une affaire de méthode : écouter, prioriser, puis livrer vite quelque chose d’utile.",
        finding: { label: capitalize(tag || "Autre"), text: "Réponse argumentée, à relire dans la transcription." },
      };
  }
}

/** The whole dialogue of the interview, from the trame. */
export function interviewScript(i: Interview, c: Campaign, x: Candidate): Script {
  const me = CURRENT_USER.firstName;
  const first = firstName(x.name);
  const interviewer = i.interviewerId !== "pierre" ? member(i.interviewerId) : undefined;
  const other = interviewer?.firstName ?? me;
  const duration = i.minutes === 60 ? "une heure" : `${i.minutes} minutes`;
  const lines: ScriptLine[] = [];
  const findings: Finding[] = [];

  lines.push({
    who: me,
    text:
      i.n === 1
        ? `Bonjour ${first}, merci d’avoir pris ce temps.${interviewer ? ` Je suis avec ${fullName(interviewer)}, ${interviewer.title}.` : ""} Nous avons prévu ${duration}.`
        : `Bonjour ${first}, merci de nous retrouver pour ce ${ORDINAL[i.n]} entretien.`,
  });
  lines.push({ who: first, text: "Bonjour, merci à vous. Avec plaisir." });

  i.questions.forEach((question, k) => {
    if (!question.text.trim()) return;
    const asker = k % 2 === 0 ? me : other;
    const echo = asker === me ? other : me;
    const a = answerFor(question, i, c, x);
    lines.push({ who: asker, text: question.text, questionId: question.id });
    lines.push({ who: first, text: a.a1, questionId: question.id, answer: true });
    if (a.follow && a.a2) {
      lines.push({ who: echo, text: a.follow, questionId: question.id });
      lines.push({ who: first, text: a.a2, questionId: question.id });
    }
    findings.push({ questionId: question.id, ...a.finding });
  });

  lines.push({ who: me, text: `Merci ${first}. Nous revenons vers vous très vite pour la suite.` });
  lines.push({ who: first, text: "Merci à vous, à bientôt." });
  return { lines, findings };
}

/** The report, written from what was actually transcribed. Status « writing »: it appears progressively. */
export function buildReport(i: Interview, x: Candidate, script: Script, transcript: TranscriptLine[]): InterviewReport {
  const first = firstName(x.name);
  const total = i.questions.filter((q) => q.text.trim()).length;
  const covered = script.findings.filter((f) => transcript.some((l) => l.questionId === f.questionId));
  const atOf = (questionId: string) => {
    const answer = script.lines.find((l) => l.questionId === questionId && l.answer);
    return transcript.find((l) => l.questionId === questionId && answer && l.text === answer.text)?.t ?? transcript.find((l) => l.questionId === questionId)?.t;
  };

  // One row per criterion: answers on the same criterion are merged, the reserve wins.
  const rows: (ReportItem & { partial: boolean })[] = [];
  for (const f of covered) {
    const at = atOf(f.questionId);
    const partial = f.verdict === "Correspond en partie";
    const row = rows.find((r) => r.label === f.label);
    if (!row) {
      rows.push({ label: f.label, text: f.text, at, verdict: f.verdict, partial });
      continue;
    }
    row.text = `${row.text} ${f.text}`;
    if (partial && !row.partial) {
      row.verdict = f.verdict;
      row.at = at;
      row.partial = true;
    }
  }

  const reserve = covered.find((f) => f.reserve)?.reserve;
  const complete = covered.length >= total;
  let summary: string;
  let emphasis: string | undefined;
  if (!covered.length) {
    summary = "Entretien trop court pour un compte rendu complet. Aucun sujet de la trame n’a été abordé.";
  } else {
    const opening = complete ? "Entretien solide." : `Entretien écourté : ${covered.length} sujets sur ${total} abordés.`;
    if (reserve) {
      emphasis = `une réserve sur ${reserve.topic}`;
      summary = `${opening} ${first} confirme les attendus du portrait, avec ${emphasis} : ${lowerFirst(reserve.detail)}.`;
    } else {
      summary = `${opening} ${first} confirme les attendus du portrait, sans réserve à ce stade.`;
    }
  }
  return {
    status: "writing",
    summary,
    emphasis,
    items: rows.map((r) => ({ label: r.label, text: r.text, at: r.at, verdict: r.verdict })),
    source: "transcript",
    startedAt: Date.now(),
  };
}

/** Without recording (refused) or when the transcription failed: written from the trame and the notes. */
export function reportFromNotes(i: Interview, status: InterviewReport["status"] = "writing"): InterviewReport {
  const asked = i.questions.filter((q) => q.text.trim());
  const covered = asked.filter((q) => q.covered);
  const summary = i.notes.trim()
    ? `Compte rendu rédigé à partir de vos notes, sans transcription. ${covered.length} sujets sur ${asked.length} abordés.`
    : `Compte rendu rédigé sans transcription ni notes. ${covered.length} sujets sur ${asked.length} abordés.`;
  return {
    status,
    summary,
    emphasis: i.notes.trim() ? "à partir de vos notes" : "sans transcription ni notes",
    items: asked.map((q) => ({ label: capitalize(q.tag || "Autre"), text: q.short ?? q.text, verdict: q.covered ? "Abordé pendant l’entretien" : "Non abordé" })),
    source: "notes",
    startedAt: Date.now(),
  };
}
