// Pieces shared by the domains of the catalogue: lines, conditions, common points and the
// questions every domain can ask (deadline, free answers, « Je ne sais pas »).

import type { CommonPoint, Fit, NeedSection, Provenance, TargetProfile } from "../../../../data/need";
import { yearsOf } from "../roles";
import { cap, clean, norm } from "../text";
import type { AnswerSpec, Ctx, DecideEffect, LastEffect, LineDraft, QuestionSpec, TargetSpec } from "../types";

export function line(key: string, label: string, value: string, provenance: Provenance, section: NeedSection = "mission"): LineDraft {
  return { key, label, value, provenance, section };
}

export interface TargetInput {
  id: string;
  title: string;
  pitch: string;
  risk: string;
  fit: Fit;
  /** Roles of the base (src/lib/scoping/need/roles.ts) and, optionally, skills they must have one of. */
  roles: string[];
  skills?: string[];
  /** Minimum years of the profile (marker on the experience bar). */
  min: number;
  /** Typical years of its profiles (default: the years of its roles in the base). */
  typical?: [number, number];
  /** [shown in base for the track's range, market total]. */
  count: [number, number];
  checked?: boolean;
  /** « plan B » pill (true), or its text. */
  planB?: true | string;
  tag?: TargetProfile["tag"];
  naive?: boolean;
  alias?: RegExp;
  /** 01b card: experience, « Doit savoir », caveat text, caveat label (default « Point de vigilance »). */
  card?: [string, string, string, ("Ne cherche pas" | "Point de vigilance")?];
}

/** A target profile of the catalogue; checked when it fits (3 or 4) and is neither a plan B nor the title asked. */
export function target(t: TargetInput): TargetSpec {
  const tag = t.tag ?? (t.planB ? { kind: "planB" as const, text: t.planB === true ? "plan B" : t.planB } : undefined);
  return {
    id: t.id,
    title: t.title,
    pitch: t.pitch,
    risk: t.risk,
    fit: t.fit,
    inBase: t.count[0],
    total: t.count[1],
    checked: t.checked ?? (!t.planB && !t.naive && t.fit >= 3),
    ...(tag ? { tag } : {}),
    minYears: t.min,
    typicalYears: t.typical ?? yearsOf(t.roles),
    query: { roles: t.roles, ...(t.skills ? { skills: t.skills } : {}) },
    ...(t.card ? { card: { experience: t.card[0], mustKnow: t.card[1], caveat: { label: t.card[3] ?? "Point de vigilance", text: t.card[2] } } } : {}),
    ...(t.alias ? { alias: t.alias } : {}),
    ...(t.naive ? { naive: true } : {}),
  };
}

/** « chez une banque », or nothing. */
export function clientIn(ctx: Ctx): string {
  return ctx.client ? ` chez ${ctx.client.inSentence}` : "";
}

/** « d’une banque », or nothing (with its leading space). */
export function clientOfPhrase(ctx: Ctx): string {
  return ctx.client ? ` ${ctx.client.of}` : "";
}

/** The said technologies among `among`, in the order they were said. */
export function saidTech(ctx: Ctx, among: string[]): string[] {
  return ctx.tech.filter((t) => among.includes(t));
}

/** A line of the need, said or deduced (not a pending question, not « à éclaircir »). */
function known(ctx: Ctx, keys: string[]): boolean {
  return ctx.need.lines.some((l) => keys.includes(l.key) && (l.provenance === "said" || l.provenance === "deduced"));
}

export function knowsDuration(ctx: Ctx): boolean {
  return ctx.conditions.some((c) => c.key === "duree" || c.key === "echeance") || known(ctx, ["duree", "echeance", "dureeLieu"]);
}

// « location » and « contract » are the lines of a reused fiche (01·0 « Reprendre », needFromFields).
export function knowsPlace(ctx: Ctx): boolean {
  return ctx.conditions.some((c) => c.key === "lieu" || c.key === "rythme") || known(ctx, ["lieu", "rythme", "dureeLieu", "location"]);
}

export function isPermanent(ctx: Ctx): boolean {
  const said =
    ctx.conditions.find((c) => c.key === "contrat")?.value ?? ctx.need.lines.find((l) => l.key === "contrat" || l.key === "contract")?.value;
  return !!said && /^cdi$/i.test(said.trim());
}

