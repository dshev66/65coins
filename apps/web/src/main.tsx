import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { SessionProvider } from "./auth/SessionContext";
import { ensureDefaultSettings } from "./db/database";
import { applyTheme } from "./hooks/useTheme";
import i18n from "./i18n";
import { bootAppUpdate } from "./lib/appUpdate";
import { materializeDueRecurrencesLocal } from "./lib/materializeRecurrences";
import "./styles/global.css";

/**
 * Prompt-mode SW registration: Settings shows “Update version” when a new
 * build is waiting. Also re-check on foreground (iOS standalone PWAs).
 */
bootAppUpdate();

async function bootstrap() {
  const settings = await ensureDefaultSettings();
  applyTheme(settings.theme);
  if (settings.locale && i18n.language !== settings.locale) {
    await i18n.changeLanguage(settings.locale);
  }

  try {
    await materializeDueRecurrencesLocal();
  } catch (err) {
    console.error("Failed to materialize recurrences", err);
  }

  const root = document.getElementById("root");
  if (!root) throw new Error("Root element #root not found");

  createRoot(root).render(
    <StrictMode>
      <SessionProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </SessionProvider>
    </StrictMode>,
  );

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      void materializeDueRecurrencesLocal();
    }
  };
  document.addEventListener("visibilitychange", onVisible);
}

void bootstrap();
