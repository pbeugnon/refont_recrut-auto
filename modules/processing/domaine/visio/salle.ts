// The Speedway video room of an interview (08b). Its name is the only key to it: the recruiter's
// link to the candidate carries it, so it is long and random (never the candidate's name).

export type VisioRole = "recruteur" | "candidat";

/** Messages sent over the room's data channel (reliable). */
export type VisioMessage =
  /** The recruiter asks for the recording (« Demander l’accord »). */
  | { type: "accord?"; recruteur: string }
  /** The candidate's answer. */
  | { type: "accord"; ok: boolean }
  /** The recruiter ended the interview. */
  | { type: "fin" }
  /** The recruiter lets the candidate in from the waiting room: the candidate's camera and micro go live. */
  | { type: "entrer" }
  /** The candidate, in the waiting room: what their own test shows (sent again on each change). */
  | { type: "pret"; micro: boolean; camera: boolean };

const ROOM = /^spw-[a-z0-9]{6,40}-[a-z0-9]{10,24}$/;

export function isRoomName(name: string): boolean {
  return ROOM.test(name);
}

/** « spw-<interview>-<16 random characters> ». */
export function newRoomName(interviewId: string, random: () => number = Math.random): string {
  const id = interviewId.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40).padEnd(6, "0");
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  let key = "";
  for (let k = 0; k < 16; k++) key += alphabet[Math.floor(random() * alphabet.length)];
  return `spw-${id}-${key}`;
}

/**
 * What the candidate's waiting room shows (08b, maquette 48): carried by the link itself, after
 * « # », so it never reaches a server and needs no storage. Only what the candidate may read:
 * their first name, the job, the company and the people they will meet.
 */
export interface SalleInfo {
  /** Candidate's first name (« Bonjour Sarah »). */
  prenom: string;
  poste: string;
  entreprise: string;
  /** Scheduled start (ms) and length (min). */
  debut: number;
  minutes: number;
  /** n of the interview (1 to 3). */
  n: number;
  /** Who leads the room (lets the candidate in), then the other people present. */
  equipe: { nom: string; titre: string }[];
  /** The company's short presentation (Profil entreprise). */
  presentation?: string;
  lieu?: string;
  contrat?: string;
  secteur?: string;
}

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

function toBase64Url(text: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(code: string): string {
  const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Reads « #i=… » of the candidate's link; undefined when absent or not well formed. */
export function readSalleInfo(hash: string): SalleInfo | undefined {
  const code = /(?:^#|&)i=([A-Za-z0-9_-]+)/.exec(hash)?.[1];
  if (!code) return undefined;
  try {
    const o = JSON.parse(fromBase64Url(code)) as Record<string, unknown>;
    const equipe = (Array.isArray(o.equipe) ? o.equipe : [])
      .slice(0, 4)
      .map((p) => ({ nom: clip((p as Record<string, unknown>)?.nom, 60), titre: clip((p as Record<string, unknown>)?.titre, 60) }))
      .filter((p) => p.nom);
    const info: SalleInfo = {
      prenom: clip(o.prenom, 40),
      poste: clip(o.poste, 80),
      entreprise: clip(o.entreprise, 60),
      debut: typeof o.debut === "number" && Number.isFinite(o.debut) ? o.debut : 0,
      minutes: typeof o.minutes === "number" && o.minutes > 0 && o.minutes <= 240 ? Math.round(o.minutes) : 45,
      n: o.n === 2 || o.n === 3 ? o.n : 1,
      equipe,
      ...(clip(o.presentation, 400) ? { presentation: clip(o.presentation, 400) } : {}),
      ...(clip(o.lieu, 60) ? { lieu: clip(o.lieu, 60) } : {}),
      ...(clip(o.contrat, 30) ? { contrat: clip(o.contrat, 30) } : {}),
      ...(clip(o.secteur, 60) ? { secteur: clip(o.secteur, 60) } : {}),
    };
    return info.prenom && info.entreprise ? info : undefined;
  } catch {
    return undefined;
  }
}

/** The candidate's page, on the same site; with `info`, their waiting room is personalised. */
export function candidateLink(origin: string, room: string, info?: SalleInfo): string {
  const base = `${origin.replace(/\/+$/, "")}/visio/${room}`;
  return info ? `${base}#i=${toBase64Url(JSON.stringify(info))}` : base;
}

export function parseMessage(raw: string): VisioMessage | undefined {
  try {
    const m = JSON.parse(raw) as Partial<VisioMessage> & Record<string, unknown>;
    if (m.type === "accord?" && typeof m.recruteur === "string") return { type: "accord?", recruteur: m.recruteur.slice(0, 60) };
    if (m.type === "accord" && typeof m.ok === "boolean") return { type: "accord", ok: m.ok };
    if (m.type === "fin") return { type: "fin" };
    if (m.type === "entrer") return { type: "entrer" };
    if (m.type === "pret" && typeof m.micro === "boolean" && typeof m.camera === "boolean") return { type: "pret", micro: m.micro, camera: m.camera };
  } catch {
    /* not ours */
  }
  return undefined;
}
