import {
  computeAccountBalances,
  monthPeriod,
  type Account,
  type Transaction,
} from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { db } from "../db/database";
import { useMonthCursor } from "../hooks/MonthCursorContext";
import { useOnline } from "../hooks/useOnline";
import { formatMoney } from "../lib/money";

/** Account with the highest transaction count in [from, to] (inclusive). */
function mostActiveAccount(
  accounts: Account[],
  transactions: Transaction[],
  from: string,
  to: string,
): Account | null {
  const active = accounts.filter((a) => !a.deletedAt);
  if (active.length === 0) return null;

  const counts = new Map<string, number>();
  for (const a of active) counts.set(a.id, 0);

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    if (tx.date < from || tx.date > to) continue;
    if (counts.has(tx.accountId)) {
      counts.set(tx.accountId, (counts.get(tx.accountId) ?? 0) + 1);
    }
    if (tx.type === "transfer" && tx.toAccountId && counts.has(tx.toAccountId)) {
      counts.set(tx.toAccountId, (counts.get(tx.toAccountId) ?? 0) + 1);
    }
  }

  let best: Account | null = null;
  let bestCount = -1;
  for (const account of active) {
    const count = counts.get(account.id) ?? 0;
    if (count > bestCount) {
      best = account;
      bestCount = count;
    } else if (count === bestCount && best) {
      if (account.name.localeCompare(best.name) < 0) best = account;
    }
  }

  if (!best || bestCount <= 0) return null;
  return best;
}

export function AppHeader() {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const { cursor } = useMonthCursor();
  const period = monthPeriod(cursor.year, cursor.month);

  const data = useLiveQuery(async () => {
    const [accounts, transactions] = await Promise.all([
      db.accounts.toArray(),
      db.transactions.toArray(),
    ]);
    return { accounts, transactions };
  }, []);

  const featured = useMemo(() => {
    if (!data) return null;
    const account = mostActiveAccount(
      data.accounts,
      data.transactions,
      period.from,
      period.to,
    );
    if (!account) return null;
    const balances = computeAccountBalances(data.accounts, data.transactions);
    const balance = balances.get(account.id) ?? account.openingBalance;
    return { account, balance };
  }, [data, period.from, period.to]);

  return (
    <header className="app-header">
      <div className="app-header__bar">
        <Link to="/settings" aria-label={t("nav.settings")} className="app-header__settings">
          <svg
            className="app-header__settings-icon"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            aria-hidden
          >
            <path
              fill="currentColor"
              d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.7 8.48a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.82 14.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.68.22l2.39-.96c.5.39 1.04.71 1.63.94l.36 2.54c.05.24.26.42.5.42h3.8c.24 0 .45-.18.5-.42l.36-2.54c.59-.24 1.13-.55 1.63-.94l2.39.96c.25.12.54.02.68-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
            />
          </svg>
        </Link>
        <p className="app-header__title">
          {" "}
        </p>
        <span style={{ width: 24 }} aria-hidden />
      </div>
      <div className="app-header__balances" aria-label={t("header.featuredAccount")}>
        <span className="balance-chip-acount">
          {featured?.account.name ?? t("header.allAccounts")}:{" "}
        </span>
        {!featured ? (
          <span className="balance-chip balance-chip--empty">—</span>
        ) : (
          <span className="balance-chip">
            {formatMoney(
              featured.balance,
              featured.account.currency,
              i18n.language,
            )}
          </span>
        )}
      </div>
      <p className="status-bar">
        {online ? t("common.online") : t("common.offline")}
      </p>
    </header>
  );
}
