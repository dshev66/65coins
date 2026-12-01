import { useLiveQuery } from "dexie-react-hooks";
import { useEffect } from "react";
import { db, ensureDefaultSettings } from "../db/database";

export const THEME_STORAGE_KEY = "65coins-theme";

export function resolveTheme(
  theme: "light" | "dark" | "system",
): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return theme;
}

export function applyTheme(theme: "light" | "dark" | "system"): "light" | "dark" {
  const resolved = resolveTheme(theme);
  document.documentElement.setAttribute("data-theme", resolved);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* ignore quota / private mode */
  }
  return resolved;
}

export function applyStoredTheme(): void {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      applyTheme(stored);
      return;
    }
  } catch {
    /* ignore */
  }
  applyTheme("system");
}

export function useTheme() {
  const settings = useLiveQuery(async () => {
    await ensureDefaultSettings();
    return db.settings.get("settings");
  });

  useEffect(() => {
    if (!settings) return;
    applyTheme(settings.theme);
  }, [settings]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "system" || !stored) applyTheme("system");
      else if (settings?.theme === "system") applyTheme("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [settings?.theme]);

  return settings;
}
