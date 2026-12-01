import type { SyncMeta } from "./types.js";

export function mergeByUpdatedAt<T extends SyncMeta>(
  local: T[],
  remote: T[],
): T[] {
  const map = new Map<string, T>();

  for (const item of local) {
    map.set(item.id, item);
  }

  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      continue;
    }
    if (item.updatedAt > existing.updatedAt) {
      map.set(item.id, item);
    }
  }

  return [...map.values()];
}
