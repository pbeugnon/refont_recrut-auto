import type { IncomingMessage, ServerResponse } from "node:http";
import { FIELDS, missingRequired, type FieldKey, type FieldValues } from "../../../packages/socle/domaine/data/fields";
import { challengePrompt, challengeUser, parseChallengeRequest, validateChallenge } from "../domaine/scoping/need/groqChallenge";
import { parseReading, sayVerdict, readPrompt, sayPrompt, type Exchange, type ReadRequest, type SayRequest } from "../domaine/scoping/need/converse";
import { filtersAdvice } from "../../sourcing/api/conseil";

// POST /api/scoping — the scoping assistant (01) backed by Groq, served by the Vite dev server so
// that the key stays on the machine (.env, never sent to the browser). Streams the same events as
// the local mock (src/lib/scoping/protocol.ts), in SSE:
//   title → field.extracting → field.understood → text.delta → done
//
// One exchange = three steps:
//   1. extraction (small model): what the message says, copied verbatim (REC-212);
//   2. the next topic, decided HERE from the updated fiche: the interview goes from the general
//      to the detail (job, context, environment, then the essentials, then the refinements);
//   3. the reply (large model): acknowledge in a sentence, then ask about that topic only.
// Deciding the order in code makes it reliable; the models only read and write.
//
// Speedway 01 (« Je challenge le besoin », body { mode: "need" }): the browser plans the exchanges of
// the need itself (src/lib/scoping/need/) and asks here only the challenge of a mission outside its
// catalogue. The answer is one JSON object, checked here and again in the browser
// (src/lib/scoping/need/groqChallenge.ts); any failure answers an error status and the browser plays
// its local challenge.

interface Turn {
  role: "user" | "assistant";
  text: string;
}

interface Body {
  text: string;
  fields: FieldValues;
  title?: string;
  focus?: FieldKey[];
  history?: Turn[];
  company?: { name?: string; sector?: string };
  /** Topics already asked in this conversation (sent back by the client from the « done » events). */
  asked?: string[];
  /** « need »: the challenge of Speedway 01 (GroqChallengeRequest), answered in JSON. */
  mode?: string;
}

export interface GroqEnv {
  apiKey?: string;
  /** Writes the replies. */
  model: string;
  /** Reads the messages. */
  extractModel: string;
  /** Tried when a model has used its quota of the minute (each model has its own on Groq). */
  spareModel?: string;
}

const LABEL = Object.fromEntries(FIELDS.map((f) => [f.key, f.label])) as Record<FieldKey, string>;

// ---------- 1 · Extraction ----------

const FIELD_HINTS: Record<FieldKey, string> = {
  seniority: "années d’expérience ou niveau (« 8 ans minimum », « senior »)",
  location: "ville, région ou site où la personne sera basée, télétravail compris",
  skills: "compétences, outils, technologies",
  languages: "langues et niveau",
  degree: "niveau de diplôme ou formation attendue",
  contract: "CDI, CDD, freelance, alternance…",
  currentCompanies: "NOMS d’entreprises précises où la personne pourrait travailler aujourd’hui (« chez Capgemini ou Sopra »), jamais un secteur",
  excludedCompanies: "entreprises d’où la personne ne doit pas venir",
  sectors: "secteur d’activité d’où la personne devrait venir (« vient de l’industrie » → « l’industrie », « banque »)",
  companyTypes: "type d’entreprise d’origine (grand groupe, PME, start-up…)",
  careerProgression: "progression de carrière attendue (a déjà managé…)",
};

