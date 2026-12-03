import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ToastProvider } from "./components/Toast";
import { PipelineProvider } from "./data/pipeline";
import { SessionProvider } from "./data/session";
import { SettingsProvider } from "./data/settings";
import { CampaignStoreProvider } from "./data/store";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/scoping.css";
import "./styles/pages.css";
import "./styles/campaign.css";
import "./styles/approach.css";
import "./styles/shared.css";
import "./styles/beta.css";
import "./styles/relations.css";
import "./styles/omega.css";
import "./styles/transverse.css";
import "./styles/speedway-accueil.css";
import "./styles/speedway-campagnes.css";
import "./styles/speedway-arrivee.css";
import "./styles/speedway-besoin.css";
import "./styles/speedway-vocal.css";
import "./styles/speedway-lancement.css";
import "./styles/speedway-reunion.css";

// No StrictMode: the streaming hook starts exchanges from effects, and the double
// mount in development would abort them.
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <SessionProvider>
      <CampaignStoreProvider>
        <PipelineProvider>
          <ToastProvider>
            <SettingsProvider>
              <App />
            </SettingsProvider>
          </ToastProvider>
        </PipelineProvider>
      </CampaignStoreProvider>
    </SessionProvider>
  </BrowserRouter>,
);
