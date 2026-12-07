import type { ServerResponse } from "node:http";
import { groqOnce, restingFor, type GroqEnv } from "../../scoping/api/scoping";

// POST /api/scoping { mode: "filtres" } — Speedway 03b « Affiner la recherche » : the recruiter talks
// about the filters of a launched campaign (« je n’ai pas assez de résultats », « quel filtre est le
// plus restrictif ? », « et les autres ? »). The client sends the filters as counted in the base
// (POST /api/base/filtres, written as a sheet) and what the campaign is about (the mission, the
// target profiles, the criteria); Groq answers like a senior recruiter who argues, and may name the
// filter it would open and ask for the chart. Every number of the answer must come from the sheet or
// the campaign; a slip is pointed out to Groq once, then the client answers from the sheet itself.
//
//   → { reply, suggest: "location" | … | null, chart: boolean }   429 { error: "quota", retryAfter }   502

const KEYS = ["experience", "location", "skills", "languages", "sectors", "contract"] as const;
type Key = (typeof KEYS)[number];
const TIMEOUT_MS = 14_000;

interface Turn {
  role: "user" | "assistant";
  text: string;
}

const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

function prompt(title: string, context: string, sheet: string, open: Key[]): string {
  return [
    "Tu es l’assistant de Speedway, l’outil de recrutement du cabinet Diametral, et tu parles à un recruteur qui a lancé un projet de recherche. Tu es un recruteur senior : tu connais le marché, tu as un avis et tu le défends.",
    "",
    `PROJET : ${title || "sans titre"}`,
    context || "(pas de détail sur la mission)",
    "",
    "FILTRES, COMPTÉS DANS LA BASE DE PROFILS DE DIAMETRAL (chiffres exacts) :",
    sheet,
    "",
    "COMMENT RÉPONDRE :",
    "- Réponds à la question posée, et seulement à elle. Si le recruteur enchaîne (« et les autres ? », « pourquoi ? », « et si je garde le secteur ? »), ne répète pas ta réponse précédente : avance.",
    "- Ta réponse suit toujours ce fil, en phrases liées (jamais une phrase seule) :",
    "  1. la réponse directe, chiffrée « de X à Y profils » ;",
    "  2. ce que ce filtre protège dans CETTE mission : relie-le à un élément précis du projet (un non négociable, le client, le budget, le rythme, un profil cible, ce qu’il y a à faire). Vérifie s’il contredit ou sert un non négociable : par exemple, ouvrir le secteur quand la mission exige une connaissance du secteur est un risque, dis-le ;",
    "  3. ton avis : garder ou ouvrir, et sinon quoi ouvrir à la place (une variante, deux filtres ensemble avec la ligne « sans … ni … », un profil plan B), avec le chiffre et le compromis que ça implique.",
    "- Argumente comme un recruteur qui a déjà mené ce genre de mission : ce qu’on gagne, ce qu’on perd, et ce que tu ferais à la place du recruteur.",
    "- N’invente aucun fait sur le projet : ce que tu dis de la mission, du client ou des profils vient de la fiche ci-dessus. Ce qui vient de ton expérience, présente-le comme ton avis (« d’expérience », « à mon avis »). N’appelle « non négociable » ou « requis » que ce que la fiche marque comme tel.",
    "- Un critère non négociable ou imposé par la mission (contrat d’une mission en freelance, lieu imposé par le client…) ne s’enlève pas à la légère : dis-le franchement, et propose plutôt d’ouvrir un autre filtre, un profil plan B, ou une variante (région au lieu de ville, fourchette d’expérience plus large, niveau de langue).",
    "- Tu peux ne pas être d’accord avec le recruteur, poliment. Tu peux dire qu’une liste courte est normale pour un profil rare, et que la qualité compte plus que le volume.",
    "- Écris les passages comme dans la fiche, toujours depuis le nombre d’aujourd’hui : « de 3 à 32 profils » (3 = aujourd’hui), jamais à l’envers. Cite UNIQUEMENT des chiffres présents ci-dessus (base ou projet). Ne calcule pas de nouveau total : pour deux filtres ensemble, utilise la ligne « sans … ni … » s’il y en a une. Pas de pourcentage, rien sur LinkedIn.",
    "- Si tu conseilles d’ouvrir ou de remplacer un filtre (même « si le volume devient critique »), mets sa clé dans [[propose:…]] : le recruteur aura un bouton pour préparer la modification.",
    "- Vouvoie. Quatre à sept phrases, en DEUX paragraphes séparés par une ligne vide (le constat, puis ton avis). Pas de liste à puces, pas de markdown, pas de titre. Pour « et les autres ? », passe en revue les autres filtres en disant pour chacun s’il vaut la peine d’être touché.",
    "- Si le recruteur demande un graphique, un visuel ou un schéma : Speedway affiche lui-même sous ta réponse un graphique de ce que retire chaque filtre. Dis-le en une phrase, puis commente ce qu’il montre.",
    "- Tu ne modifies rien toi-même : si tu recommandes d’ouvrir un filtre, Speedway propose la modification et le recruteur confirme.",
    "",
    "Termine ta réponse par une ligne seule, entre doubles crochets :",
    `- [[propose:CLÉ]] si tu recommandes d’ouvrir un filtre en premier, avec CLÉ parmi ${open.length ? open.join(", ") : "(aucune)"} (la clé entre crochets dans la liste des filtres) ;`,
    "- [[propose:aucun]] si tu ne recommandes pas d’en ouvrir un.",
    "Ajoute [[graphique]] sur la même ligne si le recruteur a demandé un graphique.",
  ].join("\n");
}

