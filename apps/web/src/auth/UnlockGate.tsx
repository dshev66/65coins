import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { wipeLocalDeviceData } from "../db/database";
import { THEME_STORAGE_KEY, useTheme } from "../hooks/useTheme";
import { useSession } from "./SessionContext";

/** Digits only — keeps iOS numeric keypad useful for PIN-style unlock. */
function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function UnlockGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  useTheme();
  const {
    unlocked,
    hasPasswordConfigured,
    unlock,
    setupPassword,
    refreshPasswordState,
  } = useSession();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    void refreshPasswordState();
  }, [refreshPasswordState]);

  if (hasPasswordConfigured === null) {
    return (
      <div className="unlock-screen">
        <p>{t("common.loading")}</p>
      </div>
    );
  }

  if (unlocked) return <>{children}</>;

  const isSetup = !hasPasswordConfigured;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSetup) {
        if (password.length < 4) {
          setError(t("auth.passwordTooShort"));
          return;
        }
        if (password !== confirm) {
          setError(t("auth.passwordMismatch"));
          return;
        }
        await setupPassword(password);
      } else {
        const ok = await unlock(password);
        if (!ok) setError(t("auth.badPassword"));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function onWipeDevice() {
    setBusy(true);
    setError(null);
    try {
      await wipeLocalDeviceData();
      try {
        localStorage.removeItem(THEME_STORAGE_KEY);
        localStorage.removeItem("lastCloudPushDate");
      } catch {
        /* ignore */
      }
      setPassword("");
      setConfirm("");
      setConfirmWipe(false);
      await refreshPasswordState();
    } catch (err) {
      setError(
        t("auth.forgotPasswordError", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
      setConfirmWipe(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="unlock-screen">
      <form className="unlock-card" onSubmit={(e) => void onSubmit(e)}>
        <h1>{t("app.name")}</h1>
        {isSetup && <p className="muted">{t("auth.setupHint")}</p>}
        <label className="unlock-field">
          <span>{t("auth.password")}</span>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={isSetup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(digitsOnly(e.target.value))}
            required
            minLength={4}
          />
        </label>
        {isSetup && (
          <label className="unlock-field">
            <span>{t("auth.confirmPassword")}</span>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(digitsOnly(e.target.value))}
              required
              minLength={4}
            />
          </label>
        )}
        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="unlock-submit" disabled={busy}>
          {busy
            ? t("common.loading")
            : isSetup
              ? t("auth.createPassword")
              : t("auth.unlock")}
        </button>

        {!isSetup && (
          <div className="unlock-forgot">
            {confirmWipe ? (
              <div className="unlock-forgot__confirm">
                <p>
                  <Trans
                    i18nKey="auth.forgotPasswordConfirm"
                    components={{ strong: <strong /> }}
                  />
                </p>
                <div className="unlock-forgot__actions">
                  <button
                    type="button"
                    className="unlock-forgot__cancel"
                    disabled={busy}
                    onClick={() => setConfirmWipe(false)}
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="button"
                    className="unlock-forgot__danger"
                    disabled={busy}
                    onClick={() => void onWipeDevice()}
                  >
                    {busy
                      ? t("common.loading")
                      : t("auth.forgotPasswordConfirmAction")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="unlock-forgot__link"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setConfirmWipe(true);
                }}
              >
                {t("auth.forgotPassword")}
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
