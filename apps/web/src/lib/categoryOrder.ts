import type { Category } from "@65coins/core";

/** Explicit sortOrder wins. Otherwise keep creation order. */
export function compareCategories(a: Category, b: Category): number {
  const ao = a.sortOrder;
  const bo = b.sortOrder;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;
  const byCreated = a.createdAt.localeCompare(b.createdAt);
  if (byCreated !== 0) return byCreated;
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return a.id.localeCompare(b.id);
}

export function sortCategories(categories: Category[]): Category[] {
  return [...categories].sort(compareCategories);
}

/** Place the item at `from` into index `to` in the resulting list. */
export function moveCategory<T>(list: T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= list.length ||
    to >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return list;
  next.splice(to, 0, item);
  return next;
}

/** Number the visible list 0…n-1. Only rows whose order changed are returned. */
export function categoryOrderUpdates(
  ordered: Category[],
  updatedAt: string,
): Category[] {
  const changed: Category[] = [];
  ordered.forEach((cat, index) => {
    if (cat.sortOrder === index) return;
    changed.push({ ...cat, sortOrder: index, updatedAt });
  });
  return changed;
}

/**
 * Sort index for a new sibling. Undefined when nothing has been reordered yet,
 * so the new row stays last by createdAt.
 */
export function nextSortOrder(siblings: Category[]): number | undefined {
  let max = -1;
  let any = false;
  for (const sibling of siblings) {
    if (sibling.sortOrder == null) continue;
    any = true;
    if (sibling.sortOrder > max) max = sibling.sortOrder;
  }
  if (!any) return undefined;
  return max + 1;
}
