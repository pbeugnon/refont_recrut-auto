// The Groq client shared by every module's api (Scoping: the assistant and the live meeting;
// Sourcing: the advice on the filters). One call goes to the first model that still has quota;
// a model Groq turned down rests until the time it gave. The key comes from the server's
// environment (.env in dev, project variables on Vercel), never from the browser.

export interface GroqEnv {
  apiKey?: string;
  /** Writes the replies. */
  model: string;
  /** Reads the messages. */
  extractModel: string;
  /** Tried when a model has used its quota of the minute (each model has its own on Groq). */
  spareModel?: string;
}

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
      console.warn(`[groq] quota Groq atteint (${model}${daily ? ", plafond du jour" : ""}), modèle suivant ; repos ${Math.round(wait)} s`);
      continue;
    }
    if (!res.ok) {
      const body = (await res.text()).slice(0, 200);
      // A JSON the model failed to close is a slip of that model: the next one may do better.
      if (res.status === 400 && /json_validate_failed/.test(body)) {
        last = new Error(`JSON invalide (${model})`);
        console.warn(`[groq] JSON invalide (${model}), modèle suivant`);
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
