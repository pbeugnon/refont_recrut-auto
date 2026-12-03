import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { scopingHandler } from "./server/scoping";

// The scoping assistant calls Groq through the dev (and preview) server: GROQ_API_KEY is read
// from .env on this machine and never reaches the browser. Without a key, the chat uses the mock.
function groqApi(env: Record<string, string>): Plugin {
  const handler = scopingHandler({
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MODEL || "openai/gpt-oss-120b",
    extractModel: env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b",
  });
  return {
    name: "recrutauto-groq-api",
    configureServer(server) {
      server.middlewares.use("/api/scoping", handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/scoping", handler);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), groqApi(loadEnv(mode, process.cwd(), ""))],
  server: { port: 5173 },
}));
