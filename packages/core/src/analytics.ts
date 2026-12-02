import type { Category, Transaction } from "./types.js";

export interface PeriodFilter {
  /** Inclusive YYYY-MM-DD */
  from: string;
  /** Inclusive YYYY-MM-DD */
  to: string;
}

export interface CategoryTotal {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  currency: string;
}

export interface DayTotal {
  date: string;
  expenses: number;
  income: number;
}

function inPeriod(date: string, period: PeriodFilter): boolean {
  return date >= period.from && date <= period.to;
}

export function monthPeriod(year: number, monthIndex0: number): PeriodFilter {
  const from = `${year}-${String(monthIndex0 + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const to = `${year}-${String(monthIndex0 + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { from, to };
}

export function sumExpensesIncome(
  transactions: Transaction[],
  period: PeriodFilter,
  currency?: string,
): { expenses: number; income: number } {
  let expenses = 0;
  let income = 0;
  for (const tx of transactions) {
    if (tx.deletedAt || !inPeriod(tx.date, period)) continue;
    if (currency && tx.currency !== currency) continue;
    if (tx.type === "expense") expenses += tx.amount;
    if (tx.type === "income") income += tx.amount;
  }
  return { expenses, income };
}

/** Currencies that appear on income/expense txs in the period (sorted). */
export function currenciesInPeriod(
  transactions: Transaction[],
  period: PeriodFilter,
): string[] {
  const set = new Set<string>();
  for (const tx of transactions) {
    if (tx.deletedAt || !inPeriod(tx.date, period)) continue;
    if (tx.type !== "expense" && tx.type !== "income") continue;
    set.add(tx.currency);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export interface PeriodCurrencyFlow {
  currency: string;
  expenses: number;
  income: number;
  balance: number;
}

export function periodFlowsByCurrency(
  transactions: Transaction[],
  period: PeriodFilter,
): PeriodCurrencyFlow[] {
  return currenciesInPeriod(transactions, period).map((currency) => {
    const { expenses, income } = sumExpensesIncome(
      transactions,
      period,
      currency,
    );
    return { currency, expenses, income, balance: income - expenses };
  });
}

export function totalsByCategory(
  transactions: Transaction[],
  categories: Category[],
  period: PeriodFilter,
  type: "expense" | "income",
  currency?: string,
): CategoryTotal[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const sums = new Map<string, { amount: number; currency: string }>();

  for (const tx of transactions) {
    if (tx.deletedAt || tx.type !== type || !tx.categoryId) continue;
    if (!inPeriod(tx.date, period)) continue;
    if (currency && tx.currency !== currency) continue;

    const cat = byId.get(tx.categoryId);
    const rootId = cat?.parentId ? cat.parentId : tx.categoryId;
    const prev = sums.get(rootId) ?? { amount: 0, currency: tx.currency };
    prev.amount += tx.amount;
    sums.set(rootId, prev);
  }

  return [...sums.entries()]
    .map(([categoryId, { amount, currency: cur }]) => {
      const cat = byId.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? "?",
        color: cat?.color ?? "#888",
        amount,
        currency: cur,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export function dailyTotals(
  transactions: Transaction[],
  period: PeriodFilter,
  currency?: string,
): DayTotal[] {
  const map = new Map<string, DayTotal>();
  for (const tx of transactions) {
    if (tx.deletedAt || !inPeriod(tx.date, period)) continue;
    if (tx.type === "transfer") continue;
    if (currency && tx.currency !== currency) continue;
    const row = map.get(tx.date) ?? { date: tx.date, expenses: 0, income: 0 };
    if (tx.type === "expense") row.expenses += tx.amount;
    if (tx.type === "income") row.income += tx.amount;
    map.set(tx.date, row);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const OTHER_CATEGORY_ID = "__other__";

export interface ParetoSlice extends CategoryTotal {
  isOther?: boolean;
}

/**
 * Keep top categories until their cumulative share reaches `threshold`
 * (default 80%), then merge the rest into a single "other" slice.
 * Expects `categories` already sorted by amount descending.
 */
export function paretoCategorySlices(
  categories: CategoryTotal[],
  threshold = 0.8,
  otherColor = "#8E8E93",
): ParetoSlice[] {
  if (categories.length === 0) return [];

  const total = categories.reduce((sum, c) => sum + c.amount, 0);
  if (total <= 0) return [];

  const head: ParetoSlice[] = [];
  let cum = 0;
  for (const cat of categories) {
    if (head.length > 0 && cum >= total * threshold) break;
    head.push({ ...cat });
    cum += cat.amount;
  }

  const rest = total - cum;
  if (rest > 0.0001) {
    head.push({
      categoryId: OTHER_CATEGORY_ID,
      name: "",
      color: otherColor,
      amount: rest,
      currency: categories[0]?.currency ?? "",
      isOther: true,
    });
  }
  return head;
}

export function todayIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
