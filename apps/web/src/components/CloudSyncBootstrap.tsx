import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { fetchAuthMe } from "../lib/api";
import { syncWithCloud } from "../lib/cloudSync";

/**
 * After unlock: pull+merge from Google before showing the app (when online),
 * so the first paint already has cloud data instead of a stale/empty local flash.
 * Later online events sync in the background without blocking UI.
 */
export function CloudSyncBootstrap({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        if (navigator.onLine) {
          const me = await fetchAuthMe();
          if (me.authenticated && me.googleLinked) {
            await syncWithCloud();
          }
        }
      } catch (err) {
        console.warn("Cloud sync skipped", err);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onOnline = () => {
      if (!ready) return;
      void syncWithCloud().catch((err) =>
        console.warn("Cloud sync on online failed", err),
      );
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [ready]);

  if (!ready) {
    return (
      <div className="unlock-screen">
        <p>{t("common.loading")}</p>
      </div>
    );
  }

  return <>{children}</>;
}
