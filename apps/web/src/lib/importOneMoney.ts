import { importOneMoneyCsv } from "@65coins/core";
import { db } from "../db/database";

export async function replaceLedgerFromOneMoneyCsv(csvText: string): Promise<{
  accounts: number;
  categories: number;
  transactions: number;
  warnings: string[];
}> {
  const result = importOneMoneyCsv(csvText);

  await db.transaction(
    "rw",
    db.accounts,
    db.categories,
    db.transactions,
    db.recurrences,
    async () => {
      await Promise.all([
        db.accounts.clear(),
        db.categories.clear(),
        db.transactions.clear(),
        db.recurrences.clear(),
      ]);
      await db.accounts.bulkPut(result.accounts);
      await db.categories.bulkPut(result.categories);
      await db.transactions.bulkPut(result.transactions);
    },
  );

  return {
    accounts: result.accounts.length,
    categories: result.categories.length,
    transactions: result.transactions.length,
    warnings: result.warnings,
  };
}
