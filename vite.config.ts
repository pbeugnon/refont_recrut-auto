import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { apiRoutes } from "./apps/api/routes";

// The /api routes (apps/api/routes.ts), served by the dev (and preview) server as on Vercel.
// GROQ_API_KEY is read from .env on this machine and never reaches the browser: without a key,
// the assistant answers with its local engine, and the voice falls back on the browser's.
// Without data/speedway.db (npm run base), the screens of the base fall back to their demo data.
function api(env: Record<string, string>): Plugin {
  const routes = Object.entries(apiRoutes(env));
  return {
    name: "speedway-api",
    configureServer(server) {
      for (const [route, handler] of routes) server.middlewares.use(`/api/${route}`, handler);
    },
    configurePreviewServer(server) {
      for (const [route, handler] of routes) server.middlewares.use(`/api/${route}`, handler);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), api(loadEnv(mode, process.cwd(), ""))],
  // The base is regenerated in place: not a source file to watch.
  server: { port: 5173, watch: { ignored: ["**/data/**"] } },
}));
