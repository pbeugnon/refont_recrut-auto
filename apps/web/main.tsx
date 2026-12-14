import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { Porte } from "../../packages/socle/web/composants/Porte";
import { ToastProvider } from "../../packages/socle/web/composants/Toast";
import { PipelineProvider } from "../../packages/socle/web/data/pipeline";
import { SessionProvider } from "../../packages/socle/web/data/session";
import { SettingsProvider } from "../../packages/socle/web/data/settings";
import { CampaignStoreProvider } from "../../packages/socle/web/data/store";
import "../../packages/socle/styles/tokens.css";
import "../../packages/socle/styles/base.css";
import "../../packages/socle/styles/shell.css";
import "../../modules/scoping/web/styles/scoping.css";
import "../../packages/socle/styles/pages.css";
import "../../packages/socle/styles/campaign.css";
import "../../modules/hunting/web/styles/approach.css";
import "../../packages/socle/styles/shared.css";
import "../../modules/processing/web/styles/beta.css";
import "../../modules/farming/web/styles/relations.css";
import "../../modules/offering/web/styles/omega.css";
import "../../packages/socle/styles/transverse.css";
import "./styles/speedway-accueil.css";
import "./styles/speedway-campagnes.css";
import "../../modules/scoping/web/styles/speedway-arrivee.css";
import "../../modules/scoping/web/styles/speedway-besoin.css";
import "../../modules/scoping/web/styles/speedway-vocal.css";
import "../../modules/scoping/web/styles/speedway-lancement.css";
import "../../modules/scoping/web/styles/speedway-reunion.css";

// No StrictMode: the streaming hook starts exchanges from effects, and the double
// mount in development would abort them.
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Porte>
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
    </Porte>
  </BrowserRouter>,
);
