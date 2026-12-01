import { mergeByUpdatedAt } from "./merge.js";
import type { LedgerSnapshot } from "./types.js";

export function emptyLedgerSnapshot(
  locale: "ru" | "en" = "ru",
): LedgerSnapshot {
  const ts = new Date().toISOString();
  return {
    schemaVersion: 1,
    exportedAt: ts,
    app: "65coins",
    accounts: [],
    categories: [],
    transactions: [],
    recurrences: [],
    settings: {
      id: "settings",
      theme: "system",
      locale,
      defaultCurrency: "RUB",
      startupScreen: "transactions",
      firstDayOfWeek: 1,
      updatedAt: ts,
    },
  };
}

/** Merge two snapshots by entity updatedAt (remote/local union). */
export function mergeLedgerSnapshots(
  local: LedgerSnapshot,
  incoming: LedgerSnapshot,
): LedgerSnapshot {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: "65coins",
    accounts: mergeByUpdatedAt(local.accounts, incoming.accounts),
    categories: mergeByUpdatedAt(local.categories, incoming.categories),
    transactions: mergeByUpdatedAt(local.transactions, incoming.transactions),
    recurrences: mergeByUpdatedAt(local.recurrences, incoming.recurrences),
    settings:
      incoming.settings.updatedAt > local.settings.updatedAt
        ? incoming.settings
        : local.settings,
  };
}

export function isLedgerSnapshot(value: unknown): value is LedgerSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.app === "65coins" &&
    v.schemaVersion === 1 &&
    Array.isArray(v.accounts) &&
    Array.isArray(v.categories) &&
    Array.isArray(v.transactions) &&
    Array.isArray(v.recurrences) &&
    typeof v.settings === "object" &&
    v.settings !== null
  );
}
