import {
  isLedgerSnapshot,
  mergeLedgerSnapshots,
  type LedgerSnapshot,
} from "@65coins/core";
import {
  decryptWithPassword,
  encryptWithPassword,
  type EncryptedPayload,
} from "@65coins/crypto";
import { db } from "../db/database";

export async function buildLocalSnapshot(): Promise<LedgerSnapshot> {
  const [accounts, categories, transactions, recurrences, settings] =
    await Promise.all([
      db.accounts.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.recurrences.toArray(),
      db.settings.get("settings"),
    ]);

  if (!settings) {
    throw new Error("Settings missing");
  }

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: "65coins",
    accounts,
    categories,
    transactions,
    recurrences,
    settings,
  };
}

export async function applySnapshot(
  snapshot: LedgerSnapshot,
  mode: "replace" | "merge",
): Promise<void> {
  let next = snapshot;
  if (mode === "merge") {
    const local = await buildLocalSnapshot();
    next = mergeLedgerSnapshots(local, snapshot);
  }

  await db.transaction(
    "rw",
    db.accounts,
    db.categories,
    db.transactions,
    db.recurrences,
    db.settings,
    async () => {
      if (mode === "replace") {
        await Promise.all([
          db.accounts.clear(),
          db.categories.clear(),
          db.transactions.clear(),
          db.recurrences.clear(),
        ]);
      }
      await db.accounts.bulkPut(next.accounts);
      await db.categories.bulkPut(next.categories);
      await db.transactions.bulkPut(next.transactions);
      await db.recurrences.bulkPut(next.recurrences);
      await db.settings.put(next.settings);
    },
  );
}

export async function exportEncryptedSnapshot(
  password: string,
): Promise<EncryptedPayload> {
  const snapshot = await buildLocalSnapshot();
  return encryptWithPassword(JSON.stringify(snapshot), password);
}

export async function importEncryptedSnapshot(
  payload: EncryptedPayload,
  password: string,
  mode: "replace" | "merge",
): Promise<void> {
  const plain = await decryptWithPassword(payload, password);
  const parsed: unknown = JSON.parse(plain);
  if (!isLedgerSnapshot(parsed)) {
    throw new Error("Invalid 65coins snapshot");
  }
  await applySnapshot(parsed, mode);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
