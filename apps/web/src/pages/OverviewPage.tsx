import {
  monthPeriod,
  paretoCategorySlices,
  sumExpensesIncome,
  totalsByCategory,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DonutChart } from "../components/overview/DonutChart";
import { OverviewSkeleton } from "../components/Skeleton";
import { db } from "../db/database";
import { formatMoney } from "../lib/money";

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
    return { transactions, categories, defaultCurrency: settings?.defaultCurrency ?? "RUB" };
  });

  const currency = data?.defaultCurrency ?? "RUB";

  const summary = useMemo(() => {
    if (!data) return null;
    const { expenses, income } = sumExpensesIncome(
      data.transactions,
      period,
      currency,
    );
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
    const modeTotal = mode === "expense" ? expenses : income;
    return { expenses, income, slices, modeTotal, balance: income - expenses };
  }, [data, period, currency, mode, t]);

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
          <p className="overview-balance">
            {t("overview.balance")}:{" "}
            <strong className={summary.balance >= 0 ? "amount--income" : "amount--expense"}>
              {formatMoney(summary.balance, currency, i18n.language)}
            </strong>
          </p>

          <div className="segmented segmented--2">
            <button
              type="button"
              className={mode === "expense" ? "segmented__btn active" : "segmented__btn"}
              onClick={() => setMode("expense")}
            >
              <span>{t("overview.expenses")}</span>
              <span className="segmented__btn-value">
                {formatMoney(summary.expenses, currency, i18n.language)}
              </span>
            </button>
            <button
              type="button"
              className={mode === "income" ? "segmented__btn active" : "segmented__btn"}
              onClick={() => setMode("income")}
            >
              <span>{t("overview.income")}</span>
              <span className="segmented__btn-value">
                {formatMoney(summary.income, currency, i18n.language)}
              </span>
            </button>
          </div>

          {summary.slices.length === 0 ? (
            <p className="muted">{t("overview.noData")}</p>
          ) : (
            <DonutChart
              slices={summary.slices.map((s) => ({
                id: s.categoryId,
                color: s.color,
                amount: s.amount,
                label: s.name,
              }))}
              centerLabel={mode === "expense" ? t("overview.expenses") : t("overview.income")}
              centerValue={formatMoney(
                Math.floor(summary.modeTotal),
                currency,
                i18n.language,
                0,
              )}
            />
          )}

          <ul className="list">
            {summary.slices.map((cat) => {
              const pct =
                summary.modeTotal > 0
                  ? Math.round((cat.amount / summary.modeTotal) * 100)
                  : 0;
              return (
                <li key={cat.categoryId} className="list-item">
                  <div>
                    <strong>{cat.name}</strong>
                    <div className="progress">
                      <div
                        className="progress__fill"
                        style={{ width: `${pct}%`, background: cat.color }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="amount">
                      {formatMoney(cat.amount, cat.currency || currency, i18n.language)}
                    </div>
                    <div className="muted">{pct}%</div>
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
