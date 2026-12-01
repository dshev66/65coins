import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type MonthCursor = {
  year: number;
  month: number; // 0–11
};

type MonthCursorContextValue = {
  cursor: MonthCursor;
  setCursor: (next: MonthCursor) => void;
  shiftMonth: (delta: number) => void;
};

const MonthCursorContext = createContext<MonthCursorContextValue | null>(null);

function initialCursor(): MonthCursor {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

export function MonthCursorProvider({ children }: { children: ReactNode }) {
  const [cursor, setCursor] = useState<MonthCursor>(initialCursor);

  const value = useMemo<MonthCursorContextValue>(
    () => ({
      cursor,
      setCursor,
      shiftMonth(delta) {
        const d = new Date(cursor.year, cursor.month + delta, 1);
        setCursor({ year: d.getFullYear(), month: d.getMonth() });
      },
    }),
    [cursor],
  );

  return (
    <MonthCursorContext.Provider value={value}>
      {children}
    </MonthCursorContext.Provider>
  );
}

export function useMonthCursor(): MonthCursorContextValue {
  const ctx = useContext(MonthCursorContext);
  if (!ctx) {
    throw new Error("useMonthCursor must be used within MonthCursorProvider");
  }
  return ctx;
}