/** Numbers written in a text (« 1 240 » as 1240). */
function numbers(s: string): number[] {
  return (s.match(/\d[\d   ]*\d|\d/g) ?? []).map((n) => Number(n.replace(/[   ]/g, "")));
}

/** What the answer may quote: the numbers given, their gaps, years and small counts. */
function allowedNumbers(given: string): Set<number> {
  const base = [...new Set(numbers(given))];
  const allowed = new Set(base);
  for (const a of base) for (const b of base) if (a > b) allowed.add(a - b);
  for (let i = 0; i <= 20; i++) allowed.add(i);
  return allowed;
}

/** The reply without its closing tags, and what they say. */
function readTags(raw: string, open: Key[]): { reply: string; suggest: Key | null; chart: boolean } {
  const tags = [...raw.matchAll(/\[\[\s*([^\]]+?)\s*\]\]/g)].map((m) => m[1].toLowerCase());
  const asked = tags.find((t) => t.startsWith("propose:"))?.slice("propose:".length).trim();
  const reply = raw
    .replace(/\[\[[^\]]*\]\]/g, "")
    .replace(/\*\*/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { reply, suggest: open.includes(asked as Key) ? (asked as Key) : null, chart: tags.includes("graphique") };
}

function json(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

export async function filtersAdvice(env: GroqEnv, body: Record<string, unknown>, res: ServerResponse): Promise<void> {
  const question = text(body.question, 600).trim();
  const sheet = text(body.sheet, 5000).trim();
  const context = text(body.context, 4000).trim();
  if (!question || !sheet) return json(res, 400, { error: "question et filtres attendus" });
  const open = (Array.isArray(body.open) ? body.open : []).filter((k): k is Key => KEYS.includes(k as Key));
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((t): t is Turn => !!t && typeof t === "object" && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-8)
    .map((t) => ({ role: t.role, content: t.text.slice(0, 1200) }));

  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const models = [env.model, env.spareModel ?? ""];
  const allowed = allowedNumbers(`${sheet}\n${context}\n${question}\n${history.map((h) => h.content).join("\n")}`);
  const messages = [{ role: "system", content: prompt(text(body.title, 200), context, sheet, open) }, ...history, { role: "user", content: question }];
  try {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { content, model } = await groqOnce(env, models, messages, { json: false, temperature: 0.6, signal: controller.signal, max: 2000, effort: "medium" });
      const { reply, suggest, chart } = readTags(content, open);
      const offSheet = [...new Set(numbers(reply).filter((n) => !allowed.has(n)))];
      if (reply && !offSheet.length) return json(res, 200, { reply, suggest, chart });
      console.warn(`[conseil] essai ${attempt} écarté (${model}) : ${offSheet.length ? `chiffres hors base ${offSheet.join(", ")}` : "vide"}`);
      // Once: the slip is pointed out, and the answer written again.
      messages.push(
        { role: "assistant", content },
        {
          role: "user",
          content: `Tu as cité ${offSheet.length ? offSheet.join(", ") : "rien"}, qui n’est pas dans les chiffres de la base. Réécris ta réponse en n’utilisant que les chiffres donnés (aucun calcul de total), avec la même ligne finale entre doubles crochets.`,
        },
      );
    }
    json(res, 502, { error: "réponse hors cadre" });
  } catch (e) {
    const message = (e as Error).message;
    if (message.startsWith("quota")) return json(res, 429, { error: "quota", retryAfter: restingFor(models) || 60 });
    console.error("[conseil]", message);
    json(res, 502, { error: controller.signal.aborted ? "délai dépassé" : "Groq indisponible" });
  } finally {
    clearTimeout(timer);
  }
}
