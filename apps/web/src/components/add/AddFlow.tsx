import {
  buildRecurrenceFields,
  createId,
  materializeDueRecurrences,
  todayIsoDate,
  type Account,
  type Category,
  type RecurrenceRule,
  type Transaction,
  type TransactionType,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { db } from "../../db/database";
import {
  endsWithOperator,
  evaluateExpression,
  formatCalcDisplay,
} from "../../lib/calculator";
import { categoryOrderUpdates, sortCategories } from "../../lib/categoryOrder";
import { formatMoney } from "../../lib/money";
import { CategoryIcon } from "../categories/categoryIcons";
import { CategoryPickGrid } from "./CategoryPickGrid";
import { CategoryGridSkeleton, ListSkeleton } from "../Skeleton";
import { CalculatorKeypad } from "./CalculatorKeypad";

type RecurrenceChoice = "none" | RecurrenceRule;

type Step = "pick" | "compose" | "pickFrom" | "pickTo";

type DatePanel = "menu" | "calendar" | "recurrence";

function shiftIsoDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return todayIsoDate(d);
}

function formatComposeDateLabel(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00`));
}

function amountToExpr(amount: number): string {
  return String(amount);
}

type LastAccountByType = {
  expense?: string;
  income?: string;
};

function fallbackAccount(accounts: Account[]): Account | undefined {
  return (
    accounts.find((a) => a.favorite && !a.deletedAt) ??
    accounts.find((a) => !a.deletedAt)
  );
}

/** Prefer the account from the last txn of this type; else favorite / first. */
function defaultAccountForType(
  accounts: Account[],
  type: TransactionType,
  lastByType: LastAccountByType,
): Account | undefined {
  const lastId =
    type === "income"
      ? lastByType.income
      : type === "expense"
        ? lastByType.expense
        : undefined;
  if (lastId) {
    const match = accounts.find((a) => a.id === lastId && !a.deletedAt);
    if (match) return match;
  }
  return fallbackAccount(accounts);
}

async function lastAccountIdForType(
  type: "expense" | "income",
): Promise<string | undefined> {
  const txs = await db.transactions
    .where("type")
    .equals(type)
    .filter((tx) => !tx.deletedAt)
    .toArray();
  if (txs.length === 0) return undefined;
  txs.sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    return b.createdAt.localeCompare(a.createdAt);
  });
  return txs[0]?.accountId;
}

function initialCategoryState(
  tx: Transaction | undefined,
  categories: Category[],
): { categoryId: string | null; subcategoryId: string | null } {
  if (!tx?.categoryId) return { categoryId: null, subcategoryId: null };
  const cat = categories.find((c) => c.id === tx.categoryId);
  if (!cat) return { categoryId: tx.categoryId, subcategoryId: null };
  if (cat.parentId) {
    return { categoryId: cat.parentId, subcategoryId: cat.id };
  }
  return { categoryId: cat.id, subcategoryId: null };
}

type Props = {
  transaction?: Transaction;
};

export function AddFlow({ transaction }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const editing = !!transaction;

  const data = useLiveQuery(async () => {
    const [accounts, categories, lastExpenseAccountId, lastIncomeAccountId] =
      await Promise.all([
        db.accounts.filter((a) => !a.deletedAt).toArray(),
        db.categories.toArray(),
        lastAccountIdForType("expense"),
        lastAccountIdForType("income"),
      ]);
    return {
      accounts,
      categories,
      lastByType: {
        expense: lastExpenseAccountId,
        income: lastIncomeAccountId,
      } satisfies LastAccountByType,
    };
  });

  const initialCats = initialCategoryState(transaction, data?.categories ?? []);

  const [step, setStep] = useState<Step>(editing ? "compose" : "pick");
  const [type, setType] = useState<TransactionType>(
    transaction?.type ?? "expense",
  );
  const [accountId, setAccountId] = useState<string | null>(
    transaction?.accountId ?? null,
  );
  const [toAccountId, setToAccountId] = useState<string | null>(
    transaction?.toAccountId ?? null,
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    initialCats.categoryId,
  );
  const [subcategoryId, setSubcategoryId] = useState<string | null>(
    initialCats.subcategoryId,
  );
  const [expr, setExpr] = useState(
    transaction ? amountToExpr(transaction.amount) : "",
  );
  const [rateExpr, setRateExpr] = useState(
    transaction?.rate != null ? String(transaction.rate) : "1",
  );
  const [editingRate, setEditingRate] = useState(false);
  const [note, setNote] = useState(transaction?.note ?? "");
  const [date, setDate] = useState(transaction?.date ?? todayIsoDate());
  const [recurrence, setRecurrence] = useState<RecurrenceChoice>("none");
  const [datePanel, setDatePanel] = useState<DatePanel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const accounts = data?.accounts ?? [];
  const categories = data?.categories ?? [];
  const lastByType = data?.lastByType ?? {};

  const categoryHydrated = useRef(false);
  useEffect(() => {
    if (
      !transaction?.categoryId ||
      categories.length === 0 ||
      categoryHydrated.current
    ) {
      return;
    }
    const resolved = initialCategoryState(transaction, categories);
    setCategoryId(resolved.categoryId);
    setSubcategoryId(resolved.subcategoryId);
    categoryHydrated.current = true;
  }, [transaction, categories]);

  const fromAccount =
    accounts.find((a) => a.id === accountId) ??
    (editing || type === "transfer"
      ? undefined
      : defaultAccountForType(accounts, type, lastByType));
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const category =
    categories.find((c) => c.id === categoryId) ??
    categories.find((c) => c.id === transaction?.categoryId);
  const saveCategoryId = subcategoryId ?? categoryId;

  const pickCategories = useMemo(() => {
    const want = type === "income" ? "income" : "expense";
    return sortCategories(
      categories.filter(
        (c) => c.type === want && !c.parentId && !c.deletedAt,
      ),
    );
  }, [categories, type]);

  async function persistCategoryOrder(ordered: Category[]) {
    const updates = categoryOrderUpdates(ordered, new Date().toISOString());
    if (updates.length === 0) return;
    await db.categories.bulkPut(updates);
  }

  const childrenByParent = useMemo(() => {
    const map = new Map<string, Category[]>();
    for (const c of categories) {
      if (!c.parentId || c.deletedAt) continue;
      const list = map.get(c.parentId) ?? [];
      list.push(c);
      map.set(c.parentId, list);
    }
    return map;
  }, [categories]);

  const amount = evaluateExpression(expr) ?? 0;
  const crossCurrency =
    type === "transfer" &&
    !!fromAccount &&
    !!toAccount &&
    fromAccount.currency !== toAccount.currency;

  const rate = evaluateExpression(rateExpr) ?? 1;
  const amountTo = crossCurrency ? Math.round(amount * rate * 1e6) / 1e6 : amount;

  function leave() {
    if (window.history.length > 1) navigate(-1);
    else navigate("/transactions", { replace: true });
  }

  function close() {
    leave();
  }

  function selectCategory(cat: Category) {
    const nextType: TransactionType =
      cat.type === "income" ? "income" : "expense";
    setCategoryId(cat.id);
    setSubcategoryId(null);
    setType(nextType);
    setAccountId((prev) => {
      if (prev && accounts.some((a) => a.id === prev)) return prev;
      return defaultAccountForType(accounts, nextType, lastByType)?.id ?? null;
    });
    setStep("compose");
    if (!editing) setExpr("");
    setError(null);
  }

  function selectTransferFrom(account: Account) {
    setType("transfer");
    setAccountId(account.id);
    if (toAccountId === account.id) {
      setToAccountId(null);
      setStep("pickTo");
      return;
    }
    if (toAccountId) {
      setStep("compose");
      return;
    }
    setStep("pickTo");
  }

  function selectTransferTo(account: Account) {
    if (account.id === accountId) return;
    setType("transfer");
    setToAccountId(account.id);
    setStep("compose");
    if (!editing && !expr) {
      setExpr("");
      setRateExpr("1");
    }
    setError(null);
  }

  function beginTransfer() {
    setType("transfer");
    setCategoryId(null);
    setSubcategoryId(null);
    setToAccountId(null);
    setError(null);
    if (accounts.length < 2) {
      setAccountId(null);
      setStep("pick");
      return;
    }
    const preferred =
      (accountId && accounts.find((a) => a.id === accountId)) ||
      defaultAccountForType(accounts, "expense", lastByType);
    setAccountId(preferred?.id ?? null);
    setStep(preferred ? "pickTo" : "pickFrom");
  }

  async function save() {
    setError(null);
    const value = evaluateExpression(expr);
    if (value === null || value <= 0) {
      setError(t("add.invalidAmount"));
      return;
    }
    if (!fromAccount) {
      setError(t("add.needAccount"));
      return;
    }
    if (type === "transfer" && (!toAccount || toAccount.id === fromAccount.id)) {
      setError(t("add.needToAccount"));
      return;
    }
    if (type === "transfer" && crossCurrency && (!rate || rate <= 0)) {
      setError(t("add.invalidRate"));
      return;
    }
    if (type !== "transfer" && !saveCategoryId) {
      setError(t("add.needCategory"));
      return;
    }

    const ts = new Date().toISOString();
    const today = todayIsoDate();
    const amountToValue =
      type === "transfer" ? (crossCurrency ? amountTo : value) : null;
    const currencyToValue =
      type === "transfer" ? toAccount!.currency : null;
    const rateValue = type === "transfer" ? (crossCurrency ? rate : 1) : null;

    setBusy(true);
    try {
      if (editing && transaction) {
        await db.transactions.put({
          ...transaction,
          type,
          accountId: fromAccount.id,
          categoryId: type === "transfer" ? null : saveCategoryId,
          toAccountId: type === "transfer" ? toAccount!.id : null,
          amount: value,
          currency: fromAccount.currency,
          amountTo: amountToValue,
          currencyTo: currencyToValue,
          rate: rateValue,
          date,
          note: note.trim().slice(0, 50) || undefined,
          tags: transaction.tags ?? [],
          recurrenceId: transaction.recurrenceId ?? null,
          createdAt: transaction.createdAt,
          updatedAt: ts,
          deletedAt: null,
        });
      } else if (recurrence !== "none") {
        const fields = buildRecurrenceFields(recurrence, date);
        const recurrenceId = createId();
        await db.recurrences.add({
          id: recurrenceId,
          ...fields,
          active: true,
          type,
          accountId: fromAccount.id,
          categoryId: type === "transfer" ? null : saveCategoryId,
          toAccountId: type === "transfer" ? toAccount!.id : null,
          amount: value,
          currency: fromAccount.currency,
          amountTo: amountToValue,
          currencyTo: currencyToValue,
          rate: rateValue,
          note: note.trim().slice(0, 50) || undefined,
          tags: [],
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        });

        const all = await db.recurrences
          .filter((r) => !r.deletedAt && r.active)
          .toArray();
        const { transactions, updatedRecurrences } = materializeDueRecurrences(
          all,
          today,
          ts,
        );
        if (transactions.length > 0) {
          await db.transaction("rw", db.transactions, db.recurrences, async () => {
            await db.transactions.bulkAdd(transactions);
            await db.recurrences.bulkPut(updatedRecurrences);
          });
        }
      } else {
        await db.transactions.add({
          id: createId(),
          type,
          accountId: fromAccount.id,
          categoryId: type === "transfer" ? null : saveCategoryId,
          toAccountId: type === "transfer" ? toAccount!.id : null,
          amount: value,
          currency: fromAccount.currency,
          amountTo: amountToValue,
          currencyTo: currencyToValue,
          rate: rateValue,
          date,
          note: note.trim().slice(0, 50) || undefined,
          tags: [],
          recurrenceId: null,
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        });
      }

      leave();
    } catch {
      setError(t("transactions.saveError"));
      setBusy(false);
    }
  }

  async function remove() {
    if (!transaction) return;
    setBusy(true);
    setError(null);
    try {
      await db.transactions.delete(transaction.id);
      leave();
    } catch {
      setError(t("transactions.deleteError"));
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const accountChoices = accounts.filter((a) => !a.deletedAt);

  function renderAccountPicker(
    title: string,
    onPick: (account: Account) => void,
    excludeId?: string | null,
  ) {
    const list = accountChoices.filter((a) => a.id !== excludeId);
    return (
      <>
        <p className="muted" style={{ marginBottom: 8 }}>
          {title}
        </p>
        {list.length === 0 ? (
          <p className="muted">{t("add.needTwoAccounts")}</p>
        ) : (
          <ul className="list">
            {list.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  className="list-button"
                  onClick={() => onPick(a)}
                >
                  <span className="account-pick">
                    <span
                      className="account-pick__swatch"
                      style={{ background: a.color }}
                      aria-hidden
                    />
                    <strong>{a.name}</strong>
                  </span>
                  <span className="muted">{a.currency}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <div className="sheet-root" role="dialog" aria-modal="true">
      <button
        type="button"
        className="sheet-backdrop"
        aria-label={t("common.cancel")}
        onClick={close}
      />
      <div className="sheet">
        <div className="sheet__handle" />
        {step === "pick" && (
          <>
            <div className="segmented" role="tablist">
              {(["income", "expense", "transfer"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={type === tab}
                  className={
                    type === tab ? "segmented__btn active" : "segmented__btn"
                  }
                  onClick={() => {
                    if (tab === "transfer") {
                      beginTransfer();
                      return;
                    }
                    setType(tab);
                    setAccountId(null);
                    setToAccountId(null);
                    setCategoryId(null);
                    setSubcategoryId(null);
                    setStep("pick");
                  }}
                >
                  {t(`add.type.${tab}`)}
                </button>
              ))}
            </div>

            {type === "transfer" ? (
              data === undefined ? (
                <ListSkeleton rows={3} />
              ) : accountChoices.length < 2 ? (
                <p className="muted">{t("add.needTwoAccounts")}</p>
              ) : (
                renderAccountPicker(t("add.fromAccount"), selectTransferFrom)
              )
            ) : data === undefined ? (
              <CategoryGridSkeleton cells={8} />
            ) : pickCategories.length === 0 ? (
              <p className="muted">{t("categories.empty")}</p>
            ) : (
              <CategoryPickGrid
                categories={pickCategories}
                onSelect={selectCategory}
                onReorder={persistCategoryOrder}
              />
            )}
          </>
        )}

        {step === "pickFrom" &&
          (data === undefined ? (
            <ListSkeleton rows={3} />
          ) : (
            renderAccountPicker(t("add.fromAccount"), (account) => {
              if (type === "transfer") {
                selectTransferFrom(account);
                return;
              }
              setAccountId(account.id);
              setStep("compose");
            })
          ))}

        {step === "pickTo" && (
          <>
            <div className="segmented" role="tablist">
              {(["income", "expense", "transfer"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={type === tab}
                  className={
                    type === tab ? "segmented__btn active" : "segmented__btn"
                  }
                  onClick={() => {
                    if (tab === "transfer") {
                      beginTransfer();
                      return;
                    }
                    setType(tab);
                    setAccountId(null);
                    setToAccountId(null);
                    setCategoryId(null);
                    setSubcategoryId(null);
                    setStep("pick");
                  }}
                >
                  {t(`add.type.${tab}`)}
                </button>
              ))}
            </div>
            {fromAccount && (
              <button
                type="button"
                className="list-button"
                style={{ marginBottom: 8 }}
                onClick={() => setStep("pickFrom")}
              >
                <span className="account-pick">
                  <span
                    className="account-pick__swatch"
                    style={{ background: fromAccount.color }}
                    aria-hidden
                  />
                  <span className="muted">{t("add.fromAccount")}</span>
                </span>
                <strong>{fromAccount.name}</strong>
              </button>
            )}
            {data === undefined ? (
              <ListSkeleton rows={3} />
            ) : (
              renderAccountPicker(
                t("add.toAccount"),
                selectTransferTo,
                accountId,
              )
            )}
          </>
        )}

        {step === "compose" && fromAccount && (type !== "transfer" || toAccount) && (
          <>
            <div className="compose-parties">
              <button
                type="button"
                className="party party--from party--account"
                style={{
                  background: `color-mix(in srgb, ${fromAccount.color} 42%, var(--bg-grouped))`,
                  boxShadow: `inset 3px 0 0 ${fromAccount.color}`,
                }}
                onClick={() => setStep("pickFrom")}
              >
                <span className="muted">{t("add.fromAccount")}</span>
                <strong>{fromAccount.name}</strong>
              </button>
              <button
                type="button"
                className={
                  type === "transfer" || !category
                    ? "party party--to party--account"
                    : "party party--to party--category"
                }
                style={
                  type === "transfer" && toAccount
                    ? {
                        background: `color-mix(in srgb, ${toAccount.color} 42%, var(--bg-grouped))`,
                        boxShadow: `inset 3px 0 0 ${toAccount.color}`,
                      }
                    : type !== "transfer" && category
                      ? {
                          background: category.color,
                          color: "#fff",
                        }
                      : undefined
                }
                onClick={() => {
                  if (type === "transfer") {
                    setStep("pickTo");
                  } else {
                    setStep("pick");
                  }
                }}
              >
                <span className={type !== "transfer" && category ? "party__label" : "muted"}>
                  {type === "transfer"
                    ? t("add.toAccount")
                    : t("add.toCategory")}
                </span>
                <strong>
                  {type === "transfer"
                    ? (toAccount?.name ?? "—")
                    : (category?.name ?? "—")}
                </strong>
              </button>
            </div>

            {type !== "transfer" &&
              category &&
              (childrenByParent.get(category.id)?.length ?? 0) > 0 && (
                <div className="subcat-row">
                  {(childrenByParent.get(category.id) ?? []).map((child) => {
                    const active = subcategoryId === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        className={active ? "subcat active" : "subcat"}
                        style={
                          active
                            ? {
                                background: child.color,
                                borderColor: child.color,
                                color: "#fff",
                              }
                            : {
                                borderColor: child.color,
                                color: child.color,
                              }
                        }
                        onClick={() =>
                          setSubcategoryId((prev) =>
                            prev === child.id ? null : child.id,
                          )
                        }
                      >
                        {child.name}
                      </button>
                    );
                  })}
                </div>
              )}

            <button
              type="button"
              className={
                editingRate
                  ? "compose-amount compose-amount--idle"
                  : "compose-amount compose-amount--active"
              }
              onClick={() => setEditingRate(false)}
            >
              {formatCalcDisplay(expr, i18n.language)}
            </button>
            <p className="compose-expr">{fromAccount.currency}</p>

            {crossCurrency && toAccount && (
              <div className="rate-box">
                <label className="rate-box__label">
                  {t("add.rate")}
                  <button
                    type="button"
                    className={
                      editingRate ? "rate-box__value active" : "rate-box__value"
                    }
                    onClick={() => setEditingRate(true)}
                  >
                    {formatCalcDisplay(rateExpr, i18n.language)}
                  </button>
                </label>
                <div className="muted">
                  {t("add.youGet")}:{" "}
                  {formatMoney(amountTo || 0, toAccount.currency, i18n.language)}
                </div>
              </div>
            )}

            <input
              className="note-input"
              placeholder={t("add.notes")}
              value={note}
              maxLength={50}
              onChange={(e) => setNote(e.target.value.slice(0, 50))}
            />

            {error ? <p className="form-error">{error}</p> : null}

            <CalculatorKeypad
              value={editingRate ? rateExpr : expr}
              onChange={(next) => {
                if (editingRate) setRateExpr(next);
                else setExpr(next);
              }}
              onSubmit={() => {
                if (editingRate) {
                  if (endsWithOperator(rateExpr)) return;
                  setEditingRate(false);
                  return;
                }
                if (endsWithOperator(expr)) return;
                void save();
              }}
              onOpenDate={() => setDatePanel("menu")}
              submitDisabled={
                busy ||
                endsWithOperator(editingRate ? rateExpr : expr) ||
                (!editingRate &&
                  (amount <= 0 || (type === "transfer" && !toAccount)))
              }
            />

            <p className="compose-date-hint">
              {formatComposeDateLabel(date, i18n.language)}
              {!editing && recurrence !== "none"
                ? ` · ${t(`recurrence.${recurrence}`)}`
                : ""}
              {editing && transaction?.recurrenceId
                ? ` · ${t("recurrence.fromSchedule")}`
                : ""}
            </p>

            {editing && confirmDelete && (
              <div className="category-form__delete-confirm">
                <p>{t("transactions.deleteConfirm")}</p>
                <div className="category-form__actions">
                  <button
                    type="button"
                    className="category-form__cancel"
                    disabled={busy}
                    onClick={() => setConfirmDelete(false)}
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="button"
                    className="category-form__delete"
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    {t("transactions.delete")}
                  </button>
                </div>
              </div>
            )}

            {editing && !confirmDelete && (
              <button
                type="button"
                className="category-form__delete-link"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                {t("transactions.delete")}
              </button>
            )}
          </>
        )}
      </div>

      {datePanel && (
        <div className="date-drawer" role="dialog" aria-modal="true">
          <button
            type="button"
            className="date-drawer__backdrop"
            aria-label={t("common.cancel")}
            onClick={() => setDatePanel(null)}
          />
          <div className="date-drawer__sheet">
            {datePanel === "menu" && (
              <>
                <button
                  type="button"
                  className="date-drawer__btn"
                  onClick={() => setDatePanel("calendar")}
                >
                  {t("add.dateMenu.pickDay")}
                </button>
                <button
                  type="button"
                  className="date-drawer__btn"
                  onClick={() => {
                    setDate(shiftIsoDate(todayIsoDate(), -1));
                    setDatePanel(null);
                  }}
                >
                  {t("add.dateMenu.yesterday")}
                </button>
                <button
                  type="button"
                  className="date-drawer__btn"
                  onClick={() => {
                    setDate(todayIsoDate());
                    setDatePanel(null);
                  }}
                >
                  {t("add.dateMenu.today")}
                </button>
                {!editing && (
                  <button
                    type="button"
                    className="date-drawer__btn"
                    onClick={() => setDatePanel("recurrence")}
                  >
                    {t("add.dateMenu.recurrence")}
                  </button>
                )}
              </>
            )}

            {datePanel === "calendar" && (
              <>
                <p className="date-drawer__title">{t("add.dateMenu.pickDay")}</p>
                <input
                  className="date-drawer__calendar"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDate(e.target.value);
                    setDatePanel(null);
                  }}
                />
              </>
            )}

            {datePanel === "recurrence" && !editing && (
              <>
                <p className="date-drawer__title">
                  {t("add.dateMenu.recurrence")}
                </p>
                {(
                  [
                    "none",
                    "daily",
                    "weekly",
                    "monthly",
                    "monthDay",
                  ] as const
                ).map((rule) => (
                  <button
                    key={rule}
                    type="button"
                    className={
                      recurrence === rule
                        ? "date-drawer__btn date-drawer__btn--active"
                        : "date-drawer__btn"
                    }
                    onClick={() => {
                      setRecurrence(rule);
                      setDatePanel(null);
                    }}
                  >
                    {t(`recurrence.${rule}`)}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