function extractPrompt(body: Body): string {
  const known = FIELDS.filter((f) => body.fields[f.key]).map((f) => `${f.key} = « ${body.fields[f.key]} »`);
  return `Tu lis un message d’un·e recruteur·se qui décrit un poste à pourvoir, et tu en extrais les informations de la fiche besoin.

Champs :
${FIELDS.map((f) => `- ${f.key} : ${FIELD_HINTS[f.key]}`).join("\n")}
- title : l’intitulé du poste recherché (« contrôleur de gestion », « Responsable data »)${body.title ? ` — déjà connu (« ${body.title} »), renvoie null` : ""}

Déjà rempli : ${known.length ? known.join(" ; ") : "rien"}.

Règles :
- Chaque valeur est un extrait COPIÉ MOT POUR MOT du message (même orthographe, même casse), jamais reformulé, résumé ni traduit.
- L’extrait commence au premier mot qui porte l’information, sans les mots d’introduction (« basé à Lyon » → « Lyon » ; « plutôt quelqu’un venant de la banque ou de l’assurance » → « la banque ou de l’assurance » ; « le site industriel de Grenoble » → « Grenoble »), puis va jusqu’au bout de l’information sans la couper ni l’abréger (« SAP indispensable, Excel avancé, et la conso c’est un plus » se copie tel quel).
- Extrais tout ce qui relève d’un champ, même glissé dans une phrase de contexte (« rattachée au DAF du site de Grenoble » → location « Grenoble »).
- Ne renvoie un champ déjà rempli que si le message le modifie (« finalement plutôt Lyon »).
- Rien d’écrit pour un champ : ne le renvoie pas. Une question ou une salutation ne remplit rien.

Réponds uniquement en JSON : {"title": string | null, "fields": { "<champ>": "<extrait>" }}`;
}

