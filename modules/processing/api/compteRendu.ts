import type { IncomingMessage, ServerResponse } from "node:http";
import type { TranscriptLine } from "../../../packages/socle/domaine/data/pipeline/types";
import { groqOnce, restingFor, type GroqEnv } from "../../../packages/socle/api/groq";
import { parseReport, reportPrompt, reportUser, type ReportRequest } from "../domaine/visio/compteRendu";

// POST /api/processing/compte-rendu { candidat, poste, questions, transcript, notes }
//   → { report, covered }   (the report of a real interview, 08c; nothing is stored here)

const TIMEOUT_MS = 30_000;

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk;
      if (raw.length > 400_000) reject(new Error("trop long"));
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw || "{}") as Record<string, unknown>);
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

function request(body: Record<string, unknown>): ReportRequest {
  const questions = (Array.isArray(body.questions) ? body.questions : [])
    .filter((q): q is Record<string, unknown> => !!q && typeof q === "object" && typeof q.id === "string")
    .slice(0, 20)
    .map((q) => ({ id: text(q.id, 40), text: text(q.text, 300), tag: text(q.tag, 60) }));
  const transcript: TranscriptLine[] = (Array.isArray(body.transcript) ? body.transcript : [])
    .filter((l): l is Record<string, unknown> => !!l && typeof l === "object" && typeof l.text === "string")
    .slice(-600)
    .map((l) => ({ t: text(l.t, 8), who: text(l.who, 60) || "?", text: text(l.text, 1500) }));
  return { candidat: text(body.candidat, 80), poste: text(body.poste, 120), questions, transcript, notes: text(body.notes, 4000) };
}

export async function compteRenduRoute(env: GroqEnv, req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "POST") {
    json(res, 405, { error: "POST attendu" });
    return;
  }
  if (!env.apiKey) {
    json(res, 503, { error: "GROQ_API_KEY manquante dans .env" });
    return;
  }
  let r: ReportRequest;
  try {
    r = request(await readJson(req));
  } catch {
    json(res, 400, { error: "requête illisible" });
    return;
  }
  if (r.transcript.length === 0) {
    json(res, 400, { error: "transcription vide" });
    return;
  }
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const models = [env.model, env.spareModel ?? ""];
  try {
    const t0 = Date.now();
    const { content, model } = await groqOnce(
      env,
      models,
      [
        { role: "system", content: reportPrompt() },
        { role: "user", content: reportUser(r) },
      ],
      { json: true, temperature: 0.2, signal: controller.signal, max: 2400, effort: "medium" },
    );
    const answer = parseReport(JSON.parse(content || "{}"), r, Date.now());
    console.info(`[processing] compte rendu ${Date.now() - t0} ms (${model}) : ${answer.report.items.length} rubrique(s), ${r.transcript.length} ligne(s)`);
    json(res, 200, answer);
  } catch (e) {
    const message = (e as Error).message;
    console.error("[processing] compte rendu :", controller.signal.aborted ? "délai dépassé ou page fermée" : message);
    if (res.headersSent || res.writableEnded) return;
    if (/quota/.test(message)) json(res, 429, { error: "quota", retryAfter: restingFor(models) || 60 });
    else json(res, 502, { error: "compte rendu indisponible" });
  } finally {
    clearTimeout(timer);
  }
}
