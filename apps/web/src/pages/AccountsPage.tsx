import { computeAccountBalances, type Account } from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountFormSheet } from "../components/accounts/AccountFormSheet";
import { AddFab } from "../components/AddFab";
import { ListSkeleton } from "../components/Skeleton";
import { db } from "../db/database";
import { formatMoney } from "../lib/money";

export function AccountsPage() {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState<Account | "new" | null>(null);

  const data = useLiveQuery(async () => {
    const [accounts, transactions, settings] = await Promise.all([
      db.accounts.filter((a) => !a.deletedAt).toArray(),
      db.transactions.filter((tx) => !tx.deletedAt).toArray(),
      db.settings.get("settings"),
    ]);
    const balances = computeAccountBalances(accounts, transactions);
    const rows = accounts
      .map((account) => ({
        account,
        balance: balances.get(account.id) ?? account.openingBalance,
      }))
      .sort((a, b) => a.account.name.localeCompare(b.account.name));
    return {
      rows,
      defaultCurrency: settings?.defaultCurrency ?? "RUB",
    };
  });

  return (
    <>
      <section className="page-card">
        {data === undefined ? (
          <ListSkeleton rows={5} />
        ) : data.rows.length === 0 ? (
          <p>{t("accounts.empty")}</p>
        ) : (
          <ul className="list">
            {data.rows.map(({ account, balance }) => (
              <li key={account.id} className="list-item">
                <button
                  type="button"
                  className="list-item__button"
                  onClick={() => setDraft(account)}
                >
                  <div
                    className="list-item__main"
                    style={{ borderLeftColor: account.color }}
                  >
                    <strong>{account.name}</strong>
                    <div className="muted">{account.currency}</div>
                  </div>
                  <div
                    className={
                      balance < 0
                        ? "amount amount--expense"
                        : "amount amount--income"
                    }
                  >
                    {formatMoney(balance, account.currency, i18n.language)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AddFab label={t("accounts.add")} onClick={() => setDraft("new")} />

      {draft && (
        <AccountFormSheet
          account={draft === "new" ? undefined : draft}
          defaultCurrency={data?.defaultCurrency ?? "RUB"}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  );
}