/** The value as it appears in the recruiter's message (REC-212), or undefined when the model reworded it. */
function verbatim(value: string, text: string): string | undefined {
  const v = value.trim().replace(/^[«"“]\s*|\s*[»"”]$/g, "").replace(/[.;,]+$/, "").trim();
  if (!v) return undefined;
  const norm = (s: string) => s.toLocaleLowerCase("fr").replace(/[’']/g, "'").replace(/\s+/g, " ");
  const hay = norm(text);
  // Same characters as typed: whitespace runs count as one character in both forms.
  const typed = text.replace(/\s+/g, " ");
  const at = hay.indexOf(norm(v));
  if (at >= 0) return typed.slice(at, at + norm(v).length).trim();
  // The model shortened the passage (« …, conso » for « …, et la conso c’est un plus »): take the
  // passage as typed, from its first words to the end of the clause of its last word.
  const words = norm(v).split(" ");
  if (words.length < 3) return undefined;
  const start = hay.indexOf(words.slice(0, 2).join(" "));
  const last = words[words.length - 1];
  const lastAt = start < 0 ? -1 : hay.indexOf(last, start + 1);
  if (start < 0 || lastAt < 0) return undefined;
  const from = lastAt + last.length;
  const stop = hay.slice(from).search(/[.;!?\n]/);
  const span = typed.slice(start, stop < 0 ? hay.length : from + stop).trim();
  return span.length > norm(v).length * 2.5 ? undefined : span;
}

// ---------- 2 · Next topic ----------

interface Topic {
  id: string;
  /** What to ask, for the reply model. */
  ask: string;
  done: boolean;
}

const CONTEXT_ASKED = /pourquoi|raison|contexte|remplacement|création|rattach|équipe|mission/i;
const ENVIRONMENT_ASKED = /secteur|type d.entreprise|environnement/i;

function topicsOf(title: string | undefined, f: FieldValues, body: Body): Topic[] {
  const asked = new Set(body.asked ?? []);
  // Without the client's record (page reloaded), the history tells whether a context topic was asked.
  const inHistory = (re: RegExp) => !body.asked && (body.history ?? []).some((t) => t.role === "assistant" && re.test(t.text));
  const field = (key: FieldKey, ask: string): Topic => ({ id: key, ask, done: !!f[key] || (!FIELDS.find((x) => x.key === key)!.required && asked.has(key)) });
  return [
    { id: "poste", ask: "l’intitulé du poste à pourvoir", done: !!title },
    {
      id: "contexte",
      ask: "le contexte du recrutement : la mission principale, pourquoi ce recrutement (création, remplacement, croissance), l’équipe et le rattachement",
      done: asked.has("contexte") || inHistory(CONTEXT_ASKED),
    },
    {
      id: "environnement",
      ask: "le parcours d’où la personne devrait venir : dans quel secteur d’activité et quel type d’entreprise (grand groupe, PME…) elle devrait avoir travaillé. Il s’agit de son expérience passée, PAS de l’entreprise qui recrute",
      done: !!(f.sectors || f.companyTypes) || asked.has("environnement") || inHistory(ENVIRONMENT_ASKED),
    },
    field("seniority", "la séniorité attendue sur la fonction (années d’expérience)"),
    field("location", "où la personne sera basée, et le télétravail possible"),
    field("skills", "les compétences et outils indispensables, et ceux qui sont un plus"),
    field("languages", "les langues demandées et leur niveau"),
    field("degree", "le niveau de diplôme attendu"),
    field("contract", "le type de contrat"),
    field("currentCompanies", "des entreprises où la personne pourrait travailler aujourd’hui"),
    field("excludedCompanies", "des entreprises à éviter"),
    field("careerProgression", "une progression de carrière attendue (par exemple avoir déjà managé)"),
  ];
}

// ---------- 3 · Reply ----------

const IDENTITY = /qui es[- ]?tu|tu es qui|qui êtes[- ]vous|vous êtes qui|que fais[- ]tu|à quoi (tu )?sers|c.est quoi ce|comment (ça|ca) marche/i;

function replyPrompt(body: Body, ctx: { title?: string; fields: FieldValues; understood: string[]; topic?: Topic; transition: boolean; readyNow: boolean }): string {
  const company = body.company?.name ? `${body.company.name}${body.company.sector ? ` (${body.company.sector})` : ""}` : "Diametral";
  const fiche = [ctx.title && `poste : « ${ctx.title} »`, ...FIELDS.filter((f) => ctx.fields[f.key]).map((f) => `${LABEL[f.key].toLocaleLowerCase("fr")} : « ${ctx.fields[f.key]} »`)].filter(Boolean);
  const instructions = [
    IDENTITY.test(body.text) &&
      "Le dernier message demande qui tu es : présente-toi en une ou deux phrases (tu es l’assistant de cadrage de Speedway ; tu aides à décrire la personne recherchée et tu remplis son portrait à droite de l’écran, puis la recherche se lance dans la base de profils). Pas d’accusé de réception.",
    IDENTITY.test(body.text) ? false : ctx.understood.length
      ? `Tu viens de noter dans la fiche : ${ctx.understood.join(", ")}. Accuse réception en une courte phrase naturelle qui montre que tu as compris le besoin (et le contexte si le message en donne), sans lister les champs ni écrire « j’ai bien noté ».`
      : "Rien de nouveau pour la fiche dans ce message : s’il apporte du contexte, montre en une courte phrase que tu l’as compris ; si c’est une question hors sujet, réponds-y en une phrase si tu sais, sinon dis-le simplement (n’invente ni chiffre ni fonctionnalité).",
    ctx.transition && "Le contexte est posé : annonce en quelques mots que tu passes maintenant au profil de la personne.",
    ctx.readyNow && "IMPORTANT : avec ce message, les 6 champs essentiels sont remplis. Écris-le explicitement : la recherche peut être lancée dès maintenant avec le bouton « Lancer la recherche ».",
    ctx.topic
      ? `Puis pose UNE question, sur ce sujet et aucun autre : ${ctx.topic.ask}.${ctx.readyNow ? " Présente-la comme une précision facultative." : ""} Formule-la simplement, en la reliant au poste si c’est naturel. N’ajoute aucun détail, outil ou exemple que le ou la recruteur·se n’a pas évoqué, sauf un exemple générique très court si la question est abstraite.`
      : "La fiche est complète : il n’y a plus de question à poser.",
  ].filter(Boolean);

  return `Tu es l’assistant de cadrage de Speedway, l’outil de recrutement de ${company}. Tu mènes le recueil du besoin avec un·e recruteur·se, comme un·e chargé·e de recrutement expérimenté·e pendant un brief de poste : du général au détail, une question à la fois.

Fiche à ce stade : ${fiche.length ? fiche.join(" ; ") : "vide"}.

Ce que ta réponse doit faire, dans cet ordre :
${instructions.map((s, i) => `${i + 1}. ${s}`).join("\n")}

Style : français, vouvoiement, ton naturel et chaleureux de professionnel·le, 2 phrases au total en général (3 au plus). Varie tes tournures : jamais deux réponses qui commencent pareil. Pas de salutation (« Bonjour » est déjà affiché), pas de liste, pas de markdown. Ne recopie pas le message et ne reprends aucune phrase de tes réponses précédentes. Ne déduis jamais un genre et évite les formes lourdes (« le·la candidat·e », « futur·future ») : dis « la personne » ou tourne la phrase autrement. Diplôme : jamais de ciblage ni de classement d’écoles.

Réponds uniquement en JSON : {"reply": string}`;
}

// ---------- Groq ----------

const sleepFor = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new Error("aborted"))));
  });

