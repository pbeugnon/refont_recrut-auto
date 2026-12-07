import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { baseHandler } from "./modules/sourcing/api/base";
import { reunionHandler } from "./modules/scoping/api/reunion";
import { scopingHandler } from "./modules/scoping/api/scoping";
import { voixHandler } from "./modules/scoping/api/voix";

// The scoping assistant calls Groq through the dev (and preview) server: GROQ_API_KEY is read
// from .env on this machine and never reaches the browser. Without a key, the chat uses the mock.
const groqEnv = (env: Record<string, string>) => ({
  apiKey: env.GROQ_API_KEY,
  model: env.GROQ_MODEL || "openai/gpt-oss-120b",
  extractModel: env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b",
  spareModel: env.GROQ_SPARE_MODEL || "qwen/qwen3.8-27b",
});

function groqApi(env: Record<string, string>): Plugin {
  const groq = groqEnv(env);
  const handler = scopingHandler(groq);
  // A scoping meeting recorded live (01d, test): the notes of the fiche as the transcript grows.
  const reunion = reunionHandler(groq);
  // The voice version of 01 hears through Whisper on Groq (modules/scoping/api/voix.ts); the audio is not kept.
  const voix = voixHandler({ apiKey: env.GROQ_API_KEY, model: env.GROQ_WHISPER_MODEL || "whisper-large-v3", spareModel: env.GROQ_WHISPER_SPARE_MODEL || "whisper-large-v3-turbo" });
  return {
    name: "recrutauto-groq-api",
    configureServer(server) {
      server.middlewares.use("/api/scoping", handler);
      server.middlewares.use("/api/voix", voix);
      server.middlewares.use("/api/reunion", reunion);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/scoping", handler);
      server.middlewares.use("/api/voix", voix);
      server.middlewares.use("/api/reunion", reunion);
    },
  };
}

// The fictitious Speedway base (data/speedway.db, npm run base), read-only, for the screens that
// show the whole team's data (15 · Base de profils, 19 · Monitoring). Without the file, they fall
// back to their demo data.
function baseApi(env: Record<string, string>): Plugin {
  const handler = baseHandler(groqEnv(env));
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
  plugins: [react(), groqApi(loadEnv(mode, process.cwd(), "")), baseApi(loadEnv(mode, process.cwd(), ""))],
  // The base is regenerated in place: not a source file to watch.
  server: { port: 5173, watch: { ignored: ["**/data/**"] } },
}));
