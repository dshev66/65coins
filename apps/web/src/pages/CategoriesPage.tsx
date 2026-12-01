import {
  monthPeriod,
  totalsByCategory,
  type Category,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AddFab } from "../components/AddFab";
import { CategoryFormSheet } from "../components/categories/CategoryFormSheet";
import { CategoryIcon } from "../components/categories/categoryIcons";
import { CategoryGridSkeleton } from "../components/Skeleton";
import { db } from "../db/database";
import { sortCategories } from "../lib/categoryOrder";
import { formatMoney } from "../lib/money";

export function CategoriesPage() {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<"expense" | "income">("expense");
  const [draft, setDraft] = useState<Category | "new" | null>(null);
  const now = new Date();
  const period = monthPeriod(now.getFullYear(), now.getMonth());

  const data = useLiveQuery(async () => {
    const [categories, transactions, settings] = await Promise.all([
      db.categories.filter((c) => !c.deletedAt).toArray(),
      db.transactions.filter((tx) => !tx.deletedAt).toArray(),
      db.settings.get("settings"),
    ]);
    return {
      categories,
      transactions,
      currency: settings?.defaultCurrency ?? "RUB",
    };
  });

  const totals = useMemo(() => {
    if (!data) return [];
    return totalsByCategory(
      data.transactions,
      data.categories,
      period,
      mode,
      data.currency,
    );
  }, [data, period, mode]);

  const parents = useMemo(
    () =>
      sortCategories(
        data?.categories.filter((c) => c.type === mode && !c.parentId) ?? [],
      ),
    [data, mode],
  );

  return (
    <>
      <section className="page-card">
        <div className="segmented segmented--2">
          <button
            type="button"
            className={mode === "expense" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => setMode("expense")}
          >
            {t("categories.expenses")}
          </button>
          <button
            type="button"
            className={mode === "income" ? "segmented__btn active" : "segmented__btn"}
            onClick={() => setMode("income")}
          >
            {t("categories.income")}
          </button>
        </div>

        {data === undefined ? (
          <CategoryGridSkeleton cells={8} />
        ) : parents.length === 0 ? (
          <p>{t("categories.empty")}</p>
        ) : (
          <div className="category-grid">
            {parents.map((cat) => {
              const total = totals.find((x) => x.categoryId === cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  className="category-grid__item"
                  onClick={() => setDraft(cat)}
                >
                  <span
                    className="category-grid__icon category-grid__icon--with-glyph"
                    style={{ background: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} size={28} />
                  </span>
                  <span className="category-grid__name">{cat.name}</span>
                  <span className="muted">
                    {formatMoney(
                      total?.amount ?? 0,
                      data.currency,
                      i18n.language,
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <AddFab label={t("categories.add")} onClick={() => setDraft("new")} />

      {draft && (
        <CategoryFormSheet
          type={mode}
          category={draft === "new" ? undefined : draft}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  );
}
