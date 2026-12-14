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
  | { type: "fin" };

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

/** The candidate's page, on the same site. */
export function candidateLink(origin: string, room: string): string {
  return `${origin.replace(/\/+$/, "")}/visio/${room}`;
}

export function parseMessage(raw: string): VisioMessage | undefined {
  try {
    const m = JSON.parse(raw) as Partial<VisioMessage> & Record<string, unknown>;
    if (m.type === "accord?" && typeof m.recruteur === "string") return { type: "accord?", recruteur: m.recruteur.slice(0, 60) };
    if (m.type === "accord" && typeof m.ok === "boolean") return { type: "accord", ok: m.ok };
    if (m.type === "fin") return { type: "fin" };
  } catch {
    /* not ours */
  }
  return undefined;
}
