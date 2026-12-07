import { NOTE_TAKER, type AgendaMeeting, type ClientFacts, type MeetingPerson, type MeetingRun } from "../data/meeting";
import { dayDiff, formatDayLong, formatTime } from "../../../../packages/socle/domaine/dates";
import type { BaseClient } from "../../../sourcing/domaine/base/types";
import { joinFr } from "../../../../packages/socle/domaine/transverse/text";
import { DEMO_DURATION } from "./script";

// Speedway 01c → 01e · the sentences of the scoping meeting screens, built from the agenda, the
// base and the recording. French, as in the mockups 11-01c, 12-01d and 13-01e.

export function capitalize(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase("fr") + s.slice(1) : s;
}

/** « Hélène » from « Hélène Vasseur » (the name as written, nothing inferred from it). */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** A job title inside a sentence: « Responsable data » → « responsable data », « DSI adjointe » kept. */
function inSentence(role: string): string {
  const first = role.split(/\s+/)[0] ?? "";
  return first.length > 1 && first === first.toLocaleUpperCase("fr") ? role : role.charAt(0).toLocaleLowerCase("fr") + role.slice(1);
}

/** « Mardi 24 novembre, 10 h 00 · 45 min · Microsoft Teams · trouvée dans votre agenda Outlook ». */
export function meetingWhen(m: AgendaMeeting): string {
  return [
    `${capitalize(formatDayLong(m.start))}, ${formatTime(m.start)}`,
    m.durationMin ? `${m.durationMin} min` : undefined,
    m.channel,
    m.fromOutlook ? "trouvée dans votre agenda Outlook" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

function personWith(p: MeetingPerson, org: string): string {
  if (p.memberId || p.org) return `${p.name} (${p.memberId ? org : p.org})`;
  return p.role ? `${p.name} (${inSentence(p.role)})` : p.name;
}

/** « Avec Hélène Vasseur (DSI adjointe), Thomas Roux (responsable data) et Marc Dupuis (Diametral) ». */
export function withLine(m: AgendaMeeting, org: string): string | undefined {
  if (m.participants.length === 0) return undefined;
  return `Avec ${joinFr(m.participants.map((p) => personWith(p, org)))}`;
}

/** « à 10 h 00 » today, « lundi 7 décembre à 14 h 30 » another day. */
export function atWhen(ts: number): string {
  return dayDiff(ts) === 0 ? `à ${formatTime(ts)}` : `${formatDayLong(ts)} à ${formatTime(ts)}`;
}

/** « Speedway rejoindra la réunion Teams à 10 h 00 sous le nom « Speedway · prise de notes ». » */
export function noteTakerSentence(start: number): string {
  return `Speedway rejoindra la réunion Teams ${atWhen(start)} sous le nom « ${NOTE_TAKER} ».`;
}

/** The client's participants, who are asked for their consent. */
export function externalsOf(m: AgendaMeeting | undefined): MeetingPerson[] {
  return m?.participants.filter((p) => p.external) ?? [];
}

/** « Hélène Vasseur et Thomas Roux ont accepté l’enregistrement à 10 h 02. » */
export function consentSentence(m: AgendaMeeting | undefined, at: number): string {
  const people = externalsOf(m).map((p) => p.name);
  if (people.length === 0) return `Les participants ont accepté l’enregistrement à ${formatTime(at)}.`;
  return `${joinFr(people)} ${people.length > 1 ? "ont" : "a"} accepté l’enregistrement à ${formatTime(at)}.`;
}

/**
 * 01c reopened: where the recording of an agenda meeting already stands (« Enregistrement déjà
 * programmé à 15 h 45 »). A meeting played to its end without « Terminer » is over, not « en cours ».
 */
export function runSentence(run: MeetingRun): string {
  if ((run.status === "live" || run.status === "paused") && run.elapsed >= DEMO_DURATION) return "Réunion terminée · fiche à préparer";
  if (run.status === "live") return "Enregistrement en cours";
  if (run.status === "paused") return "Enregistrement en pause";
  if (run.status === "done") return run.sentForValidationAt ? "Réunion enregistrée · fiche envoyée pour validation" : "Réunion enregistrée · fiche pré-remplie à valider";
  return run.scheduledAt !== undefined ? `Enregistrement déjà programmé ${atWhen(run.scheduledAt)}` : "Enregistrement déjà programmé";
}

/** The client participant who validates the fiche (01e): the lead, else the first external. */
export function validatorOf(m: AgendaMeeting | undefined): MeetingPerson | undefined {
  const externals = externalsOf(m);
  return externals.find((p) => p.lead) ?? externals[0];
}

// ---------- 01c « Ce que l’on sait déjà du client » ----------

const MONTH_YEAR = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });

