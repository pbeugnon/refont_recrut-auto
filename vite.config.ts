import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { baseHandler } from "./server/base";
import { scopingHandler } from "./server/scoping";
import { voixHandler } from "./server/voix";

// The scoping assistant calls Groq through the dev (and preview) server: GROQ_API_KEY is read
// from .env on this machine and never reaches the browser. Without a key, the chat uses the mock.
function groqApi(env: Record<string, string>): Plugin {
  const handler = scopingHandler({
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MODEL || "openai/gpt-oss-120b",
    extractModel: env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b",
    spareModel: env.GROQ_SPARE_MODEL || "qwen/qwen3.8-27b",
  });
  // The voice version of 01 hears through Whisper on Groq (server/voix.ts); the audio is not kept.
  const voix = voixHandler({ apiKey: env.GROQ_API_KEY, model: env.GROQ_WHISPER_MODEL || "whisper-large-v3" });
  return {
    name: "recrutauto-groq-api",
    configureServer(server) {
      server.middlewares.use("/api/scoping", handler);
      server.middlewares.use("/api/voix", voix);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/scoping", handler);
      server.middlewares.use("/api/voix", voix);
    },
  };
}

// The fictitious Speedway base (data/speedway.db, npm run base), read-only, for the screens that
// show the whole team's data (15 · Base de profils, 19 · Monitoring). Without the file, they fall
// back to their demo data.
function baseApi(): Plugin {
  const handler = baseHandler();
  return {
    name: "speedway-base-api",
    configureServer(server) {
      server.middlewares.use("/api/base", handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/base", handler);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), groqApi(loadEnv(mode, process.cwd(), "")), baseApi()],
  // The base is regenerated in place: not a source file to watch.
  server: { port: 5173, watch: { ignored: ["**/data/**"] } },
}));
