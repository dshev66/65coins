import {
  currenciesInPeriod,
  monthPeriod,
  paretoCategorySlices,
  periodFlowsByCurrency,
  totalsByCategory,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DonutChart } from "../components/overview/DonutChart";
import { OverviewSkeleton } from "../components/Skeleton";
import { db } from "../db/database";
import { formatAmount, formatMoney } from "../lib/money";

const DONUT_SIZES = [180, 148, 120, 100, 84];

export function OverviewPage() {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const [cursor, setCursor] = useState({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [mode, setMode] = useState<"expense" | "income">("expense");

  const period = monthPeriod(cursor.year, cursor.month);

  const data = useLiveQuery(async () => {
    const [transactions, categories, settings] = await Promise.all([
      db.transactions.filter((tx) => !tx.deletedAt).toArray(),
      db.categories.filter((c) => !c.deletedAt).toArray(),
      db.settings.get("settings"),
    ]);
    return {
      transactions,
      categories,
      defaultCurrency: settings?.defaultCurrency ?? "RUB",
    };
  });

  const summary = useMemo(() => {
    if (!data) return null;

    const currencies = currenciesInPeriod(data.transactions, period);
    const activeCurrencies =
      currencies.length > 0 ? currencies : [data.defaultCurrency];

    const currencyBalances = periodFlowsByCurrency(data.transactions, period);
    const balances =
      currencyBalances.length > 0
        ? currencyBalances
        : activeCurrencies.map((currency) => ({
            currency,
            expenses: 0,
            income: 0,
            balance: 0,
          }));

    const perCurrency = activeCurrencies.map((currency) => {
      const cats = totalsByCategory(
        data.transactions,
        data.categories,
        period,
        mode,
        currency,
      );
      const slices = paretoCategorySlices(cats).map((slice) =>
        slice.isOther ? { ...slice, name: t("overview.other") } : slice,
      );
      const modeTotal = cats.reduce((sum, c) => sum + c.amount, 0);
      return { currency, slices, modeTotal, cats };
    });

    /** Merge categories across currencies for the list under the donuts. */
    const byCategory = new Map<
      string,
      {
        categoryId: string;
        name: string;
        color: string;
        amounts: { currency: string; amount: number }[];
      }
    >();

    for (const { currency, cats } of perCurrency) {
      for (const cat of cats) {
        const row = byCategory.get(cat.categoryId) ?? {
          categoryId: cat.categoryId,
          name: cat.name,
          color: cat.color,
          amounts: [],
        };
        row.amounts.push({ currency, amount: cat.amount });
        byCategory.set(cat.categoryId, row);
      }
    }

    const categoryRows = [...byCategory.values()].sort((a, b) => {
      const sumA = a.amounts.reduce((s, x) => s + x.amount, 0);
      const sumB = b.amounts.reduce((s, x) => s + x.amount, 0);
      return sumB - sumA;
    });

    const modeTotals = perCurrency.map(({ currency, modeTotal }) => ({
      currency,
      amount: modeTotal,
    }));

    return { balances, perCurrency, categoryRows, modeTotals };
  }, [data, period, mode, t]);

  const label = new Intl.DateTimeFormat(i18n.language, {
    month: "long",
    year: "numeric",
  }).format(new Date(cursor.year, cursor.month, 1));

  function shiftMonth(delta: number) {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  return (
    <section className="page-card">
      <div className="month-nav">
        <button type="button" onClick={() => shiftMonth(-1)} aria-label="prev">
          ‹‹
        </button>
        <span>{label}</span>
        <button type="button" onClick={() => shiftMonth(1)} aria-label="next">
          ››
        </button>
      </div>

      {data === undefined ? (
        <OverviewSkeleton />
      ) : summary ? (
        <>
          <div className="overview-balance">
            <div className="overview-balance__label">{t("overview.balance")}</div>
            <div className="currency-amount-table">
              {summary.balances.map((row) => (
                <div key={row.currency} className="currency-amount-table__row">
                  <span className="currency-amount-table__currency">
                    {row.currency}
                  </span>
                  <strong
                    className={`currency-amount-table__amount ${
                      row.balance >= 0 ? "amount--income" : "amount--expense"
                    }`}
                  >
                    {row.balance >= 0 ? "+" : "−"}
                    {formatAmount(Math.abs(row.balance), i18n.language)}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          <div className="segmented segmented--2">
            <button
              type="button"
              className={mode === "expense" ? "segmented__btn active" : "segmented__btn"}
              onClick={() => setMode("expense")}
            >
              <span>{t("overview.expenses")}</span>
              <span className="currency-amount-table currency-amount-table--compact">
                {summary.balances.map((b) => (
                  <span key={b.currency} className="currency-amount-table__row">
                    <span className="currency-amount-table__currency">
                      {b.currency}
                    </span>
                    <span className="currency-amount-table__amount">
                      {formatAmount(b.expenses, i18n.language)}
                    </span>
                  </span>
                ))}
              </span>
            </button>
            <button
              type="button"
              className={mode === "income" ? "segmented__btn active" : "segmented__btn"}
              onClick={() => setMode("income")}
            >
              <span>{t("overview.income")}</span>
              <span className="currency-amount-table currency-amount-table--compact">
                {summary.balances.map((b) => (
                  <span key={b.currency} className="currency-amount-table__row">
                    <span className="currency-amount-table__currency">
                      {b.currency}
                    </span>
                    <span className="currency-amount-table__amount">
                      {formatAmount(b.income, i18n.language)}
                    </span>
                  </span>
                ))}
              </span>
            </button>
          </div>

          {summary.perCurrency.every((c) => c.slices.length === 0) ? (
            <p className="muted">{t("overview.noData")}</p>
          ) : (
            <div className="donut-stack">
              {summary.perCurrency.map((entry, index) => {
                if (entry.slices.length === 0) return null;
                const size =
                  DONUT_SIZES[Math.min(index, DONUT_SIZES.length - 1)] ?? 84;
                return (
                  <DonutChart
                    key={entry.currency}
                    size={size}
                    slices={entry.slices.map((s) => ({
                      id: `${entry.currency}-${s.categoryId}`,
                      color: s.color,
                      amount: s.amount,
                      label: s.name,
                    }))}
                    centerLabel={entry.currency}
                    centerValue={formatMoney(
                      Math.floor(entry.modeTotal),
                      entry.currency,
                      i18n.language,
                      0,
                    )}
                  />
                );
              })}
            </div>
          )}

          <ul className="list">
            {summary.categoryRows.map((cat) => {
              const modeTotalByCurrency = new Map(
                summary.modeTotals.map((m) => [m.currency, m.amount]),
              );
              return (
                <li key={cat.categoryId} className="list-item">
                  <div>
                    <strong>{cat.name}</strong>
                    <div className="progress">
                      <div
                        className="progress__fill"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (cat.amounts[0]
                                ? (cat.amounts[0].amount /
                                    (modeTotalByCurrency.get(
                                      cat.amounts[0].currency,
                                    ) || 1)) *
                                    100
                                : 0),
                            ),
                          )}%`,
                          background: cat.color,
                        }}
                      />
                    </div>
                  </div>
                  <div className="overview-cat-amounts">
                    {cat.amounts.map(({ currency, amount }) => {
                      const modeTotal = modeTotalByCurrency.get(currency) ?? 0;
                      const pct =
                        modeTotal > 0
                          ? Math.round((amount / modeTotal) * 100)
                          : 0;
                      return (
                        <div key={currency} className="overview-cat-amounts__row">
                          <div className="amount">
                            {formatMoney(amount, currency, i18n.language)}
                          </div>
                          <div className="muted">{pct}%</div>
                        </div>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}
