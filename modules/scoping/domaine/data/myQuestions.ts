// The recruiter's own questions (Speedway 01): at the end of a brief, the assistant asks whether a
// point was left out; the recruiter may keep it as a question of their briefs, and the assistant then
// asks it at the end of every next brief, before « autre chose ? ». Each recruiter builds their own
// interview this way. Kept in this browser, per recruiter of the session (fake data, no server).

export interface OwnQuestion {
  /** The question as the assistant asks it (« Le permis B est-il nécessaire ? »). */
  ask: string;
  /** Its short name in the sheet (« Permis B »), 1 to 3 words. */
  label: string;
}

const PREFIX = "recrutauto-poc:questions-cadrage:v1";
const SESSION = "recrutauto-poc:session";

function storage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function key(s: Storage): string {
  return `${PREFIX}:${s.getItem(SESSION) ?? "pierre"}`;
}

const same = (a: string, b: string) => a.toLocaleLowerCase("fr").replace(/\s+/g, " ").trim() === b.toLocaleLowerCase("fr").replace(/\s+/g, " ").trim();

export function loadOwnQuestions(): OwnQuestion[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(key(s)) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((q): q is OwnQuestion => !!q && typeof q.ask === "string" && typeof q.label === "string") : [];
  } catch {
    return [];
  }
}

function save(list: OwnQuestion[]): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(key(s), JSON.stringify(list));
  } catch {
    // Storage full or refused: the question lives for this brief only.
  }
}

/** Adds a question to the recruiter's briefs (once). */
export function keepOwnQuestion(q: OwnQuestion): void {
  const list = loadOwnQuestions();
  if (!list.some((x) => same(x.ask, q.ask))) save([...list, q]);
}

/** « Ne plus la poser ». */
export function dropOwnQuestion(ask: string): void {
  save(loadOwnQuestions().filter((x) => !same(x.ask, ask)));
}
