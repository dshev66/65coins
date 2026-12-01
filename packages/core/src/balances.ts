import type { Account, Transaction } from "./types.js";

export interface CurrencyBalance {
  currency: string;
  amount: number;
}

/** Per-account balance = openingBalance + transaction effects (account currency). */
export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
): Map<string, number> {
  const accountsById = new Map(
    accounts.filter((a) => !a.deletedAt).map((a) => [a.id, a]),
  );
  const result = new Map<string, number>();

  for (const account of accountsById.values()) {
    result.set(account.id, account.openingBalance);
  }

  for (const tx of transactions) {
    if (tx.deletedAt) continue;

    if (tx.type === "expense") {
      const current = result.get(tx.accountId) ?? 0;
      result.set(tx.accountId, current - tx.amount);
    } else if (tx.type === "income") {
      const current = result.get(tx.accountId) ?? 0;
      result.set(tx.accountId, current + tx.amount);
    } else if (tx.type === "transfer" && tx.toAccountId) {
      const from = result.get(tx.accountId) ?? 0;
      result.set(tx.accountId, from - tx.amount);
      const credit = tx.amountTo ?? tx.amount;
      const to = result.get(tx.toAccountId) ?? 0;
      result.set(tx.toAccountId, to + credit);
    }
  }

  return result;
}

/** Header totals: sum of includeInTotal accounts grouped by currency (no FX conversion). */
export function computeBalancesByCurrency(
  accounts: Account[],
  accountBalances: Map<string, number>,
): CurrencyBalance[] {
  const byCurrency = new Map<string, number>();

  for (const account of accounts) {
    if (account.deletedAt || !account.includeInTotal) continue;
    const bal = accountBalances.get(account.id) ?? account.openingBalance;
    byCurrency.set(
      account.currency,
      (byCurrency.get(account.currency) ?? 0) + bal,
    );
  }

  return [...byCurrency.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

export function accountKey(name: string, currency: string): string {
  return `${name.trim().toLowerCase()}::${currency.trim().toUpperCase()}`;
}