/** The unclear « Durée et lieu » line of 01 when nothing was said about them yet. */
export function conditionsLine(ctx: Ctx): LineDraft | undefined {
  if (ctx.need.lines.some((l) => ["dureeLieu", "duree", "lieu", "rythme", "location"].includes(l.key))) return undefined;
  const duration = knowsDuration(ctx) || isPermanent(ctx);
  const place = knowsPlace(ctx);
  if (!duration && !place) return line("dureeLieu", "Durée et lieu", "Non abordés", "unclear");
  if (!place) return line("lieu", "Lieu", "Non abordé", "unclear");
  if (!duration) return line("duree", "Durée", "Non abordée", "unclear");
  return undefined;
}

/** « Durée et lieu à préciser » for « Commun aux N profils ». */
export function conditionsToClarify(ctx: Ctx): CommonPoint[] {
  const duration = knowsDuration(ctx) || isPermanent(ctx);
  const place = knowsPlace(ctx);
  if (!duration && !place) return [{ text: "Durée et lieu à préciser", kind: "toClarify" }];
  if (!place) return [{ text: "Lieu à préciser", kind: "toClarify" }];
  if (!duration) return [{ text: "Durée à préciser", kind: "toClarify" }];
  return [];
}

/** « Secteur banque · apprécié ». */
export function sectorPoint(ctx: Ctx): CommonPoint[] {
  return ctx.client?.sector ? [{ text: `Secteur ${ctx.client.sector} · apprécié`, kind: "appreciated" }] : [];
}

/** Languages said, else the default of the domain (« Anglais professionnel »), a plus since nobody asked for it (03-01b). */
export function languagePoints(ctx: Ctx, fallback?: string): CommonPoint[] {
  if (ctx.languages.length) return ctx.languages.map((text) => ({ text }));
  return fallback ? [{ text: fallback, kind: "appreciated" }] : [];
}

export function unknownAnswer<E>(effect: E): AnswerSpec<E> {
  return { id: "unknown", label: "Je ne sais pas", unknown: true, effect };
}

/** A typed answer to a deciding question that matches no choice: the order stays, the words are kept. */
export function freeDecide(key: string, label: string, can: string): (text: string) => DecideEffect {
  return (text) => ({
    reply: "C’est noté. Je garde cet ordre : il tient avec ce que vous me dites.",
    lines: [line(key, label, cap(clean(text)), "said")],
    can,
  });
}

/** A typed answer to a last question: stored as said. */
export function freeLast(): (text: string) => LastEffect {
  return (text) => ({ ack: "C’est noté.", line: { value: cap(clean(text)), provenance: "said" } });
}

/** Negations, for the answers that say yes. */
export const NOT = "^(?!.*\\b(pas|non|plutot pas|jamais|aucun|aucune)\\b)";

/**
 * « Dernier point : l’échéance « avant l’été » est-elle impérative ? » when a deadline was said,
 * « y a-t-il une date butoir ? » otherwise.
 */
