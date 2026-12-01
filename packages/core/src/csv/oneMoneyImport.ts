import { accountKey } from "../balances.js";
import { createId } from "../id.js";
import type {
  Account,
  Category,
  CategoryType,
  LedgerSnapshot,
  Transaction,
  TransactionType,
} from "../types.js";

export interface OneMoneyImportResult {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  warnings: string[];
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Minimal RFC-like CSV split supporting quoted fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    if (ch === "\r") continue;
    field += ch;
  }

  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function parseAmount(raw: string): number {
  const normalized = raw.replace(/\s/g, "").replace(",", ".");
  const n = Number(normalized);
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${raw}`);
  return n;
}

/** 1Money dates are DD.MM.YYYY → ISO date YYYY-MM-DD */
export function parseOneMoneyDate(raw: string): string {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(raw.trim());
  if (!m) throw new Error(`Invalid date: ${raw}`);
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function mapType(raw: string): TransactionType {
  const t = raw.trim().toLowerCase();
  if (t === "expense") return "expense";
  if (t === "income") return "income";
  if (t === "transfer") return "transfer";
  throw new Error(`Unknown type: ${raw}`);
}

function parseCategoryLabel(
  label: string,
  type: CategoryType,
  categoriesByKey: Map<string, Category>,
  ts: string,
): string {
  const cleaned = label.trim();
  const match = /^(.*)\s+\((.+)\)$/.exec(cleaned);
  const parentName = match ? match[1]!.trim() : cleaned;
  const childName = match ? match[2]!.trim() : null;

  const parentKey = `${type}::${parentName.toLowerCase()}`;
  let parent = categoriesByKey.get(parentKey);
  if (!parent) {
    parent = {
      id: createId(),
      name: parentName,
      type,
      parentId: null,
      icon: "circle",
      color: type === "expense" ? "#E57373" : "#26A69A",
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    categoriesByKey.set(parentKey, parent);
  }

  if (!childName) return parent.id;

  const childKey = `${type}::${parentName.toLowerCase()}::${childName.toLowerCase()}`;
  let child = categoriesByKey.get(childKey);
  if (!child) {
    child = {
      id: createId(),
      name: childName,
      type,
      parentId: parent.id,
      icon: "circle",
      color: parent.color,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    categoriesByKey.set(childKey, child);
  }
  return child.id;
}

const IMPORT_ACCOUNT_COLORS = [
  "#E57373",
  "#F06292",
  "#BA68C8",
  "#7986CB",
  "#64B5F6",
  "#5B6CFF",
  "#4DB6AC",
  "#81C784",
  "#DCE775",
  "#FFD54F",
  "#FFB74D",
  "#A1887F",
  "#90A4AE",
] as const;

function ensureAccount(
  name: string,
  currency: string,
  accountsByKey: Map<string, Account>,
  ts: string,
  openingBalance = 0,
): Account {
  const key = accountKey(name, currency);
  const existing = accountsByKey.get(key);
  if (existing) return existing;

  const color =
    IMPORT_ACCOUNT_COLORS[accountsByKey.size % IMPORT_ACCOUNT_COLORS.length] ??
    "#5B6CFF";

  const account: Account = {
    id: createId(),
    name,
    currency: currency.toUpperCase(),
    icon: "card",
    color,
    type: "regular",
    creditLimit: 0,
    includeInTotal: true,
    openingBalance,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  };
  accountsByKey.set(key, account);
  return account;
}

/**
 * Import 1Money CSV export (transactions block + optional NAME/BALANCE/CURRENCY footer).
 */
export function importOneMoneyCsv(csvText: string): OneMoneyImportResult {
  const rows = parseCsv(csvText);
  const warnings: string[] = [];
  const ts = nowIso();

  if (rows.length === 0) {
    return { accounts: [], categories: [], transactions: [], warnings: ["Empty CSV"] };
  }

  const header = rows[0]!.map((h) => h.trim().toUpperCase());
  const isTxnHeader =
    header.includes("DATE") &&
    header.includes("TYPE") &&
    header.includes("FROM ACCOUNT");

  if (!isTxnHeader) {
    throw new Error("CSV does not look like a 1Money export (missing DATE/TYPE headers)");
  }

  const accountsByKey = new Map<string, Account>();
  const categoriesByKey = new Map<string, Category>();
  const transactions: Transaction[] = [];
  const effects = new Map<string, number>(); // accountKey → net effect of txns

  let i = 1;
  for (; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.length === 0) continue;

    const first = row[0]?.trim().toUpperCase() ?? "";
    if (first === "NAME" || (first === "" && row[1]?.trim().toUpperCase() === "BALANCE")) {
      break;
    }
    // Footer separator / blank-ish
    if (row.every((c) => c.trim() === "")) continue;
    if (first === "NAME") break;

    // Detect accounts section without consuming as txn
    if (
      row.length >= 3 &&
      first !== "" &&
      !/^\d{2}\.\d{2}\.\d{4}$/.test(row[0]!.trim()) &&
      row[1]?.trim().toUpperCase() !== "EXPENSE" &&
      row[1]?.trim().toUpperCase() !== "INCOME" &&
      row[1]?.trim().toUpperCase() !== "TRANSFER"
    ) {
      // Might be start of balances if header missing quotes weirdly
      if (first === "NAME") break;
    }

    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(row[0]?.trim() ?? "")) {
      // Skip until accounts header
      if (first === "NAME") break;
      warnings.push(`Skipped row ${i + 1}: not a transaction`);
      continue;
    }

    try {
      const date = parseOneMoneyDate(row[0]!);
      const type = mapType(row[1] ?? "");
      const fromName = (row[2] ?? "").trim();
      const toLabel = (row[3] ?? "").trim();
      const amount = parseAmount(row[4] ?? "0");
      const currency = (row[5] ?? "RUB").trim().toUpperCase();
      const amount2 = parseAmount(row[6] ?? row[4] ?? "0");
      const currency2 = (row[7] ?? currency).trim().toUpperCase();
      const tagsRaw = (row[8] ?? "").trim();
      const note = (row[9] ?? "").trim();
      const tags = tagsRaw
        ? tagsRaw.split(/[|,]/).map((t) => t.trim()).filter(Boolean)
        : [];

      const from = ensureAccount(fromName, currency, accountsByKey, ts);
      const fromKey = accountKey(from.name, from.currency);

      if (type === "transfer") {
        const to = ensureAccount(toLabel, currency2, accountsByKey, ts);
        const toKey = accountKey(to.name, to.currency);
        const rate = amount === 0 ? 1 : amount2 / amount;

        transactions.push({
          id: createId(),
          type,
          accountId: from.id,
          toAccountId: to.id,
          categoryId: null,
          amount,
          currency,
          amountTo: amount2,
          currencyTo: currency2,
          rate,
          date,
          note: note || undefined,
          tags,
          recurrenceId: null,
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        });

        effects.set(fromKey, (effects.get(fromKey) ?? 0) - amount);
        effects.set(toKey, (effects.get(toKey) ?? 0) + amount2);
      } else {
        const categoryType: CategoryType = type === "income" ? "income" : "expense";
        const categoryId = parseCategoryLabel(
          toLabel,
          categoryType,
          categoriesByKey,
          ts,
        );

        transactions.push({
          id: createId(),
          type,
          accountId: from.id,
          categoryId,
          toAccountId: null,
          amount,
          currency,
          amountTo: amount2,
          currencyTo: currency2,
          rate: currency === currency2 || amount === 0 ? 1 : amount2 / amount,
          date,
          note: note || undefined,
          tags,
          recurrenceId: null,
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        });

        const delta = type === "income" ? amount : -amount;
        effects.set(fromKey, (effects.get(fromKey) ?? 0) + delta);
      }
    } catch (err) {
      warnings.push(
        `Row ${i + 1}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // Optional balances footer
  for (; i < rows.length; i++) {
    const row = rows[i]!;
    const first = row[0]?.trim().toUpperCase() ?? "";
    if (first === "NAME") continue;
    if (row.every((c) => c.trim() === "")) continue;
    if (row.length < 3) continue;

    const name = row[0]!.trim();
    const balance = parseAmount(row[1] ?? "0");
    const currency = (row[2] ?? "RUB").trim().toUpperCase();
    const key = accountKey(name, currency);
    const account = ensureAccount(name, currency, accountsByKey, ts);
    const effect = effects.get(key) ?? 0;
    // openingBalance such that opening + effects = exported balance
    account.openingBalance = balance - effect;
    account.updatedAt = ts;
  }

  // Accounts that only appear in txns: leave openingBalance 0 (effect-only)
  return {
    accounts: [...accountsByKey.values()],
    categories: [...categoriesByKey.values()],
    transactions,
    warnings,
  };
}

export function toLedgerSnapshot(
  result: OneMoneyImportResult,
  locale: "ru" | "en" = "ru",
): LedgerSnapshot {
  const ts = nowIso();
  return {
    schemaVersion: 1,
    exportedAt: ts,
    app: "65coins",
    accounts: result.accounts,
    categories: result.categories,
    transactions: result.transactions,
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
