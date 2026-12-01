import type { ReactNode } from "react";

export const CATEGORY_ICON_KEYS = [
  "circle",
  "cart",
  "food",
  "coffee",
  "home",
  "bolt",
  "car",
  "bus",
  "heart",
  "pill",
  "gift",
  "shirt",
  "briefcase",
  "education",
  "plane",
  "beach",
  "game",
  "music",
  "phone",
  "wallet",
  "bank",
  "chart",
  "pets",
  "baby",
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

const paths: Record<CategoryIconKey, string> = {
  circle: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z",
  cart:
    "M3 4h1.4l.4 1.2L6.5 12H17l2.2-6.5H7.1L6.5 4H3Zm4.5 15.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm9 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  food:
    "M7 3v8a2 2 0 0 0 2 2v8h2V3H7Zm8 0c-1.1 0-2 .9-2 2v6h2v10h2V3h-2Z",
  coffee:
    "M5 4h11v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V4Zm11 2h1.5A2.5 2.5 0 0 1 20 8.5v1A2.5 2.5 0 0 1 17.5 12H16V6ZM6 19h10v2H6v-2Z",
  home: "M12 3.5 4 10v10h5v-6h6v6h5V10l-8-6.5Z",
  bolt: "M13 2 6 13h5l-1 9 8-12h-5l1-8Z",
  car:
    "M5 12 6.5 7.5h11L19 12h1v6h-2v-1.5H6V18H4v-6h1Zm2.5 1.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm9 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z",
  bus:
    "M6 4h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1v2h-2v-2H9v2H7v-2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 2v4h12V6H6Zm1.5 8.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm9 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z",
  heart:
    "M12 20s-7-4.4-7-9.2C5 8 7 6.5 9.2 6.5c1.3 0 2.4.6 2.8 1.5.4-.9 1.5-1.5 2.8-1.5C17 6.5 19 8 19 10.8 19 15.6 12 20 12 20Z",
  pill:
    "M8.5 4.5a4 4 0 0 1 5.66 0l5.34 5.34a4 4 0 1 1-5.66 5.66L8.5 10.16a4 4 0 0 1 0-5.66Zm1.4 1.4a2 2 0 0 0 0 2.83l2.12 2.12 2.83-2.83-2.12-2.12a2 2 0 0 0-2.83 0Z",
  gift:
    "M4 9h16v3H4V9Zm1 4h14v7H5v-7Zm5.5-9c.8 0 1.5.7 1.5 1.5S11.3 7 10.5 7H8.2C8.7 5.8 9.6 5 10.5 5Zm3 0c.9 0 1.8.8 2.3 2H13.5C13.5 5.7 14.2 5 15 5ZM4 8c0-1.1.9-2 2-2h3.2C8.7 7.2 8 8.4 8 9H6c-1.1 0-2-.9-2-2Zm16 0c0 1.1-.9 2-2 2h-2c0-.6-.7-1.8-1.2-3H18c1.1 0 2 .9 2 2Z",
  shirt:
    "M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3-1.5 1.5h-3L8 4Z",
  briefcase:
    "M9 6V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1h4a1 1 0 0 1 1 1v3H4V7a1 1 0 0 1 1-1h4Zm2 0h2V5h-2v1ZM4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8Z",
  education:
    "M12 4 2 9l10 5 8-4v6h2V9L12 4Zm-6 8.2V15c0 1.7 2.7 3 6 3s6-1.3 6-3v-2.8l-6 3-6-3Z",
  plane:
    "M21 15.5 14 13l-2.2 6.2-1.6-.6L12 13 3 10.2l.7-1.6L12 11l7.2-8.5L21 3.5 15.8 12l5.2 1.8v1.7Z",
  beach:
    "M12 4a6 6 0 0 1 6 6h-2a4 4 0 0 0-4-4V4ZM5 18h14v2H5v-2Zm7-9 1.5 4.5H18L14.5 16l1.5 4.5L12 17.5 8 20.5 9.5 16 6 13.5h4.5L12 9Z",
  game:
    "M7 8h10a4 4 0 0 1 4 4v2a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-2a4 4 0 0 1 4-4Zm1.5 2.5v1.5H7v1.5h1.5V15H10v-1.5h1.5v-1.5H10V10.5H8.5ZM16 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm2.5 2.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  music:
    "M9 5v11.2A2.8 2.8 0 1 1 7.2 13H11V7h6v7.2A2.8 2.8 0 1 1 15.2 11H17V5H9Z",
  phone:
    "M7 3h4l1 4-2.2 1.3a12 12 0 0 0 5.9 5.9L17.2 12l4 1v4a2 2 0 0 1-2 2A15 15 0 0 1 5 5a2 2 0 0 1 2-2Z",
  wallet:
    "M4 7a2 2 0 0 1 2-2h12v2H6v2h13a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm13 5.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z",
  bank:
    "M3 10h18v2H3v-2Zm1 3h16v7h-2v-5H6v5H4v-7Zm8-9 9 5H3l9-5Zm-1 14h2v2h-2v-2Z",
  chart:
    "M4 19h16v2H4v-2ZM7 10h2v7H7v-7Zm4-4h2v11h-2V6Zm4 6h2v5h-2v-5Z",
  pets:
    "M7.5 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm9 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm14 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 20c-3.2 0-5.5-2-5.5-4.5S9.5 12 12 12s5.5 1 5.5 3.5S15.2 20 12 20Z",
  baby:
    "M12 4a4 4 0 0 1 4 4v1H8V8a4 4 0 0 1 4-4Zm-6 7h12a2 2 0 0 1 2 2v2a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5v-2a2 2 0 0 1 2-2Zm3.5 3a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z",
};

export function isCategoryIconKey(value: string): value is CategoryIconKey {
  return (CATEGORY_ICON_KEYS as readonly string[]).includes(value);
}

export function CategoryIcon({
  name,
  size = 22,
}: {
  name: string;
  size?: number;
}): ReactNode {
  const key = isCategoryIconKey(name) ? name : "circle";
  return (
    <svg
      className="category-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
    >
      <path fill="currentColor" d={paths[key]} />
    </svg>
  );
}
