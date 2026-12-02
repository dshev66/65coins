import type {
  Account,
  AppSettings,
  Category,
  Recurrence,
  Transaction,
} from "@65coins/core";
import type { EncryptedPayload } from "@65coins/crypto";
import Dexie, { type EntityTable } from "dexie";

export type LocalMeta = {
  key: string;
  value: unknown;
};

export class CoinsDatabase extends Dexie {
  accounts!: EntityTable<Account, "id">;
  categories!: EntityTable<Category, "id">;
  transactions!: EntityTable<Transaction, "id">;
  recurrences!: EntityTable<Recurrence, "id">;
  settings!: EntityTable<AppSettings, "id">;
  meta!: EntityTable<LocalMeta, "key">;

  constructor() {
    super("65coins");

    this.version(1).stores({
      accounts: "id, currency, updatedAt, deletedAt",
      categories: "id, type, parentId, updatedAt, deletedAt",
      transactions: "id, type, accountId, date, updatedAt, deletedAt, recurrenceId",
      recurrences: "id, nextDueDate, active, updatedAt, deletedAt",
      settings: "id",
      meta: "key",
    });
  }
}

export const db = new CoinsDatabase();

export async function ensureDefaultSettings(): Promise<AppSettings> {
  const existing = await db.settings.get("settings");
  if (existing) return existing;

  const settings: AppSettings = {
    id: "settings",
    theme: "system",
    locale: (import.meta.env.VITE_DEFAULT_LOCALE as "ru" | "en") || "ru",
    defaultCurrency: "RUB",
    startupScreen: "transactions",
    firstDayOfWeek: 1,
    updatedAt: new Date().toISOString(),
  };
  await db.settings.put(settings);
  return settings;
}

export async function getUnlockVerifier(): Promise<EncryptedPayload | null> {
  const row = await db.meta.get("unlockVerifier");
  return (row?.value as EncryptedPayload | undefined) ?? null;
}

export async function setUnlockVerifier(
  verifier: EncryptedPayload,
): Promise<void> {
  await db.meta.put({ key: "unlockVerifier", value: verifier });
}

export async function clearUnlockVerifier(): Promise<void> {
  await db.meta.delete("unlockVerifier");
}

/** Erase all IndexedDB data on this device (ledger, settings, password verifiers). */
export async function wipeLocalDeviceData(): Promise<void> {
  await Promise.all([
    db.accounts.clear(),
    db.categories.clear(),
    db.transactions.clear(),
    db.recurrences.clear(),
    db.settings.clear(),
    db.meta.clear(),
  ]);
}
