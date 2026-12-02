import {
  listUpcomingScheduled,
  monthPeriod,
  recurrenceLabelKey,
  todayIsoDate,
  type Transaction,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { AddFab } from "../components/AddFab";
import { TransactionListSkeleton } from "../components/Skeleton";
import { db } from "../db/database";
import { useMonthCursor } from "../hooks/MonthCursorContext";
import { formatMoney } from "../lib/money";

function dayHeading(
  iso: string,
  today: string,
  locale: string,
  t: (k: string) => string,
): string {
  const tomorrow = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() + 1);
    return todayIsoDate(d);
  })();

  const pretty = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "short",
  }).format(new Date(`${iso}T12:00:00`));

  if (iso === tomorrow) {
    const dayNum = iso.slice(8, 10);
    return `${dayNum} ${t("transactions.tomorrow")} · ${pretty}`;
  }
  return pretty;
}

function formatCreatedTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

type DayCurrencyTotal = { currency: string; amount: number };

/** Net totals per currency (no FX). Income +, expense −, transfer ignored. */
function totalsByCurrency(
  items: Iterable<{ type: string; amount: number; currency: string }>,
): DayCurrencyTotal[] {
  const byCurrency = new Map<string, number>();
  for (const item of items) {
    if (item.type === "transfer") continue;
    const signed = item.type === "income" ? item.amount : -item.amount;
    byCurrency.set(
      item.currency,
      (byCurrency.get(item.currency) ?? 0) + signed,
    );
  }
  return [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function txTitle(
  tx: Transaction,
  accountName: Map<string, string>,
  categoryName: Map<string, string>,
): string {
  if (tx.type === "transfer") {
    return `${accountName.get(tx.accountId) ?? "?"} → ${accountName.get(tx.toAccountId ?? "") ?? "?"}`;
  }
  return categoryName.get(tx.categoryId ?? "") ?? tx.type;
}

export function TransactionsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [scheduledOpen, setScheduledOpen] = useState(true);
  const { cursor, shiftMonth } = useMonthCursor();
  const today = todayIsoDate();
  const period = monthPeriod(cursor.year, cursor.month);

  const data = useLiveQuery(async () => {
    const [transactions, accounts, categories, recurrences] = await Promise.all([
      db.transactions.filter((tx) => !tx.deletedAt).toArray(),
      db.accounts.toArray(),
      db.categories.toArray(),
      db.recurrences.filter((r) => !r.deletedAt && r.active).toArray(),
    ]);
    return { transactions, accounts, categories, recurrences };
  });

  const accountName = useMemo(
    () => new Map((data?.accounts ?? []).map((a) => [a.id, a.name])),
    [data],
  );
  const categoryName = useMemo(
    () => new Map((data?.categories ?? []).map((c) => [c.id, c.name])),
    [data],
  );
  const categoryColor = useMemo(
    () => new Map((data?.categories ?? []).map((c) => [c.id, c.color])),
    [data],
  );
  const accountColor = useMemo(
    () => new Map((data?.accounts ?? []).map((a) => [a.id, a.color])),
    [data],
  );

  const monthLabel = new Intl.DateTimeFormat(i18n.language, {
    month: "long",
    year: "numeric",
  }).format(new Date(cursor.year, cursor.month, 1));

  const scheduledGroups = useMemo(() => {
    if (!data) return [];
    const upcoming = listUpcomingScheduled(data.recurrences, today).filter(
      (item) => item.date >= period.from && item.date <= period.to,
    );
    const byDate = new Map<string, typeof upcoming>();
    for (const item of upcoming) {
      const list = byDate.get(item.date) ?? [];
      list.push(item);
      byDate.set(item.date, list);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, items]) => ({
        date,
        items,
        dayTotals: totalsByCurrency(items),
      }));
  }, [data, today, period]);

  const dayGroups = useMemo(() => {
    if (!data) return [];
    const inMonth = data.transactions.filter(
      (tx) => tx.date >= period.from && tx.date <= period.to,
    );
    const byDate = new Map<string, Transaction[]>();
    for (const tx of inMonth) {
      const list = byDate.get(tx.date) ?? [];
      list.push(tx);
      byDate.set(tx.date, list);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, items]) => {
        const sorted = [...items].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        return {
          date,
          items: sorted,
          dayTotals: totalsByCurrency(sorted),
        };
      });
  }, [data, period]);

  return (
    <>
      <div className="month-nav month-nav--sticky">
        <button type="button" onClick={() => shiftMonth(-1)} aria-label="prev">
          ‹‹
        </button>
        <span>{monthLabel}</span>
        <button type="button" onClick={() => shiftMonth(1)} aria-label="next">
          ››
        </button>
      </div>

      <section className="page-card">
        {scheduledGroups.length > 0 && (
          <div className="scheduled">
            <button
              type="button"
              className="scheduled__toggle"
              onClick={() => setScheduledOpen((v) => !v)}
              aria-expanded={scheduledOpen}
            >
              <span>{t("transactions.scheduled")}</span>
              <span className="muted">{scheduledOpen ? "▴" : "▾"}</span>
            </button>

            {scheduledOpen &&
              scheduledGroups.map((group) => (
                <div key={group.date} className="day-group">
                  <div className="day-group__header">
                    <strong>
                      {dayHeading(group.date, today, i18n.language, t)}
                    </strong>
                    <span className="day-group__totals">
                      {group.dayTotals.map((total) => (
                        <span
                          key={total.currency}
                          className={
                            total.amount < 0
                              ? "amount amount--expense"
                              : "amount amount--income"
                          }
                        >
                          {formatMoney(
                            Math.abs(total.amount),
                            total.currency,
                            i18n.language,
                          )}
                        </span>
                      ))}
                    </span>
                  </div>
                  <ul className="list">
                    {group.items.map((item) => (
                      <li
                        key={`${item.recurrenceId}-${item.date}`}
                        className="list-item list-item--scheduled"
                      >
                        <div>
                          <strong>
                            {item.type === "transfer"
                              ? `${accountName.get(item.accountId) ?? "?"} → ${accountName.get(item.toAccountId ?? "") ?? "?"}`
                              : categoryName.get(item.categoryId ?? "") ??
                                item.type}
                          </strong>
                          <div className="muted">
                            {accountName.get(item.accountId) ?? "—"}
                            {" · "}
                            <span className="recurrence-tag">
                              {t(recurrenceLabelKey(item.rule))}
                            </span>
                            {item.note ? ` · ${item.note}` : ""}
                          </div>
                        </div>
                        <div
                          className={
                            item.type === "income"
                              ? "amount amount--income"
                              : "amount amount--expense"
                          }
                        >
                          {formatMoney(item.amount, item.currency, i18n.language)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}

        {data === undefined ? (
          <TransactionListSkeleton />
        ) : dayGroups.length === 0 ? (
          <p>{t("transactions.empty")}</p>
        ) : (
          dayGroups.map((group) => (
            <div key={group.date} className="day-group">
              <div className="day-group__header">
                <strong>
                  {dayHeading(group.date, today, i18n.language, t)}
                </strong>
                <span className="day-group__totals">
                  {group.dayTotals.map((total) => (
                    <span
                      key={total.currency}
                      className={
                        total.amount < 0
                          ? "amount amount--expense"
                          : "amount amount--income"
                      }
                    >
                      {formatMoney(
                        Math.abs(total.amount),
                        total.currency,
                        i18n.language,
                      )}
                    </span>
                  ))}
                </span>
              </div>
              <ul className="list">
                {group.items.map((tx) => (
                  <li key={tx.id} className="list-item">
                    <button
                      type="button"
                      className="list-item__button"
                      onClick={() => navigate(`/add/${tx.id}`)}
                    >
                      <div
                        className="list-item__main"
                        style={{
                          borderLeftColor:
                            tx.type === "transfer"
                              ? (accountColor.get(tx.accountId) ??
                                "var(--accent)")
                              : (categoryColor.get(tx.categoryId ?? "") ??
                                "var(--separator)"),
                        }}
                      >
                        <strong>
                          {txTitle(tx, accountName, categoryName)}
                        </strong>
                        <div className="muted">
                          {formatCreatedTime(tx.createdAt, i18n.language)}
                          {" · "}
                          {accountName.get(tx.accountId) ?? "—"}
                          {tx.note ? ` · ${tx.note}` : ""}
                          {tx.recurrenceId
                            ? ` · ${t("recurrence.fromSchedule")}`
                            : ""}
                        </div>
                      </div>
                      <div
                        className={
                          tx.type === "income"
                            ? "amount amount--income"
                            : tx.type === "expense"
                              ? "amount amount--expense"
                              : "amount"
                        }
                      >
                        {formatMoney(tx.amount, tx.currency, i18n.language)}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
      <AddFab label={t("transactions.add")} to="/add" />
    </>
  );
}
