import type { Locale, Theme } from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useSession } from "../auth/SessionContext";
import { db, ensureDefaultSettings, wipeLocalDeviceData } from "../db/database";
import { THEME_STORAGE_KEY } from "../hooks/useTheme";
import {
  fetchApiHealth,
  fetchAuthMe,
  googleConnectUrl,
  logoutApi,
  type AuthMe,
} from "../lib/api";
import { useAppUpdate } from "../lib/appUpdate";
import { syncWithCloud } from "../lib/cloudSync";
import { replaceLedgerFromOneMoneyCsv } from "../lib/importOneMoney";
import {
  downloadJson,
  exportSnapshot,
  importSnapshot,
} from "../lib/ledgerSnapshot";

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const {
    hasUnlockPassword,
    setupUnlockPassword,
    changeUnlockPassword,
    clearUnlockPassword,
    lock,
    refreshPasswordState,
  } = useSession();
  const { needRefresh, applyUpdate } = useAppUpdate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState<string | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [auth, setAuth] = useState<AuthMe | null>(null);
  const [authConfigured, setAuthConfigured] = useState<boolean | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const [unlockCurrent, setUnlockCurrent] = useState("");
  const [unlockNext, setUnlockNext] = useState("");
  const [unlockConfirm, setUnlockConfirm] = useState("");

  const settings = useLiveQuery(async () => {
    await ensureDefaultSettings();
    return db.settings.get("settings");
  });

  const googleLinked = Boolean(auth?.authenticated && auth.googleLinked);

  async function refreshAuth() {
    const [me, health] = await Promise.all([fetchAuthMe(), fetchApiHealth()]);
    setAuth(me);
    // Only update when health answered — a network blip must not hide Google UI.
    if (health.authConfigured !== null) {
      setAuthConfigured(health.authConfigured);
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

  async function onExportBackup() {
    setBusy(true);
    try {
      const payload = await exportSnapshot();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(`65coins-backup-${stamp}.json`, payload);
      setStatus(t("settings.exportOk"));
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function onImportBackup(file: File | null, mode: "merge" | "replace") {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      await importSnapshot(parsed, mode);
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

  async function onSetupUnlockPassword() {
    setBusy(true);
    setStatus(null);
    try {
      if (unlockNext.length < 4) {
        setStatus(t("auth.passwordTooShort"));
        return;
      }
      if (unlockNext !== unlockConfirm) {
        setStatus(t("auth.passwordMismatch"));
        return;
      }
      await setupUnlockPassword(unlockNext);
      setUnlockNext("");
      setUnlockConfirm("");
      setStatus(t("auth.setupPasswordOk"));
    } catch {
      setStatus(t("auth.setupPasswordFail"));
    } finally {
      setBusy(false);
    }
  }

  async function onChangeUnlockPassword() {
    setBusy(true);
    setStatus(null);
    try {
      if (unlockNext.length < 4) {
        setStatus(t("auth.passwordTooShort"));
        return;
      }
      if (unlockNext !== unlockConfirm) {
        setStatus(t("auth.passwordMismatch"));
        return;
      }
      const ok = await changeUnlockPassword(unlockCurrent, unlockNext);
      if (!ok) {
        setStatus(t("auth.changePasswordFail"));
        return;
      }
      setUnlockCurrent("");
      setUnlockNext("");
      setUnlockConfirm("");
      setStatus(t("auth.changePasswordOk"));
    } finally {
      setBusy(false);
    }
  }

  async function onClearUnlockPassword() {
    setBusy(true);
    setStatus(null);
    try {
      if (!unlockCurrent) {
        setStatus(t("auth.currentPasswordRequired"));
        return;
      }
      const ok = await clearUnlockPassword(unlockCurrent);
      if (!ok) {
        setStatus(t("auth.badPassword"));
        return;
      }
      setUnlockCurrent("");
      setUnlockNext("");
      setUnlockConfirm("");
      setStatus(t("settings.clearUnlockPasswordOk"));
    } finally {
      setBusy(false);
    }
  }

  async function onSyncNow() {
    setBusy(true);
    setStatus(null);
    setStatusError(false);
    try {
      await syncWithCloud();
      await refreshAuth();
      setStatusError(false);
      setStatus(t("settings.googleSyncOk"));
    } catch (err) {
      setStatusError(true);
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
        <p className="muted" style={{ margin: 0 }}>
          {t("settings.unlockPasswordHint")}
        </p>
        {hasUnlockPassword ? (
          <>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={t("auth.currentPassword")}
              value={unlockCurrent}
              onChange={(e) => setUnlockCurrent(digitsOnly(e.target.value))}
              autoComplete="current-password"
            />
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={t("auth.newPassword")}
              value={unlockNext}
              onChange={(e) => setUnlockNext(digitsOnly(e.target.value))}
              autoComplete="new-password"
            />
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={t("auth.confirmPassword")}
              value={unlockConfirm}
              onChange={(e) => setUnlockConfirm(digitsOnly(e.target.value))}
              autoComplete="new-password"
            />
            <button
              type="button"
              className="settings-btn settings-btn--primary"
              disabled={busy}
              onClick={() => void onChangeUnlockPassword()}
            >
              {t("settings.changeUnlockPassword")}
            </button>
            <button
              type="button"
              className="settings-btn"
              disabled={busy}
              onClick={() => void onClearUnlockPassword()}
            >
              {t("settings.clearUnlockPassword")}
            </button>
          </>
        ) : (
          <>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={t("auth.newPassword")}
              value={unlockNext}
              onChange={(e) => setUnlockNext(digitsOnly(e.target.value))}
              autoComplete="new-password"
            />
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={t("auth.confirmPassword")}
              value={unlockConfirm}
              onChange={(e) => setUnlockConfirm(digitsOnly(e.target.value))}
              autoComplete="new-password"
            />
            <button
              type="button"
              className="settings-btn settings-btn--primary"
              disabled={busy}
              onClick={() => void onSetupUnlockPassword()}
            >
              {t("settings.setUnlockPassword")}
            </button>
          </>
        )}
      </div>

      {authConfigured || googleLinked ? (
        <>
          <h3 className="section-title">{t("settings.googleBackup")}</h3>
          <div className="settings-stack">
            <p className="muted" style={{ margin: 0 }}>
              {t("settings.backupUnencryptedNotice")}
            </p>
            <p className="muted" style={{ margin: 0 }}>
              {googleLinked
                ? t("settings.googleConnected", { email: auth?.email })
                : t("settings.googleNotConnected")}
            </p>
            {auth?.lastBackupAt ? (
              <p className="muted" style={{ margin: 0 }}>
                {t("settings.googleLastBackup", { when: auth.lastBackupAt })}
              </p>
            ) : null}

            {googleLinked ? (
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
            ) : authConfigured ? (
              <a
                className="settings-btn settings-btn--primary"
                href={googleConnectUrl()}
              >
                {t("settings.googleConnect")}
              </a>
            ) : null}
          </div>
        </>
      ) : null}

      <h3 className="section-title">{t("settings.backup")}</h3>
      <div className="settings-stack">
        <p className="muted" style={{ margin: 0 }}>
          {t("settings.backupUnencryptedNotice")}
        </p>
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.exportBackup")}</div>
            <div className="muted">{t("settings.exportBackupHint")}</div>
          </div>
          <button
            type="button"
            className="settings-btn settings-btn--compact"
            disabled={busy}
            onClick={() => void onExportBackup()}
          >
            {t("settings.export")}
          </button>
        </div>
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.importBackupMerge")}</div>
          </div>
          <label className="settings-btn settings-btn--compact">
            {t("settings.chooseFile")}
            <input
              type="file"
              accept="application/json,.json"
              hidden
              disabled={busy}
              onChange={(e) =>
                void onImportBackup(e.target.files?.[0] ?? null, "merge")
              }
            />
          </label>
        </div>
        <div className="settings-action">
          <div className="settings-action__text">
            <div>{t("settings.importBackupReplace")}</div>
            <div className="muted">{t("settings.importBackupReplaceHint")}</div>
          </div>
          <label className="settings-btn settings-btn--compact">
            {t("settings.chooseFile")}
            <input
              type="file"
              accept="application/json,.json"
              hidden
              disabled={busy}
              onChange={(e) =>
                void onImportBackup(e.target.files?.[0] ?? null, "replace")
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

      {status ? (
        <p className={statusError ? "form-error" : "muted"}>{status}</p>
      ) : null}

      <div className="settings-version" style={{ marginTop: "1.5rem" }}>
        {needRefresh ? (
          <div className="settings-stack" style={{ marginBottom: "0.75rem" }}>
            <p className="muted" style={{ margin: 0 }}>
              {t("settings.updateVersionHint")}
            </p>
            <button
              type="button"
              className="settings-btn settings-btn--primary"
              onClick={() => applyUpdate()}
            >
              {t("settings.updateVersion")}
            </button>
          </div>
        ) : null}
        <p className="muted" style={{ margin: 0 }}>
          {t("settings.appVersion", { version: __APP_VERSION__ })}
          <br />
          {t("settings.appReleasedAt", {
            releasedAt: new Date(__APP_RELEASED_AT__).toLocaleString(i18n.language, {
              dateStyle: "medium",
              timeStyle: "short",
            }),
          })}
        </p>
      </div>
    </section>
  );
}
