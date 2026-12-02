import type { LedgerSnapshot } from "@65coins/core";
import { exportSnapshot, importSnapshot } from "./ledgerSnapshot";
import { pullLatestBackup, pushLatestBackup } from "./api";

const LAST_PUSH_KEY = "lastCloudPushDate";

export async function syncWithCloud(): Promise<{
  pulled: boolean;
  pushed: boolean;
}> {
  let pulled = false;
  const remote = await pullLatestBackup();
  if (remote?.payload) {
    await importSnapshot(remote.payload as LedgerSnapshot, "merge");
    pulled = true;
  }

  const payload = await exportSnapshot();
  await pushLatestBackup(payload);
  localStorage.setItem(LAST_PUSH_KEY, new Date().toISOString().slice(0, 10));
  return { pulled, pushed: true };
}

export function shouldDailyBackup(): boolean {
  const last = localStorage.getItem(LAST_PUSH_KEY);
  const today = new Date().toISOString().slice(0, 10);
  return last !== today;
}
