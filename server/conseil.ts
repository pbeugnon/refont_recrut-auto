import type { ServerResponse } from "node:http";
import { groqOnce, restingFor, type GroqEnv } from "./scoping";

// POST /api/scoping { mode: "filtres" } — Speedway 03b « Affiner la recherche » : the recruiter asks
// about the filters of a launched campaign (« je n’ai pas assez de résultats », « quel filtre est le
// plus restrictif ? »). The client sends the filters as counted in the base (POST /api/base/filtres,
// written as a sheet), Groq answers in a few sentences and names the filter it would open. Every
// number of the answer must come from the sheet; otherwise the client answers from the sheet itself.
//
//   → { reply, suggest: "location" | … | null }   429 { error: "quota", retryAfter }   502 when off-sheet

const KEYS = ["experience", "location", "skills", "languages", "sectors", "contract"] as const;
const TIMEOUT_MS = 9_000;

interface Turn {
  role: "user" | "assistant";
  text: string;
}

const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

function prompt(title: string, sheet: string, open: string[]): string {
  return [
    "Tu es l’assistant de Speedway, l’outil de recrutement du cabinet Diametral. Le recruteur a lancé une campagne de recherche et te pose une question sur ses filtres.",
    `Campagne : ${title || "sans titre"}.`,
    "Voici, compté dans la base de profils de Diametral, ce que retire chaque filtre (chiffres exacts, déjà calculés) :",
    sheet,
    "",
    "Règles :",
    "- Réponds en français, en deux à quatre phrases courtes, comme un collègue recruteur expérimenté. Vouvoie le recruteur.",
    "- Cite UNIQUEMENT des chiffres de la liste ci-dessus (ou les écarts entre parenthèses). N’invente aucun chiffre, aucun pourcentage, rien sur LinkedIn.",
    "- « Le filtre le plus restrictif » = celui dont le retrait ajoute le plus de profils. Nomme-le avec sa valeur entre guillemets (« 7 à 10 ans »), dis de combien à combien de profils on passerait sans lui, puis cite le suivant.",
    "- Écris toujours les passages sous la forme « de 13 à 66 profils » : le recruteur doit voir d’où il part.",
    "- Pour avoir plus de résultats : propose en premier l’élargissement qui ajoute le plus de profils (la ligne « Élargissements, du plus au moins utile »), puis éventuellement le suivant. Un élargissement qui n’apporte que quelques profils ne vaut pas d’être proposé en premier. Mentionne un profil plan B non coché s’il apporte beaucoup.",
    "- Si un filtre ne filtre rien dans la base, ne le propose pas.",
    "- Tu ne modifies rien toi-même : le recruteur verra l’effet et confirmera.",
    "- Pas de liste à puces, pas de markdown.",
    `Réponds en JSON : {"reply": "ta réponse", "suggest": une de ${open.map((k) => `"${k}"`).join(", ") || "aucune"} ou null}. « suggest » = le filtre que tu proposes d’élargir EN PREMIER dans ta réponse (sa clé entre crochets), null si tu n’en proposes pas.`,
  ].join("\n");
}

/** Numbers written in a text (« 1 240 » as 1240). */
function numbers(s: string): number[] {
  return (s.match(/\d[\d   ]*\d|\d/g) ?? []).map((n) => Number(n.replace(/[   ]/g, "")));
}

function json(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

export async function filtersAdvice(env: GroqEnv, body: Record<string, unknown>, res: ServerResponse): Promise<void> {
  const question = text(body.question, 600).trim();
  const sheet = text(body.sheet, 4000).trim();
  if (!question || !sheet) return json(res, 400, { error: "question et filtres attendus" });
  const open = (Array.isArray(body.open) ? body.open : []).filter((k): k is (typeof KEYS)[number] => KEYS.includes(k as (typeof KEYS)[number]));
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((t): t is Turn => !!t && typeof t === "object" && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-6)
    .map((t) => ({ role: t.role, content: t.text.slice(0, 800) }));

  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const { content, model } = await groqOnce(
      env,
      [env.model, env.spareModel ?? ""],
      [{ role: "system", content: prompt(text(body.title, 200), sheet, open) }, ...history, { role: "user", content: question }],
      { json: true, temperature: 0.4, signal: controller.signal, max: 600 },
    );
    const parsed = JSON.parse(content) as { reply?: unknown; suggest?: unknown };
    const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
    const allowed = new Set(numbers(`${sheet} ${question}`));
    // Years and small counts (« deux filtres », « 20 ans et plus ») may be said as they are.
    const offSheet = numbers(reply).filter((n) => n > 20 && !allowed.has(n));
    if (!reply || offSheet.length) {
      console.warn(`[conseil] réponse écartée (${model}) : ${offSheet.length ? `chiffres hors base ${offSheet.join(", ")}` : "vide"}`);
      return json(res, 502, { error: "réponse hors cadre" });
    }
    const suggest = open.includes(parsed.suggest as (typeof KEYS)[number]) ? parsed.suggest : null;
    json(res, 200, { reply, suggest });
  } catch (e) {
    const message = (e as Error).message;
    if (message.startsWith("quota")) return json(res, 429, { error: "quota", retryAfter: restingFor([env.model, env.spareModel ?? ""]) || 60 });
    console.error("[conseil]", message);
    json(res, 502, { error: controller.signal.aborted ? "délai dépassé" : "Groq indisponible" });
  } finally {
    clearTimeout(timer);
  }
}
