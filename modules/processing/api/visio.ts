import { createHmac, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { hasAccess } from "../../../packages/socle/api/acces";
import { isRoomName, type VisioRole } from "../domaine/visio/salle";

// /api/processing/visio — the Speedway video room of an interview (08b), on LiveKit.
//   GET  /visio/etat                         → { visio: boolean }
//   POST /visio/jeton { salle, nom, role }   → { url, jeton }   (a LiveKit access token, 3 h)
// Only the recruiter (signed in to the POC) opens a room: their token request creates it on
// LiveKit, kept 15 min while empty. The candidate (no password) only joins a room that is open:
// 409 « fermee » otherwise, and their page waits. Nobody can start a call of their own.
// The key and secret come from the environment (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET),
// never from the browser. Nothing is recorded by LiveKit: the recruiter's page transcribes each
// participant's audio through /api/voix and keeps the text only.

export interface LiveKitEnv {
  url?: string;
  apiKey?: string;
  apiSecret?: string;
}

const TOKEN_SECONDS = 3 * 3600;

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

function sign(env: Required<LiveKitEnv>, claims: object): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(claims));
  const signature = createHmac("sha256", env.apiSecret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

/** A LiveKit access token (JWT HS256): join one room, publish, subscribe and send data. */
export function liveKitToken(env: Required<LiveKitEnv>, room: string, identity: string, name: string, role: VisioRole): string {
  const now = Math.floor(Date.now() / 1000);
  return sign(env, {
    iss: env.apiKey,
    sub: identity,
    jti: identity,
    nbf: now - 10,
    exp: now + TOKEN_SECONDS,
    name,
    metadata: JSON.stringify({ role }),
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
  });
}

/** One call to LiveKit's room service (server side only), with a token valid one minute. */
async function roomService(env: Required<LiveKitEnv>, method: "CreateRoom" | "ListRooms", body: object): Promise<Record<string, unknown>> {
  const now = Math.floor(Date.now() / 1000);
  const token = sign(env, { iss: env.apiKey, sub: "speedway-api", nbf: now - 10, exp: now + 60, video: { roomCreate: true, roomList: true } });
  const base = env.url.replace(/^ws/, "http").replace(/\/+$/, "");
  const r = await fetch(`${base}/twirp/livekit.RoomService/${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`LiveKit ${method} ${r.status}`);
  return (await r.json()) as Record<string, unknown>;
}

const EMPTY_SECONDS = 15 * 60;

async function roomOpen(env: Required<LiveKitEnv>, room: string): Promise<boolean> {
  const out = await roomService(env, "ListRooms", { names: [room] });
  return Array.isArray(out.rooms) && out.rooms.length > 0;
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk;
      if (raw.length > 4_000) reject(new Error("trop long"));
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

export function configured(env: LiveKitEnv): env is Required<LiveKitEnv> {
  return !!(env.url && env.apiKey && env.apiSecret);
}

/** Handles /visio/<rest>; answers false when the path is not its own. */
export async function visioRoute(env: LiveKitEnv, req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  if (path === "/visio/etat" && req.method === "GET") {
    json(res, 200, { visio: configured(env) });
    return true;
  }
  if (path !== "/visio/jeton") return false;
  if (req.method !== "POST") {
    json(res, 405, { error: "POST attendu" });
    return true;
  }
  if (!configured(env)) {
    json(res, 503, { error: "LIVEKIT_URL, LIVEKIT_API_KEY et LIVEKIT_API_SECRET manquants dans .env" });
    return true;
  }
  let body: Record<string, unknown>;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: "requête illisible" });
    return true;
  }
  const room = typeof body.salle === "string" ? body.salle : "";
  const name = typeof body.nom === "string" ? body.nom.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  const role: VisioRole = body.role === "recruteur" ? "recruteur" : "candidat";
  if (!isRoomName(room) || !name) {
    json(res, 400, { error: "salle ou nom invalide" });
    return true;
  }
  if (role === "recruteur" && !hasAccess(req)) {
    json(res, 401, { error: "Connexion requise", code: "acces" });
    return true;
  }
  try {
    if (role === "recruteur") await roomService(env, "CreateRoom", { name: room, emptyTimeout: EMPTY_SECONDS, maxParticipants: 6 });
    else if (!(await roomOpen(env, room))) {
      json(res, 409, { error: "La salle n’est pas encore ouverte", code: "fermee" });
      return true;
    }
  } catch {
    json(res, 502, { error: "LiveKit ne répond pas" });
    return true;
  }
  const identity = `${role}-${randomUUID().slice(0, 8)}`;
  json(res, 200, { url: env.url, jeton: liveKitToken(env, room, identity, name, role) });
  return true;
}
