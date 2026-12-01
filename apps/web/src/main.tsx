import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App";
import { SessionProvider } from "./auth/SessionContext";
import { ensureDefaultSettings } from "./db/database";
import { applyTheme } from "./hooks/useTheme";
import i18n from "./i18n";
import { materializeDueRecurrencesLocal } from "./lib/materializeRecurrences";
import "./styles/global.css";

/**
 * Auto-reload when a new service worker activates after deploy.
 * Also re-check for updates when the app returns to foreground
 * (important for iOS standalone PWAs that stay suspended).
 */
registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const check = () => {
      void registration.update();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    window.addEventListener("focus", check);
  },
});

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
