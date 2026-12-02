/** Shared swatches for categories and accounts. */
export const APP_COLORS = [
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
  "#FF8A65",
  "#4DD0E1",
  "#AED581",
  "#9575CD",
  "#F48FB1",
] as const;

export type AppColor = (typeof APP_COLORS)[number];

/** Prefer a palette color used least often among existing ones. */
export function nextPaletteColor(used: Iterable<string>): string {
  const counts = new Map<string, number>();
  for (const c of APP_COLORS) counts.set(c.toLowerCase(), 0);
  for (const raw of used) {
    const key = raw.toLowerCase();
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best: string = APP_COLORS[0];
  let bestCount = Number.POSITIVE_INFINITY;
  for (const c of APP_COLORS) {
    const n = counts.get(c.toLowerCase()) ?? 0;
    if (n < bestCount) {
      best = c;
      bestCount = n;
    }
  }
  return best;
}
