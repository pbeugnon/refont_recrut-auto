// Connecting the recruiter's Outlook calendar (07): Microsoft sign-in in a popup, OAuth 2.0
// authorization code with PKCE, as a single-page application (no secret: the app registration
// in Entra ID is of type « SPA »). The tokens stay in this tab's sessionStorage, never on our
// server; closing the browser disconnects.
//
// Needs VITE_MS_CLIENT_ID (the application id of the registration, not a secret). Without it,
// the agenda stays simulated (domaine/beta/slots.ts). Redirect URI to register:
// <origin>/outlook-retour.html (public/outlook-retour.html).

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const CLIENT_ID = env.VITE_MS_CLIENT_ID ?? "";
/** « common »: work, school and personal Microsoft accounts. A tenant id restricts to one company. */
const TENANT = env.VITE_MS_TENANT || "common";
const AUTHORITY = `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0`;
const SCOPES = "openid profile offline_access User.Read Calendars.ReadWrite";
const KEY = "recrutauto-poc:outlook";
const POPUP_MS = 3 * 60_000;

export interface OutlookSession {
  accessToken: string;
  refreshToken?: string;
  /** ms */
  expiresAt: number;
  name: string;
  email: string;
}

export type OutlookError = "annule" | "popup" | "refuse" | "echec";

export function outlookConfigured(): boolean {
  return !!CLIENT_ID;
}

const redirectUri = () => `${window.location.origin}/outlook-retour.html`;

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomString(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function readSession(): OutlookSession | undefined {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OutlookSession) : undefined;
  } catch {
    return undefined;
  }
}

function saveSession(s: OutlookSession | undefined) {
  if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
  else sessionStorage.removeItem(KEY);
}

export function signOut() {
  saveSession(undefined);
}

async function tokenRequest(params: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
  const res = await fetch(`${AUTHORITY}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPES, ...params }),
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  return (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
}

/** Opens the Microsoft sign-in, then reads who signed in. Must be called from a click (popup). */
export async function signIn(signal?: AbortSignal): Promise<OutlookSession> {
  const verifier = randomString(48);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = randomString(16);
  const url =
    `${AUTHORITY}/authorize?` +
    new URLSearchParams({
      client_id: CLIENT_ID,
      response_type: "code",
      redirect_uri: redirectUri(),
      response_mode: "query",
      scope: SCOPES,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });
  const popup = window.open(url, "speedway-outlook", "width=520,height=680");
  if (!popup) throw new Error("popup");

  const search = await new Promise<string>((resolve, reject) => {
    const channel = new BroadcastChannel("speedway-outlook");
    const timer = window.setTimeout(() => done(new Error("annule")), POPUP_MS);
    const onAbort = () => done(new Error("annule"));
    signal?.addEventListener("abort", onAbort);
    const take = (data: unknown) => {
      if ((data as { type?: string })?.type !== "speedway-outlook") return;
      done(undefined, String((data as { search?: string }).search ?? ""));
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin) take(e.data);
    };
    channel.onmessage = (e) => take(e.data);
    function done(err?: Error, value?: string) {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      signal?.removeEventListener("abort", onAbort);
      channel.close();
      if (err) reject(err);
      else resolve(value ?? "");
    }
    window.addEventListener("message", onMessage);
  });

  const q = new URLSearchParams(search);
  if (q.get("error")) throw new Error(q.get("error") === "access_denied" ? "refuse" : "echec");
  if (q.get("state") !== state || !q.get("code")) throw new Error("echec");
  const t = await tokenRequest({ grant_type: "authorization_code", code: q.get("code")!, redirect_uri: redirectUri(), code_verifier: verifier });
  type Me = { displayName?: string; mail?: string; userPrincipalName?: string };
  const me: Me = await fetch("https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName", {
    headers: { Authorization: `Bearer ${t.access_token}` },
  }).then((r) => (r.ok ? (r.json() as Promise<Me>) : {}));
  const session: OutlookSession = {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: Date.now() + (t.expires_in - 60) * 1000,
    name: me.displayName ?? "",
    email: me.mail || me.userPrincipalName || "",
  };
  saveSession(session);
  return session;
}

/** A valid access token, refreshed when needed; undefined when the recruiter must sign in again. */
export async function accessToken(): Promise<string | undefined> {
  const s = readSession();
  if (!s) return undefined;
  if (Date.now() < s.expiresAt) return s.accessToken;
  if (!s.refreshToken) {
    saveSession(undefined);
    return undefined;
  }
  try {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: s.refreshToken });
    saveSession({ ...s, accessToken: t.access_token, refreshToken: t.refresh_token ?? s.refreshToken, expiresAt: Date.now() + (t.expires_in - 60) * 1000 });
    return t.access_token;
  } catch {
    saveSession(undefined);
    return undefined;
  }
}

export function errorCode(e: unknown): OutlookError {
  const m = (e as Error)?.message;
  return m === "annule" || m === "popup" || m === "refuse" ? m : "echec";
}
