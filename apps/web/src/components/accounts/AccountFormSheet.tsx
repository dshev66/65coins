import { createId, type Account } from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../db/database";
import { APP_COLORS, nextPaletteColor } from "../../lib/palette";
import { SheetPortal } from "../SheetPortal";

export const ACCOUNT_CURRENCIES = [
  "RUB",
  "USD",
  "EUR",
  "THB",
  "KZT",
  "GBP",
  "CNY",
  "TRY",
  "AED",
  "JPY",
  "USDT",
  "USDC",
  "BTC",
  "ETH",
] as const;

type Props = {
  account?: Account;
  defaultCurrency?: string;
  onClose: () => void;
};

function parseOpeningBalance(raw: string): number | null {
  const normalized = raw.replace(/\s/g, "").replace(",", ".");
  if (!normalized) return 0;
  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 1e6) / 1e6;
}

export function AccountFormSheet({
  account,
  defaultCurrency = "RUB",
  onClose,
}: Props) {
  const { t } = useTranslation();
  const editing = !!account;

  const existingAccounts = useLiveQuery(() =>
    db.accounts.filter((a) => !a.deletedAt).toArray(),
  );

  const [name, setName] = useState(account?.name ?? "");
  const [currency, setCurrency] = useState(
    account?.currency ?? defaultCurrency,
  );
  const [color, setColor] = useState<string>(
    account?.color ?? APP_COLORS[5],
  );
  const [openingRaw, setOpeningRaw] = useState(
    account ? String(account.openingBalance) : "0",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const colorSeeded = useRef(!!account);

  useEffect(() => {
    if (colorSeeded.current || !existingAccounts) return;
    setColor(nextPaletteColor(existingAccounts.map((a) => a.color)));
    colorSeeded.current = true;
  }, [existingAccounts]);

  async function save() {
    const trimmed = name.trim().slice(0, 30);
    if (!trimmed) {
      setError(t("accounts.nameRequired"));
      return;
    }
    const openingBalance = parseOpeningBalance(openingRaw);
    if (openingBalance === null) {
      setError(t("accounts.openingInvalid"));
      return;
    }
    setSaving(true);
    setError(null);
    const ts = new Date().toISOString();
    try {
      if (account) {
        await db.accounts.put({
          ...account,
          name: trimmed,
          currency: currency.toUpperCase(),
          color,
          openingBalance,
          updatedAt: ts,
        });
      } else {
        await db.accounts.add({
          id: createId(),
          name: trimmed,
          currency: currency.toUpperCase(),
          icon: "card",
          color,
          type: "regular",
          creditLimit: 0,
          includeInTotal: true,
          openingBalance,
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        });
      }
      onClose();
    } catch {
      setError(t("accounts.saveError"));
      setSaving(false);
    }
  }

  /** Soft-delete: hide from pickers; transactions keep accountId. */
  async function remove() {
    if (!account) return;
    setSaving(true);
    setError(null);
    const ts = new Date().toISOString();
    try {
      await db.accounts.put({
        ...account,
        deletedAt: ts,
        updatedAt: ts,
      });
      onClose();
    } catch {
      setError(t("accounts.deleteError"));
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  const currencyOptions = Array.from(
    new Set([...ACCOUNT_CURRENCIES, currency.toUpperCase()]),
  );

  return (
    <SheetPortal>
    <div className="sheet-root" role="dialog" aria-modal="true">
      <button
        type="button"
        className="sheet-backdrop"
        aria-label={t("common.cancel")}
        onClick={onClose}
      />
      <div className="sheet">
        <div className="sheet__handle" />
        <h2 className="category-form__title">
          {editing ? t("accounts.edit") : t("accounts.add")}
        </h2>

        <div className="category-form__preview">
          <span
            className="account-color-preview"
            style={{ background: color }}
            aria-hidden
          />
          <span className="category-form__preview-name">
            {name.trim() || t("accounts.namePlaceholder")}
          </span>
        </div>

        <label className="category-form__field">
          <span>{t("accounts.name")}</span>
          <input
            value={name}
            maxLength={30}
            onChange={(e) => setName(e.target.value.slice(0, 30))}
            placeholder={t("accounts.namePlaceholder")}
            autoFocus
          />
        </label>

        <label className="category-form__field">
          <span>{t("accounts.currency")}</span>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-label={t("accounts.currency")}
          >
            {currencyOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>

        <div className="category-form__field">
          <span>{t("accounts.color")}</span>
          <div className="category-form__swatches">
            {APP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={
                  color.toLowerCase() === c.toLowerCase()
                    ? "category-form__swatch active"
                    : "category-form__swatch"
                }
                style={{ background: c }}
                aria-label={c}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        </div>

        <label className="category-form__field">
          <span>{t("accounts.openingBalance")}</span>
          <input
            inputMode="decimal"
            value={openingRaw}
            onChange={(e) => setOpeningRaw(e.target.value)}
            placeholder="0"
          />
        </label>

        {error ? <p className="form-error">{error}</p> : null}

        {editing && confirmDelete && (
          <div className="category-form__delete-confirm">
            <p>{t("accounts.deleteConfirm")}</p>
            <div className="category-form__actions">
              <button
                type="button"
                className="category-form__cancel"
                disabled={saving}
                onClick={() => setConfirmDelete(false)}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="category-form__delete"
                disabled={saving}
                onClick={() => void remove()}
              >
                {t("accounts.delete")}
              </button>
            </div>
          </div>
        )}

        {!confirmDelete && (
          <div className="category-form__actions">
            <button
              type="button"
              className="category-form__cancel"
              onClick={onClose}
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="category-form__save"
              disabled={saving}
              onClick={() => void save()}
            >
              {t("accounts.save")}
            </button>
          </div>
        )}

        {editing && !confirmDelete && (
          <button
            type="button"
            className="category-form__delete-link"
            disabled={saving}
            onClick={() => setConfirmDelete(true)}
          >
            {t("accounts.delete")}
          </button>
        )}
      </div>
    </div>
    </SheetPortal>
  );
}
