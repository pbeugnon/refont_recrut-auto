import type { IncomingMessage, ServerResponse } from "node:http";
import type { LiveLine, MeetingPerson } from "../domaine/data/meeting";
import { emptyNotes, notesPrompt, notesUser, parseNotes, type NotesRequest } from "../domaine/reunion/liveNotes";
import { groqOnce, restingFor, type GroqEnv } from "../../../packages/socle/api/groq";

// /api/reunion — a real scoping meeting recorded live (01d, test): the browser transcribes the
// sentences through /api/voix and sends the new ones here about every minute.
//   POST /api/reunion/notes  { title, client, participants, notes, before, lines } → { notes: NotesPatch }
// The model answers the rows of the fiche, the topics of the guide covered and the points to clarify;
// src/lib/reunion/liveNotes.ts keeps only what the transcript says. Nothing is stored here.

const TIMEOUT_MS = 20_000;

function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk;
      if (raw.length > 200_000) reject(new Error("trop long"));
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function json(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

function lines(v: unknown, n: number): LiveLine[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((l): l is LiveLine => !!l && typeof l === "object" && typeof l.at === "number" && typeof l.text === "string")
    .slice(-n)
    .map((l) => ({ at: l.at, who: text(l.who, 40) || "?", text: l.text.slice(0, 1500) }));
}

function people(v: unknown): MeetingPerson[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((p): p is MeetingPerson => !!p && typeof p === "object" && typeof p.id === "string" && typeof p.name === "string")
    .slice(0, 12)
    .map((p) => ({ id: p.id.slice(0, 40), name: p.name.slice(0, 80), ...(p.role ? { role: String(p.role).slice(0, 80) } : {}), ...(p.external ? { external: true } : {}) }));
}

export function reunionHandler(env: GroqEnv) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "POST" || !req.url?.startsWith("/notes")) {
      res.statusCode = 404;
      res.end();
      return;
    }
    if (!env.apiKey) {
      json(res, 503, { error: "GROQ_API_KEY manquante dans .env" });
      return;
    }
    let body: Record<string, unknown>;
    try {
      body = (await readJson(req)) as Record<string, unknown>;
    } catch {
      json(res, 400, { error: "requête illisible" });
      return;
    }
    const n = (body.notes ?? {}) as NotesRequest["notes"];
    const request: NotesRequest = {
      title: text(body.title, 200),
      client: text(body.client, 120) || undefined,
      participants: people(body.participants),
      notes: { ...emptyNotes(), facts: Array.isArray(n.facts) ? n.facts.slice(0, 20) : [], covers: Array.isArray(n.covers) ? n.covers.slice(0, 8) : [] },
      before: lines(body.before, 4),
      lines: lines(body.lines, 40),
    };
    if (request.lines.length === 0) {
      json(res, 400, { error: "aucune phrase" });
      return;
    }
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const t0 = Date.now();
      const { content, model } = await groqOnce(
        env,
        [env.model, env.spareModel ?? ""],
        [
          { role: "system", content: notesPrompt(request) },
          { role: "user", content: notesUser(request) },
        ],
        { json: true, temperature: 0.2, signal: controller.signal, max: 1800 },
      );
      const notes = parseNotes(JSON.parse(content || "{}"), request);
      console.info(`[reunion] notes ${Date.now() - t0} ms (${model}) : ${notes.facts.length} rubrique(s), sujets ${notes.covers.join(", ") || "aucun"}`);
      json(res, 200, { notes });
    } catch (e) {
      const message = (e as Error).message;
      console.error("[reunion] notes :", controller.signal.aborted ? "délai dépassé ou page fermée" : message);
      if (res.headersSent || res.writableEnded) return;
      // Quota: the page waits until a model is back rather than asking again with each sentence.
      if (/quota/.test(message)) json(res, 429, { error: "quota", retryAfter: restingFor([env.model, env.spareModel ?? ""]) || 60 });
      else json(res, 502, { error: "notes indisponibles" });
    } finally {
      clearTimeout(timer);
    }
  };
}
