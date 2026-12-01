import { materializeDueRecurrences, todayIsoDate } from "@65coins/core";
import { db } from "../db/database";

/** Run on app open / resume — posts due recurring templates into the ledger. */
export async function materializeDueRecurrencesLocal(
  today = todayIsoDate(),
): Promise<number> {
  const recurrences = await db.recurrences
    .filter((r) => !r.deletedAt && r.active)
    .toArray();

  const { transactions, updatedRecurrences } = materializeDueRecurrences(
    recurrences,
    today,
  );

  if (transactions.length === 0) return 0;

  await db.transaction("rw", db.transactions, db.recurrences, async () => {
    await db.transactions.bulkAdd(transactions);
    await db.recurrences.bulkPut(updatedRecurrences);
  });

  return transactions.length;
}
