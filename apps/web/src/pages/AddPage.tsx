import type { Transaction } from "@65coins/core";
import { useLiveQuery } from "dexie-react-hooks";
import { Navigate, useParams } from "react-router-dom";
import { AddFlow } from "../components/add/AddFlow";
import { db } from "../db/database";

export function AddPage() {
  const { transactionId } = useParams<{ transactionId?: string }>();

  const transaction = useLiveQuery(async (): Promise<Transaction | null | undefined> => {
    if (!transactionId) return null;
    return (await db.transactions.get(transactionId)) ?? null;
  }, [transactionId]);

  if (transactionId) {
    if (transaction === undefined) return null;
    if (transaction === null) return <Navigate to="/transactions" replace />;
    return <AddFlow transaction={transaction} />;
  }

  return <AddFlow />;
}