async function groqJson<T>(
  env: GroqEnv,
  model: string,
  messages: { role: string; content: string }[],
  signal: AbortSignal,
  attempt = 0,
): Promise<T> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.apiKey}`, "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      // Reasoning models (gpt-oss): little thinking is needed here, and every second shows.
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages,
    }),
  });
  // Free tier: a few thousand tokens per minute. Wait as long as Groq asks (up to 12 s), twice.
  if (res.status === 429 && attempt < 2) {
    const wait = Math.min(12, Number(res.headers.get("retry-after")) || 4);
    console.warn(`[scoping] quota Groq atteint (${model}), nouvel essai dans ${wait} s`);
    await sleepFor(wait * 1000, signal);
    return groqJson<T>(env, model, messages, signal, attempt + 1);
  }
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return JSON.parse(data.choices?.[0]?.message?.content ?? "{}") as T;
}

// ---------- Speedway 01 · the challenge of a mission outside the catalogue ----------

/** The browser gives up after 9 s; the server stops Groq a little later in any case. */
const CHALLENGE_TIMEOUT_MS = 20_000;

async function needChallenge(env: GroqEnv, body: unknown, res: ServerResponse): Promise<void> {
  const request = parseChallengeRequest(body);
  if (!request) {
    res.statusCode = 400;
    res.end();
    return;
  }
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CHALLENGE_TIMEOUT_MS);
  try {
    // Same fallback as the conversation: a model out of quota hands over at once (the browser waits 9 s).
    const { content } = await groqOnce(
      env,
      [env.model, env.spareModel ?? ""],
      [
        { role: "system", content: challengePrompt(request) },
        { role: "user", content: challengeUser(request) },
      ],
      { json: true, temperature: 0.3, signal: controller.signal, max: 2500 },
    );
    const answer: unknown = JSON.parse(content || "{}");
    const problems: string[] = [];
    const challenge = validateChallenge(answer, problems);
    if (!challenge) {
      // The browser plays its local challenge; the reasons help tune the prompt.
      console.warn(`[scoping] challenge écarté : ${problems.join(" ; ")}`);
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ error: "challenge hors cadre", problems }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ challenge }));
  } catch (e) {
    // The browser left (or gave up): nobody to answer.
    if (controller.signal.aborted && !timedOut) return;
    console.error("[scoping] challenge :", timedOut ? "délai dépassé" : (e as Error).message);
    if (!res.headersSent) {
      res.statusCode = timedOut ? 504 : 502;
      res.end();
    }
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Speedway 01 · the conversation: reading a message, saying a reply (need/converse.ts) ----------

/** The browser waits this long, then the planner reads or speaks alone. */
const READ_TIMEOUT_MS = 6_000;
const SAY_TIMEOUT_MS = 9_000;

/**
 * Free tier, per model: 8 000 tokens a minute and 200 000 a day; one exchange (read + say) costs
 * about 3 500. A model Groq turned down is left alone until the time it gave (retry-after), so the
 * next messages go straight to a model that answers instead of asking again each time.
 */
const restingUntil = new Map<string, number>();

/** Seconds before the first of these models may answer again (0: one of them is ready). */
export function restingFor(models: string[]): number {
  const now = Date.now();
  const waits = models.filter(Boolean).map((m) => Math.max(0, (restingUntil.get(m) ?? 0) - now));
  return waits.length ? Math.ceil(Math.min(...waits) / 1000) : 0;
}

/** Seconds from a Groq duration (« 7.66s », « 2m59.56s », « 1h2m3s ») or a plain number. */
function seconds(v: string | null): number | undefined {
  if (!v) return undefined;
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
  const m = v.match(/^(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?$/);
  if (!m || !m[0]) return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/**
 * One call, on the first model that has quota left: a 429 moves to the next model at once rather
 * than waiting, and that model rests until Groq lets it answer again.
 */
export async function groqOnce(env: GroqEnv, models: string[], messages: { role: string; content: string }[], o: { json: boolean; temperature: number; signal: AbortSignal; max?: number; effort?: "low" | "medium" }): Promise<{ content: string; model: string }> {
  let last: Error | undefined;
  for (const model of [...new Set(models.filter(Boolean))]) {
    const rest = (restingUntil.get(model) ?? 0) - Date.now();
    if (rest > 0) {
      last = new Error(`quota ${model}`);
      continue;
    }
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.apiKey}`, "Content-Type": "application/json" },
      signal: o.signal,
      body: JSON.stringify({
        model,
        temperature: o.temperature,
        ...(o.json ? { response_format: { type: "json_object" } } : {}),
        ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: o.effort ?? "low" } : {}),
        ...(model.startsWith("qwen/") ? { reasoning_effort: "none" } : {}),
        max_completion_tokens: o.max ?? 1200,
        messages,
      }),
    });
    if (res.status === 429) {
      last = new Error(`quota ${model}`);
      const wait = seconds(res.headers.get("retry-after")) ?? 5;
      restingUntil.set(model, Date.now() + wait * 1000);
      const daily = /per day|TPD|RPD/i.test(await res.text().catch(() => ""));
      console.warn(`[scoping] quota Groq atteint (${model}${daily ? ", plafond du jour" : ""}), modèle suivant ; repos ${Math.round(wait)} s`);
      continue;
    }
    if (!res.ok) {
      const body = (await res.text()).slice(0, 200);
      // A JSON the model failed to close is a slip of that model: the next one may do better.
      if (res.status === 400 && /json_validate_failed/.test(body)) {
        last = new Error(`JSON invalide (${model})`);
        console.warn(`[scoping] JSON invalide (${model}), modèle suivant`);
        continue;
      }
      throw new Error(`Groq ${res.status} (${model}): ${body}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
    const left = res.headers.get("x-ratelimit-remaining-tokens");
    return { content: (data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim(), model: `${model}, ${data.usage?.total_tokens ?? "?"} jetons${left ? `, reste ${left}/min` : ""}` };
  }
  throw last ?? new Error("aucun modèle");
}

function exchanges(v: unknown): Exchange[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((t): t is Exchange => !!t && typeof t === "object" && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-8)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 1200) }));
}

function asked(history: Exchange[]): { role: string; content: string }[] {
  return history.map((t) => ({ role: t.role, content: t.text }));
}

async function answerJson(res: ServerResponse, status: number, body: object): Promise<void> {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function withTimeout(res: ServerResponse, ms: number, run: (signal: AbortSignal) => Promise<void>, what: string): Promise<void> {
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  try {
    await run(controller.signal);
  } catch (e) {
    if (controller.signal.aborted && !timedOut) return;
    console.error(`[scoping] ${what} :`, timedOut ? "délai dépassé" : (e as Error).message);
    if (!res.headersSent) await answerJson(res, timedOut ? 504 : /quota/.test((e as Error).message) ? 429 : 502, { error: what });
  } finally {
    clearTimeout(timer);
  }
}

async function needRead(env: GroqEnv, body: Record<string, unknown>, res: ServerResponse): Promise<void> {
  const pending = body.pending as ReadRequest["pending"] | undefined;
  if (typeof body.text !== "string" || !body.text.trim() || !pending || typeof pending !== "object" || !Array.isArray(pending.choices)) {
    await answerJson(res, 400, { error: "lecture invalide" });
    return;
  }
  const request: ReadRequest = {
    text: body.text.slice(0, 4000),
    history: exchanges(body.history).slice(-4),
    pending,
    sheet: Array.isArray(body.sheet) ? (body.sheet as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 12) : [],
  };
  await withTimeout(
    res,
    READ_TIMEOUT_MS,
    async (signal) => {
      const t0 = Date.now();
      const { content, model } = await groqOnce(env, [env.model, env.spareModel ?? "", env.extractModel], [{ role: "system", content: readPrompt(request) }, ...asked(request.history), { role: "user", content: request.text }], { json: true, temperature: 0, signal });
      const reading = parseReading(JSON.parse(content || "{}"), request);
      console.info(`[scoping] lecture ${Date.now() - t0} ms (${model}) : ${JSON.stringify(reading)}`);
      if (!reading) await answerJson(res, 502, { error: "lecture hors cadre" });
      else await answerJson(res, 200, { reading });
    },
    "lecture",
  );
}

async function needSay(env: GroqEnv, body: Record<string, unknown>, res: ServerResponse): Promise<void> {
  if (typeof body.text !== "string" || typeof body.canon !== "string" || !body.canon.trim()) {
    await answerJson(res, 400, { error: "réponse invalide" });
    return;
  }
  const strings = (v: unknown, n: number) => (Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === "string").slice(0, n) : []);
  const request: SayRequest = {
    text: body.text.slice(0, 4000),
    // The last three exchanges: enough to vary the wording, and the quota of the minute is small.
    history: exchanges(body.history).slice(-6),
    canon: body.canon.slice(0, 3000),
    ...(typeof body.question === "string" ? { question: body.question } : {}),
    profiles: strings(body.profiles, 6).map((t) => t.slice(0, 80)),
    choices: strings(body.choices, 4),
    noted: strings(body.noted, 12),
    ...(typeof body.asks === "string" ? { asks: body.asks.slice(0, 300) } : {}),
    ...(typeof body.why === "string" ? { why: body.why.slice(0, 400) } : {}),
    stage: typeof body.stage === "string" ? body.stage : "",
    voice: body.voice === true,
    ...(typeof body.client === "string" ? { client: body.client } : {}),
  };
  await withTimeout(
    res,
    SAY_TIMEOUT_MS,
    async (signal) => {
      const t0 = Date.now();
      const { content, model } = await groqOnce(env, [env.model, env.spareModel ?? ""], [{ role: "system", content: sayPrompt(request) }, ...asked(request.history), { role: "user", content: request.text }], { json: false, temperature: 0.7, signal });
      const { text: reply, reason } = sayVerdict(content, request);
      console.info(`[scoping] réponse ${Date.now() - t0} ms (${model})${reply ? "" : ` ÉCARTÉE (${reason}) : ${content.slice(0, 300)}`}`);
      if (!reply) await answerJson(res, 502, { error: "réponse hors cadre" });
      else await answerJson(res, 200, { reply });
    },
    "réponse",
  );
}

// ---------- Handler ----------

function readBody(req: IncomingMessage): Promise<Body> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw) as Body);
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function scopingHandler(env: GroqEnv) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.end();
      return;
    }
    if (!env.apiKey) {
      // The client falls back to the local mock.
      res.statusCode = 503;
      res.end("GROQ_API_KEY manquante dans .env");
      return;
    }

    let body: Body;
    try {
      body = await readBody(req);
    } catch {
      res.statusCode = 400;
      res.end();
      return;
    }
    if (!body || typeof body !== "object") {
      res.statusCode = 400;
      res.end();
      return;
    }
    if (body.mode === "need") {
      await needChallenge(env, body, res);
      return;
    }
    if (body.mode === "read") {
      await needRead(env, body as unknown as Record<string, unknown>, res);
      return;
    }
    if (body.mode === "filtres") {
      // 03b « Affiner la recherche »: advice on the filters of a launched campaign (server/conseil.ts).
      await filtersAdvice(env, body as unknown as Record<string, unknown>, res);
      return;
    }
    if (body.mode === "say") {
      await needSay(env, body as unknown as Record<string, unknown>, res);
      return;
    }

    const controller = new AbortController();
    res.on("close", () => controller.abort());
    const { signal } = controller;

    // 1 · Extraction. A failure here sends the client back to the mock (nothing was streamed yet).
    let extracted: { title?: string | null; fields?: Partial<Record<string, string>> };
    try {
      extracted = await groqJson(env, env.extractModel, [{ role: "system", content: extractPrompt(body) }, { role: "user", content: body.text }], signal);
    } catch (e) {
      console.error("[scoping] extraction :", (e as Error).message);
      res.statusCode = 502;
      res.end((e as Error).message);
      return;
    }

    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const send = (event: object) => res.write(`data: ${JSON.stringify(event)}\n\n`);

    const title = !body.title && extracted.title ? verbatim(extracted.title, body.text) : undefined;
    if (title) send({ type: "title", value: title });

    // Fields in the order of the fiche (REC-215), verbatim only, changed only.
    const found = FIELDS.flatMap((f) => {
      const raw = extracted.fields?.[f.key];
      if (typeof raw !== "string") return [];
      const value = verbatim(raw, body.text);
      if (!value) {
        console.warn(`[scoping] ${f.key} écarté, pas mot pour mot : « ${raw} »`);
        return [];
      }
      return value === body.fields[f.key] ? [] : [{ key: f.key, value }];
    });
    for (const { key } of found) {
      send({ type: "field.extracting", key });
      await sleep(80);
    }
    if (found.length) await sleep(300);
    for (const f of found) {
      send({ type: "field.understood", ...f });
      await sleep(200);
    }

    // 2 · Next topic, from the fiche as it is now. A priority asked from the launch screen (02) comes first.
    const fields: FieldValues = { ...body.fields, ...Object.fromEntries(found.map((f) => [f.key, f.value])) };
    const knownTitle = body.title ?? title;
    const topics = topicsOf(knownTitle, fields, body);
    const focus = (body.focus ?? []).find((k) => !fields[k]);
    const topic = (focus && topics.find((t) => t.id === focus)) || topics.find((t) => !t.done);
    const isField = (id?: string) => FIELDS.some((f) => f.key === id);
    const transition = isField(topic?.id) && !(body.asked ?? []).some(isField) && !(body.history ?? []).some((t) => t.role === "assistant" && /passons|venons-en/i.test(t.text));
    const readyNow = missingRequired(fields).length === 0 && missingRequired(body.fields).length > 0;
    const understood = [...(title ? ["l’intitulé du poste"] : []), ...found.map((f) => LABEL[f.key].toLocaleLowerCase("fr"))];

    // 3 · Reply.
    let reply = "";
    try {
      const history = (body.history ?? []).slice(-10).map((t) => ({ role: t.role, content: t.text }));
      const answer = await groqJson<{ reply?: string }>(
        env,
        env.model,
        [
          { role: "system", content: replyPrompt(body, { title: knownTitle, fields, understood, topic, transition, readyNow }) },
          ...history,
          { role: "user", content: body.text },
        ],
        signal,
      );
      reply = (answer.reply ?? "").trim();
    } catch (e) {
      if (signal.aborted) return;
      console.error("[scoping] réponse :", (e as Error).message);
    }
    if (!reply) {
      // The fields already landed in the portrait: keep the exchange going with a plain question.
      reply = topic ? `C’est noté. Parlons maintenant de ${topic.ask}.` : "C’est noté. La fiche est complète : vous pouvez lancer la recherche.";
    }

    for (const token of reply.match(/\S+\s*/g) ?? []) {
      if (signal.aborted) return;
      send({ type: "text.delta", text: token });
      await sleep(20 + Math.random() * 25);
    }
    send({ type: "done", topic: topic?.id });
    res.end();
  };
}
