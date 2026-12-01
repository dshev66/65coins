import { createId } from "./id.js";
import { todayIsoDate } from "./analytics.js";
import type {
  Recurrence,
  RecurrenceRule,
  Transaction,
  TransactionType,
} from "./types.js";

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

function toIsoDate(d: Date): string {
  return todayIsoDate(d);
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

function clampMonthDay(year: number, monthIndex0: number, day: number): number {
  return Math.min(day, daysInMonth(year, monthIndex0));
}

/** Next occurrence strictly after `fromIso` (exclusive). */
export function computeNextDueDate(
  rule: RecurrenceRule,
  fromIso: string,
  opts?: { monthDay?: number | null; weekday?: number | null },
): string {
  const from = parseIsoDate(fromIso);

  if (rule === "daily") {
    return addDays(fromIso, 1);
  }

  if (rule === "weekly") {
    const target = opts?.weekday ?? from.getDay(); // 0=Sun
    const d = parseIsoDate(fromIso);
    d.setDate(d.getDate() + 1);
    while (d.getDay() !== target) {
      d.setDate(d.getDate() + 1);
    }
    return toIsoDate(d);
  }

  // monthly / monthDay — same calendar day each month
  const monthDay =
    opts?.monthDay ??
    parseIsoDate(fromIso).getDate();

  const d = parseIsoDate(fromIso);
  let year = d.getFullYear();
  let month = d.getMonth() + 1;
  if (month > 11) {
    month = 0;
    year += 1;
  }
  // move to next month
  const next = new Date(year, month, 1);
  const day = clampMonthDay(next.getFullYear(), next.getMonth(), monthDay);
  next.setDate(day);
  // If somehow not after from (shouldn't happen), push another month
  if (toIsoDate(next) <= fromIso) {
    const again = new Date(next.getFullYear(), next.getMonth() + 1, 1);
    again.setDate(
      clampMonthDay(again.getFullYear(), again.getMonth(), monthDay),
    );
    return toIsoDate(again);
  }
  return toIsoDate(next);
}

export function recurrenceLabelKey(rule: RecurrenceRule): string {
  switch (rule) {
    case "daily":
      return "recurrence.daily";
    case "weekly":
      return "recurrence.weekly";
    case "monthly":
    case "monthDay":
      return "recurrence.monthly";
    default:
      return "recurrence.monthly";
  }
}

export interface ScheduledOccurrence {
  recurrenceId: string;
  date: string;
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
  rule: RecurrenceRule;
}

/** Upcoming virtual occurrences (not yet materialized), horizon in days. */
export function listUpcomingScheduled(
  recurrences: Recurrence[],
  today = todayIsoDate(),
  horizonDays = 62,
): ScheduledOccurrence[] {
  const end = addDays(today, horizonDays);
  const out: ScheduledOccurrence[] = [];

  for (const r of recurrences) {
    if (!r.active || r.deletedAt) continue;
    let cursor = r.nextDueDate;
    // show today+ if still pending (materialize should have cleared <=today, but include >today)
    let guard = 0;
    while (cursor <= end && guard < 40) {
      if (cursor > today) {
        out.push({
          recurrenceId: r.id,
          date: cursor,
          type: r.type,
          accountId: r.accountId,
          categoryId: r.categoryId,
          toAccountId: r.toAccountId,
          amount: r.amount,
          currency: r.currency,
          amountTo: r.amountTo,
          currencyTo: r.currencyTo,
          rate: r.rate,
          note: r.note,
          rule: r.rule,
        });
      } else if (cursor === today) {
        // Still pending for today — show under scheduled until materialized
        out.push({
          recurrenceId: r.id,
          date: cursor,
          type: r.type,
          accountId: r.accountId,
          categoryId: r.categoryId,
          toAccountId: r.toAccountId,
          amount: r.amount,
          currency: r.currency,
          amountTo: r.amountTo,
          currencyTo: r.currencyTo,
          rate: r.rate,
          note: r.note,
          rule: r.rule,
        });
      }
      cursor = computeNextDueDate(r.rule, cursor, {
        monthDay: r.monthDay,
        weekday: r.weekday,
      });
      guard++;
    }
  }

  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function transactionFromRecurrence(
  recurrence: Recurrence,
  onDate: string,
  nowIso = new Date().toISOString(),
): Transaction {
  return {
    id: createId(),
    type: recurrence.type,
    accountId: recurrence.accountId,
    categoryId: recurrence.categoryId ?? null,
    toAccountId: recurrence.toAccountId ?? null,
    amount: recurrence.amount,
    currency: recurrence.currency,
    amountTo: recurrence.amountTo ?? recurrence.amount,
    currencyTo: recurrence.currencyTo ?? recurrence.currency,
    rate: recurrence.rate ?? 1,
    date: onDate,
    note: recurrence.note,
    tags: [...recurrence.tags],
    recurrenceId: recurrence.id,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
  };
}

export interface MaterializeResult {
  transactions: Transaction[];
  updatedRecurrences: Recurrence[];
}

/**
 * Create real transactions for every due occurrence (nextDueDate <= today),
 * advancing nextDueDate. Idempotent if always advancing after create.
 */
export function materializeDueRecurrences(
  recurrences: Recurrence[],
  today = todayIsoDate(),
  nowIso = new Date().toISOString(),
): MaterializeResult {
  const transactions: Transaction[] = [];
  const updatedRecurrences: Recurrence[] = [];

  for (const original of recurrences) {
    if (!original.active || original.deletedAt) continue;
    let current = { ...original };
    let changed = false;
    let guard = 0;

    while (current.nextDueDate <= today && guard < 366) {
      transactions.push(transactionFromRecurrence(current, current.nextDueDate, nowIso));
      const next = computeNextDueDate(current.rule, current.nextDueDate, {
        monthDay: current.monthDay,
        weekday: current.weekday,
      });
      current = {
        ...current,
        nextDueDate: next,
        updatedAt: nowIso,
      };
      changed = true;
      guard++;
    }

    if (changed) updatedRecurrences.push(current);
  }

  return { transactions, updatedRecurrences };
}

export function buildRecurrenceFields(
  rule: RecurrenceRule,
  startDate: string,
): Pick<Recurrence, "rule" | "monthDay" | "weekday" | "nextDueDate"> {
  const d = parseIsoDate(startDate);
  if (rule === "weekly") {
    return {
      rule,
      weekday: d.getDay(),
      monthDay: null,
      nextDueDate: startDate,
    };
  }
  if (rule === "monthly" || rule === "monthDay") {
    return {
      rule,
      monthDay: d.getDate(),
      weekday: null,
      nextDueDate: startDate,
    };
  }
  return {
    rule: "daily",
    monthDay: null,
    weekday: null,
    nextDueDate: startDate,
  };
}
