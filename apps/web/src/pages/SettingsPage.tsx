import type { Locale, Theme } from "@65coins/core";
import type { EncryptedPayload } from "@65coins/crypto";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useSession } from "../auth/SessionContext";
import { db, ensureDefaultSettings, wipeLocalDeviceData } from "../db/database";
import { THEME_STORAGE_KEY } from "../hooks/useTheme";
import {
  fetchAuthMe,
  googleConnectUrl,
  logoutApi,
  type AuthMe,
} from "../lib/api";
import { syncWithCloud } from "../lib/cloudSync";
import { replaceLedgerFromOneMoneyCsv } from "../lib/importOneMoney";
import {
  downloadJson,
  exportEncryptedSnapshot,
  importEncryptedSnapshot,
} from "../lib/ledgerSnapshot";

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { sessionPassword, changePassword, lock, refreshPasswordState } =
    useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [nextPw, setNextPw] = useState("");
  const [auth, setAuth] = useState<AuthMe | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const settings = useLiveQuery(async () => {
    await ensureDefaultSettings();
    return db.settings.get("settings");
  });

  async function refreshAuth() {
    try {
      setAuth(await fetchAuthMe());
    } catch {
      setAuth({ authenticated: false });
    }
  }

  useEffect(() => {
    void refreshAuth();
  }, []);

  useEffect(() => {
    const g = searchParams.get("google");
    if (!g) return;
    if (g === "connected") setStatus(t("settings.googleSyncOk"));
    if (g === "error" || g === "norefresh") {
      setStatus(t("settings.googleSyncError", { message: g }));
    }
    setSearchParams({}, { replace: true });
    void refreshAuth();
  }, [searchParams, setSearchParams, t]);

  async function updateTheme(theme: Theme) {
    if (!settings) return;
    await db.settings.put({
      ...settings,
      theme,
      updatedAt: new Date().toISOString(),
    });
  }

  async function updateLocale(locale: Locale) {
    if (!settings) return;
    await db.settings.put({
      ...settings,
      locale,
      updatedAt: new Date().toISOString(),
    });
    await i18n.changeLanguage(locale);
  }

  async function onImportCsv(file: File | null) {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const text = await file.text();
      const result = await replaceLedgerFromOneMoneyCsv(text);
      setStatus(
        t("settings.importResult", {
          accounts: result.accounts,
          categories: result.categories,
          transactions: result.transactions,
          warnings: result.warnings.length,
        }),
      );
    } catch (err) {
      setStatus(
        t("settings.importError", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onExportEncrypted() {
    if (!sessionPassword) {
      setStatus(t("auth.sessionRequired"));
      return;
    }
    setBusy(true);
    try {
      const payload = await exportEncryptedSnapshot(sessionPassword);
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(`65coins-backup-${stamp}.json`, payload);
      setStatus(t("settings.exportOk"));
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function onImportEncrypted(file: File | null, mode: "merge" | "replace") {
    if (!file || !sessionPassword) {
      setStatus(t("auth.sessionRequired"));
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const parsed = JSON.parse(await file.text()) as EncryptedPayload;
      await importEncryptedSnapshot(parsed, sessionPassword, mode);
      setStatus(
        mode === "merge" ? t("settings.importMergeOk") : t("settings.importReplaceOk"),
      );
    } catch (err) {
      setStatus(
        t("settings.importError", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onChangePassword() {
    setBusy(true);
    setStatus(null);
    try {
      const ok = await changePassword(currentPw, nextPw);
      if (!ok) {
        setStatus(t("auth.changePasswordFail"));
        return;
      }
      setCurrentPw("");
      setNextPw("");
      setStatus(t("auth.changePasswordOk"));
    } finally {
      setBusy(false);
    }
  }

  async function onSyncNow() {
    if (!sessionPassword) {
      setStatus(t("auth.sessionRequired"));
      return;
    }
    setBusy(true);
    try {
      await syncWithCloud(sessionPassword);
      await refreshAuth();
      setStatus(t("settings.googleSyncOk"));
    } catch (err) {
      setStatus(
        t("settings.googleSyncError", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onDisconnectGoogle() {
    setBusy(true);
    try {
      await logoutApi();
      await refreshAuth();
      setStatus(t("settings.googleNotConnected"));
    } finally {
      setBusy(false);
    }
  }

  async function onWipeDevice() {
    setBusy(true);
    setStatus(null);
    try {
      await wipeLocalDeviceData();
      try {
        localStorage.removeItem(THEME_STORAGE_KEY);
        localStorage.removeItem("lastCloudPushDate");
      } catch {
        /* ignore */
      }
      lock();
      await refreshPasswordState();
      window.location.assign("/");
    } catch (err) {
      setStatus(
        t("settings.wipeError", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
      setBusy(false);
      setConfirmWipe(false);
    }
  }

  const theme = settings?.theme ?? "system";
  const locale = (settings?.locale ?? i18n.language) as Locale;

  return (
    <section className="page-card settings-page">
      <div className="settings-field">
        <span className="settings-field__label">{t("settings.theme")}</span>
        <div className="segmented segmented--3" role="group" aria-label={t("settings.theme")}>
          <button
            type="button"
            className={theme === "system" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => void updateTheme("system")}
          >
            {t("settings.themeSystem")}
          </button>
          <button
            type="button"
            className={theme === "light" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => void updateTheme("light")}
          >
            {t("settings.themeLight")}
          </button>
          <button
            type="button"
            className={theme === "dark" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => void updateTheme("dark")}
          >
            {t("settings.themeDark")}
          </button>
        </div>
      </div>

      <div className="settings-field">
        <span className="settings-field__label">{t("settings.language")}</span>
        <div className="segmented segmented--2" role="group" aria-label={t("settings.language")}>
          <button
            type="button"
            className={locale === "ru" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => void updateLocale("ru")}
          >
            {t("settings.languageRu")}
          </button>
          <button
            type="button"
            className={locale === "en" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => void updateLocale("en")}
          >
            {t("settings.languageEn")}
          </button>
        </div>
      </div>

      <h3 className="section-title">{t("settings.security")}</h3>
      <div className="settings-stack">
        <input
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder={t("auth.password")}
          value={currentPw}
          onChange={(e) => setCurrentPw(e.target.value.replace(/\D/g, ""))}
          autoComplete="current-password"
        />
        <input
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder={t("auth.newPassword")}
          value={nextPw}
          onChange={(e) => setNextPw(e.target.value.replace(/\D/g, ""))}
          autoComplete="new-password"
        />
        <button
          type="button"
          className="settings-btn settings-btn--primary"
          disabled={busy}
          onClick={() => void onChangePassword()}
        >
          {t("auth.changePassword")}
        </button>
        <button type="button" className="settings-btn" onClick={lock}>
          {t("auth.lock")}
        </button>
      </div>

      <h3 className="section-title">{t("settings.googleBackup")}</h3>
      <div className="settings-stack">
        <p className="muted" style={{ margin: 0 }}>
          {auth?.authenticated && auth.googleLinked
            ? t("settings.googleConnected", { email: auth.email })
            : t("settings.googleNotConnected")}
        </p>
        {auth?.lastBackupAt ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("settings.googleLastBackup", { when: auth.lastBackupAt })}
          </p>
        ) : null}
        {auth?.authenticated && auth.googleLinked ? (
          <>
            <button
              type="button"
              className="settings-btn settings-btn--primary"
              disabled={busy}
              onClick={() => void onSyncNow()}
            >
              {t("settings.googleSyncNow")}
            </button>
            <button
              type="button"
              className="settings-btn"
              disabled={busy}
              onClick={() => void onDisconnectGoogle()}
            >
              {t("settings.googleDisconnect")}
            </button>
          </>
        ) : (
          <a className="settings-btn settings-btn--primary" href={googleConnectUrl()}>
            {t("settings.googleConnect")}
          </a>
        )}
      </div>

      <h3 className="section-title">{t("settings.backup")}</h3>
      <div className="settings-stack">
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.exportEncrypted")}</div>
            <div className="muted">{t("settings.exportEncryptedHint")}</div>
          </div>
          <button
            type="button"
            className="settings-btn settings-btn--compact"
            disabled={busy}
            onClick={() => void onExportEncrypted()}
          >
            {t("settings.export")}
          </button>
        </div>
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.importEncryptedMerge")}</div>
          </div>
          <label className="settings-btn settings-btn--compact">
            {t("settings.chooseFile")}
            <input
              type="file"
              accept="application/json,.json"
              hidden
              disabled={busy}
              onChange={(e) =>
                void onImportEncrypted(e.target.files?.[0] ?? null, "merge")
              }
            />
          </label>
        </div>
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.importEncryptedReplace")}</div>
            <div className="muted">{t("settings.importEncryptedReplaceHint")}</div>
          </div>
          <label className="settings-btn settings-btn--compact">
            {t("settings.chooseFile")}
            <input
              type="file"
              accept="application/json,.json"
              hidden
              disabled={busy}
              onChange={(e) =>
                void onImportEncrypted(e.target.files?.[0] ?? null, "replace")
              }
            />
          </label>
        </div>
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.importCsv")}</div>
            <div className="muted">{t("settings.importCsvHint")}</div>
          </div>
          <label className="settings-btn settings-btn--compact">
            {busy ? t("common.loading") : t("settings.chooseFile")}
            <input
              type="file"
              accept=".csv,text/csv"
              hidden
              disabled={busy}
              onChange={(e) => void onImportCsv(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      </div>

      <h3 className="section-title">{t("settings.dangerZone")}</h3>
      <div className="settings-stack">
        <div className="muted" style={{ margin: 0 }}>
          {t("settings.wipeDeviceHint")}
        </div>
        {confirmWipe ? (
          <div className="settings-confirm">
            <p>{t("settings.wipeDeviceConfirm")}</p>
            <div className="settings-confirm__actions">
              <button
                type="button"
                className="settings-btn"
                disabled={busy}
                onClick={() => setConfirmWipe(false)}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="settings-btn settings-btn--danger"
                disabled={busy}
                onClick={() => void onWipeDevice()}
              >
                {t("settings.wipeDevice")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="settings-btn settings-btn--danger"
            disabled={busy}
            onClick={() => setConfirmWipe(true)}
          >
            {t("settings.wipeDevice")}
          </button>
        )}
      </div>

      {status ? <p className="muted">{status}</p> : null}

      <p className="muted settings-version" style={{ marginTop: "1.5rem" }}>
        {t("settings.appVersion", { version: __APP_VERSION__ })}
        <br />
        {t("settings.appReleasedAt", {
          releasedAt: new Date(__APP_RELEASED_AT__).toLocaleString(i18n.language, {
            dateStyle: "medium",
            timeStyle: "short",
          }),
        })}
      </p>
    </section>
  );
}
