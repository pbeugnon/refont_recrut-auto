import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

// The door of the POC: one shared password (POC_MOT_DE_PASSE, in .env or the Vercel project
// variables), never stored in the browser. A right password sets an HttpOnly cookie holding a
// keyed hash of it: 30 days when « Rester connecté sur cet appareil » is ticked, else until the
// browser closes. Changing the password closes every open session. The e-mail typed on the
// sign-in page is not sent here: the POC has no accounts, only this shared password.
// Without POC_MOT_DE_PASSE the door stays open (local work, tests).
//
//   GET  /api/acces/etat                     → { protege, connecte }
//   POST /api/acces/connexion { motDePasse, rester } → 204 + cookie, or 401
//   POST /api/acces/deconnexion              → 204, cookie erased
//
// Every other /api route goes through `guard` (apps/api/routes.ts). A route may let a request in
// without the cookie (`open`): the candidate's page of the video room has no password; such a
// route checks `hasAccess` for what only the recruiter may do.

export interface AccessEnv {
  password?: string;
}

type Handler = (req: IncomingMessage, res: ServerResponse) => unknown;

const COOKIE = "spw_acces";
const MAX_AGE = 30 * 24 * 3600;

const proof = (password: string) => createHmac("sha256", password).update("speedway-poc:acces:v1").digest("base64url");

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function cookieOf(req: IncomingMessage, name: string): string {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

const granted = new WeakSet<IncomingMessage>();

/** True when the request comes from someone who entered the password (or when there is none). */
export function hasAccess(req: IncomingMessage): boolean {
  return granted.has(req);
}

function signedIn(env: AccessEnv, req: IncomingMessage): boolean {
  return !env.password || same(cookieOf(req, COOKIE), proof(env.password));
}

function json(res: ServerResponse, status: number, body?: object) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body ? JSON.stringify(body) : undefined);
}

/** Lets the request through when signed in, or when `open` says the route admits it without. */
export function guard(env: AccessEnv, handler: Handler, open?: (req: IncomingMessage) => boolean): Handler {
  return (req, res) => {
    if (signedIn(env, req)) {
      granted.add(req);
      return handler(req, res);
    }
    if (open?.(req)) return handler(req, res);
    json(res, 401, { error: "Connexion requise", code: "acces" });
  };
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk;
      if (raw.length > 2_000) reject(new Error("trop long"));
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

const secure = (req: IncomingMessage) => req.headers["x-forwarded-proto"] === "https" || !!(req.socket as { encrypted?: boolean }).encrypted;

/** maxAge undefined: a session cookie, gone when the browser closes. */
function setCookie(req: IncomingMessage, res: ServerResponse, value: string, maxAge?: number) {
  const age = maxAge === undefined ? "" : `; Max-Age=${maxAge}`;
  res.setHeader("Set-Cookie", `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax${age}${secure(req) ? "; Secure" : ""}`);
}

export function accesHandler(env: AccessEnv): Handler {
  return async (req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    if (path === "/etat" && req.method === "GET") {
      json(res, 200, { protege: !!env.password, connecte: signedIn(env, req) });
      return;
    }
    if (path === "/connexion" && req.method === "POST") {
      if (!env.password) {
        json(res, 204);
        return;
      }
      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch {
        json(res, 400, { error: "requête illisible" });
        return;
      }
      const given = typeof body.motDePasse === "string" ? body.motDePasse : "";
      if (!given || !same(proof(given), proof(env.password))) {
        // Slows down guessing (per request only: Vercel instances share no memory, so there is no
        // « n tries then locked » counter); the password itself must be long (see README).
        await new Promise((r) => setTimeout(r, 800));
        json(res, 401, { error: "Mot de passe incorrect", code: "acces" });
        return;
      }
      setCookie(req, res, proof(env.password), body.rester === true ? MAX_AGE : undefined);
      json(res, 204);
      return;
    }
    if (path === "/deconnexion" && req.method === "POST") {
      setCookie(req, res, "", 0);
      json(res, 204);
      return;
    }
    json(res, 404, { error: "Route inconnue" });
  };
}