/** Feminine head nouns of the base's mission titles (« une migration », « une refonte »…). */
const FEMININE = /(tion|sion|ure|ise|té|ée|onte|forme|ie)$/u;

/** « une migration de reporting » from « Mission migration de reporting · Caisse Rhodanienne ». */
function missionPhrase(title: string, kind: "cdi" | "mission"): string {
  const subject = title
    .replace(/\s+·\s+.*$/u, "")
    .replace(/^mission\s+/iu, "")
    .trim();
  if (kind === "cdi") return `le recrutement « ${subject} »`;
  const lower = subject.charAt(0).toLocaleLowerCase("fr") + subject.slice(1);
  const head = (lower.split(/\s+/)[0] ?? "").toLocaleLowerCase("fr");
  const feminine = FEMININE.test(head) || head === "api";
  return `${feminine ? "une" : "un"} ${lower}`;
}

/** The facts the base gives (only those it has). */
export function factsOfBase(c: BaseClient): ClientFacts {
  const top = c.missions[0];
  return {
    ...(c.sector ? { sector: c.sector.charAt(0).toLocaleLowerCase("fr") + c.sector.slice(1) } : {}),
    ...(c.clientSince ? { clientSince: c.clientSince } : {}),
    ...(c.missions.length ? { missions: { count: c.missions.length, highlight: top ? missionPhrase(top.title, top.kind) : undefined, year: top?.year } } : {}),
    ...(c.lastScoping ? { lastScoping: c.lastScoping } : {}),
  };
}

export interface ClientCardText {
  headline: string;
  detail?: string;
}

/**
 * The card of 01c: each fact from the base when it has it, else from the agenda of the demo.
 * Nothing known at all: « Premier cadrage avec ce client. ».
 */
export function clientCardText(name: string, base: ClientFacts | undefined, known: ClientFacts | undefined, org: string): ClientCardText {
  // The base files a regional bank under « banque »: the more precise wording known for this client wins.
  const sector =
    base?.sector && known?.sector?.toLocaleLowerCase("fr").startsWith(base.sector.toLocaleLowerCase("fr")) ? known.sector : (base?.sector ?? known?.sector);
  const since = base?.clientSince ?? known?.clientSince;
  const missions = base?.missions ?? known?.missions;
  const last = base?.lastScoping ?? known?.lastScoping;
  const headline = [name, sector, since ? `client depuis ${since}` : undefined].filter(Boolean).join(" · ");

  const sentences: string[] = [];
  if (missions && missions.count > 0) {
    const n = missions.count;
    const what = missions.highlight ? `${missions.highlight}${missions.year ? ` en ${missions.year}` : ""}` : undefined;
    if (n === 1) sentences.push(what ? `1 mission passée avec ${org} : ${what}.` : `1 mission passée avec ${org}.`);
    else sentences.push(what ? `${n} missions passées avec ${org}, dont ${what}.` : `${n} missions passées avec ${org}.`);
  }
  if (last) sentences.push(`Dernier cadrage : ${MONTH_YEAR.format(last.at)}${last.with ? `, avec ${last.with}` : ""}.`);
  if (!sector && !since && sentences.length === 0) return { headline: name, detail: "Premier cadrage avec ce client." };
  return { headline, detail: sentences.join(" ") || undefined };
}
