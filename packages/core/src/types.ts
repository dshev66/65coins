export type Locale = "ru" | "en";
export type Theme = "light" | "dark" | "system";
export type TransactionType = "expense" | "income" | "transfer";
export type CategoryType = "expense" | "income";
export type RecurrenceRule = "daily" | "weekly" | "monthly" | "monthDay";
export type AccountType = "regular" | "savings" | "debt";

export interface SyncMeta {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface Account extends SyncMeta {
  name: string;
  currency: string;
  icon: string;
  color: string;
  type: AccountType;
  creditLimit: number;
  includeInTotal: boolean;
  openingBalance: number;
  description?: string;
  favorite?: boolean;
}

export interface Category extends SyncMeta {
  name: string;
  type: CategoryType;
  parentId?: string | null;
  icon: string;
  color: string;
  /** Position among siblings. Unset categories stay in createdAt order. */
  sortOrder?: number;
}

export interface Transaction extends SyncMeta {
  type: TransactionType;
  accountId: string;
  categoryId?: string | null;
  toAccountId?: string | null;
  amount: number;
  currency: string;
  amountTo?: number | null;
  currencyTo?: string | null;
  rate?: number | null;
  date: string;
  note?: string;
  tags: string[];
  recurrenceId?: string | null;
}

export interface Recurrence extends SyncMeta {
  rule: RecurrenceRule;
  monthDay?: number | null;
  weekday?: number | null;
  active: boolean;
  type: TransactionType;
  accountId: string;
  categoryId?: string | null;
  toAccountId?: string | null;
  amount: number;
  currency: string;
  amountTo?: number | null;
  currencyTo?: string | null;
  rate?: number | null;
  note?: string;
  tags: string[];
  nextDueDate: string;
}

export interface AppSettings {
  id: "settings";
  theme: Theme;
  locale: Locale;
  defaultCurrency: string;
  startupScreen: "accounts" | "categories" | "transactions" | "overview";
  currencyFormatSample?: string;
  firstDayOfWeek: 0 | 1;
  updatedAt: string;
}

export interface LedgerSnapshot {
  schemaVersion: 1;
  exportedAt: string;
  app: "65coins";
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  recurrences: Recurrence[];
  settings: AppSettings;
}