export function deadlineQuestion(id: string, ctx: Ctx): QuestionSpec<LastEffect> {
  const said = ctx.conditions.find((c) => c.key === "echeance")?.value ?? ctx.need.lines.find((l) => l.key === "echeance" && l.provenance === "said")?.value;
  if (said) {
    const lower = said.charAt(0).toLocaleLowerCase("fr") + said.slice(1);
    return {
      id,
      ask: `l’échéance « ${lower} » est-elle impérative ?`,
      line: line("echeance", "Échéance", `${said} : impératif, ou souhaité ?`, "asking", "conditions"),
      answers: [
        {
          id: "strict",
          label: "Oui, impérative",
          match: new RegExp(`${NOT}.*(imperati|obligatoire|ferme|oui|absolument|engage|contrat|salon|lancement|indispensable)`),
          effect: {
            ack: `C’est noté : **${lower}, impératif**.`,
            line: { value: `${said}, impératif`, provenance: "said" },
            common: { point: { text: "A déjà livré sous une échéance courte" }, at: "end" },
            evolution: { from: `« ${said} »`, to: "Date impérative, confirmée par vous" },
          },
        },
        {
          id: "soft",
          label: "Non, souhaitée",
          match: /(souhait|non|flexible|souple|ideal|si possible|pas imperati|n'est pas|on peut decaler|decalable)/,
          effect: { ack: `C’est noté : **${lower}** est souhaité, pas impératif.`, line: { value: `${said}, souhaité`, provenance: "said" } },
        },
        unknownAnswer<LastEffect>({
          ack: "D’accord, je note **l’échéance à confirmer avec le client**.",
          line: { value: `${said}, à confirmer avec le client`, provenance: "unclear" },
          toClarify: `${said} : impératif ou non`,
        }),
      ],
      free: freeLast(),
    };
  }
  return {
    id,
    ask: "y a-t-il une date butoir ?",
    line: line("echeance", "Échéance", "Date butoir ?", "asking", "conditions"),
    answers: [
      {
        id: "strict",
        label: "Oui, une date imposée",
        match: new RegExp(`${NOT}.*(oui|impose|butoir|date|avant|d'ici|fin de|imperati|echeance)`),
        effect: {
          ack: "C’est noté : **une date imposée**. Je l’ajoute aux points à clarifier pour en avoir le jour exact.",
          line: { value: "Date imposée, jour à préciser", provenance: "said" },
          toClarify: "La date butoir exacte",
          common: { point: { text: "A déjà tenu une échéance imposée" }, at: "end" },
        },
      },
      {
        id: "none",
        label: "Non, pas de date",
        match: /(non|pas de date|aucune|pas d'echeance|libre|souple|pas presse)/,
        effect: { ack: "C’est noté : **pas de date imposée**.", line: { value: "Pas de date imposée", provenance: "said" } },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **l’échéance à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "L’échéance",
      }),
    ],
    free: freeLast(),
  };
}

/** Is the requested title this profile? (« PO » → PO classique). */
export function asks(ctx: Ctx, alias: RegExp): boolean {
  return !!ctx.requested && alias.test(norm(ctx.requested.title));
}

/** Does the conversation say it (normalised words)? */
export function says(ctx: Ctx, re: RegExp): boolean {
  return re.test(norm(ctx.all));
}

/** « Alors je remonte le profil **Data Manager** en 2ᵉ position : … » with the op that does it. */
export function raise(id: string, title: string, to: number, reason: string, pill: string, extra: Partial<DecideEffect> = {}): DecideEffect {
  const where = to === 1 ? "en tête" : `en ${to}ᵉ position`;
  return {
    reply: `Alors je remonte le profil **${title}** ${where} : ${reason}`,
    ...extra,
    ops: [{ id, to, fit: 4, tag: { kind: "raised", text: `remonté · ${pill}` } }, ...(extra.ops ?? [])],
  };
}

/** « Alors je garde le profil **X** en tête : … » (the order holds; other targets may move). */
export function keep(title: string, reason: string, extra: Partial<DecideEffect> = {}): DecideEffect {
  return { reply: `Alors je garde le profil **${title}** en tête : ${reason}`, ...extra };
}

/** « la personne aura-t-elle une équipe à encadrer ? » */
export function managesQuestion(id: string): QuestionSpec<LastEffect> {
  return {
    id,
    ask: "la personne aura-t-elle une équipe à encadrer ?",
    why: "C’est le dernier point qui change la recherche : avoir déjà encadré devient alors un point commun.",
    line: line("encadrement", "Encadrement", "Une équipe à encadrer ?", "asking"),
    answers: [
      {
        id: "yes",
        label: "Oui, une équipe",
        match: new RegExp(`${NOT}.*(oui|equipe|encadr|manag|personnes|collaborat)`),
        effect: {
          ack: "C’est noté : **une équipe à encadrer**, je l’ajoute aux points communs.",
          line: { value: "Oui, une équipe", provenance: "said" },
          common: { point: { text: "A déjà encadré une équipe" }, at: "afterFirst" },
        },
      },
      {
        id: "no",
        label: "Non, en autonomie",
        match: /(non|autonom|seul|pas d'equipe|aucun|individuel)/,
        effect: { ack: "C’est noté : **un poste en autonomie**.", line: { value: "Non, en autonomie", provenance: "said" } },
      },
      unknownAnswer<LastEffect>({
        ack: "D’accord, je note **l’encadrement à confirmer avec le client**.",
        line: { value: "À confirmer avec le client", provenance: "unclear" },
        toClarify: "Une équipe à encadrer ou non",
      }),
    ],
    free: freeLast(),
  };
}
