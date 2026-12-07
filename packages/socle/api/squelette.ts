import type { IncomingMessage, ServerResponse } from "node:http";

// The api of a stage that is not built yet. It answers already, so that the route exists from the
// first day: GET /etat says what the front simulates today and what is left to build; any other
// call answers 501. The owner of the stage replaces it with the real routes, one at a time.

export interface StageAConstruire {
  /** Folder name under modules/. */
  module: string;
  /** Name of the stage, as the product says it. */
  etape: string;
  /** What the front plays today without a back (and where). */
  simule: string[];
  /** What the api must do. */
  aConstruire: string[];
}

export function stageHandler(info: StageAConstruire) {
  return (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname.replace(/\/+$/, "") || "/";
    const ok = req.method === "GET" && (path === "/" || path === "/etat");
    res.statusCode = ok ? 200 : 501;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(ok ? { ...info, etat: "à construire" } : { message: `${info.etape} : route à construire (${req.method} ${path})` }));
  };
}
