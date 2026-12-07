// npm run quota — before a demo: is each Groq model of the assistant ready, or resting?
// Free tier, per model: 8 000 tokens a minute, 200 000 a day, 1 000 requests a day. One exchange
// (read + say) costs about 3 500 tokens, a whole brief 30 000 to 36 000. The check itself costs
// a few dozen tokens per model. The key is read from .env and never printed.
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]),
);
const key = env.GROQ_API_KEY;
if (!key) {
  console.log("Pas de GROQ_API_KEY dans .env : l’assistant joue seul (moteur local).");
  process.exit(0);
}

const models = [
  [env.GROQ_MODEL || "openai/gpt-oss-120b", "principal, lit et écrit"],
  [env.GROQ_SPARE_MODEL || "qwen/qwen3.8-27b", "relève"],
  [env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b", "dernier recours, lit seulement"],
];

let ready = 0;
for (const [model, role] of models) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, max_completion_tokens: 1, messages: [{ role: "user", content: "ok" }] }),
  }).catch((e) => ({ ok: false, status: 0, headers: new Headers(), text: async () => String(e) }));
  const h = (k) => res.headers.get(k);
  if (res.status === 429) {
    const wait = Number(h("retry-after")) || 0;
    const daily = /per day|TPD|RPD/i.test(await res.text());
    console.log(`✗ ${model} (${role}) : au repos encore ${wait >= 60 ? `${Math.ceil(wait / 60)} min` : `${wait} s`}${daily ? " — plafond du jour atteint" : ""}`);
  } else if (!res.ok) {
    console.log(`✗ ${model} (${role}) : erreur ${res.status} ${(await res.text()).slice(0, 120)}`);
  } else {
    ready++;
    console.log(`✓ ${model} (${role}) : prêt — ${h("x-ratelimit-remaining-tokens")}/${h("x-ratelimit-limit-tokens")} jetons cette minute, ${h("x-ratelimit-remaining-requests")}/${h("x-ratelimit-limit-requests")} requêtes aujourd’hui`);
  }
}
// Whisper (vocal, réunion en direct): each model has its own quota too. The check sends one second
// of silence (Groq counts at least 10 s of audio per request).
const silence = (() => {
  const rate = 16000, n = rate, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  return b;
})();
const ears = [
  [env.GROQ_WHISPER_MODEL || "whisper-large-v3", "vocal, principal"],
  [env.GROQ_WHISPER_SPARE_MODEL || "whisper-large-v3-turbo", "vocal, relève"],
];
let earsReady = 0;
for (const [model, role] of ears) {
  const form = new FormData();
  form.append("file", new Blob([silence], { type: "audio/wav" }), "silence.wav");
  form.append("model", model);
  form.append("language", "fr");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form }).catch(
    (e) => ({ ok: false, status: 0, headers: new Headers(), text: async () => String(e) }),
  );
  const h = (k) => res.headers.get(k);
  if (res.status === 429) {
    const wait = Number(h("retry-after")) || 0;
    console.log(`✗ ${model} (${role}) : au repos encore ${wait >= 60 ? `${Math.ceil(wait / 60)} min` : `${wait} s`}`);
  } else if (!res.ok) {
    console.log(`✗ ${model} (${role}) : erreur ${res.status} ${(await res.text()).slice(0, 120)}`);
  } else {
    earsReady++;
    const left = h("x-ratelimit-remaining-requests");
    console.log(`✓ ${model} (${role}) : prêt${left ? ` — ${left}/${h("x-ratelimit-limit-requests")} requêtes aujourd’hui` : ""}`);
  }
}
if (!earsReady) console.log("Aucun Whisper prêt : le cadrage vocal écoutera avec la reconnaissance du navigateur.");

console.log(
  ready === models.length
    ? "\nTout est prêt. Groq ne dit pas combien de jetons du jour il reste : évitez les longues séries de tests dans les 24 h avant la démo."
    : ready
      ? "\nL’assistant passera par les modèles prêts. Si le principal est au plafond du jour, les réponses viennent de la relève."
      : "\nAucun modèle prêt : l’assistant jouera seul (moteur local), sans reformulation.",
);
