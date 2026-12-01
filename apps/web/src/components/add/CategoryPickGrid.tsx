import type { Category } from "@65coins/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CategoryIcon } from "../categories/categoryIcons";
import { moveCategory } from "../../lib/categoryOrder";

const DRAG_THRESHOLD_PX = 10;
const SCROLL_EDGE_PX = 28;

type Session = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
};

type Props = {
  categories: Category[];
  onSelect: (category: Category) => void;
  onReorder: (ordered: Category[]) => Promise<void> | void;
};

function sameIdSet(a: Category[], b: Category[]): boolean {
  if (a.length !== b.length) return false;
  const ids = new Set(a.map((c) => c.id));
  return b.every((c) => ids.has(c.id));
}

function CategoryFace({ category }: { category: Category }) {
  return (
    <>
      <span
        className="category-grid__icon category-grid__icon--with-glyph"
        style={{ background: category.color }}
      >
        <CategoryIcon name={category.icon} size={28} />
      </span>
      <span className="category-grid__name">{category.name}</span>
    </>
  );
}

export function CategoryPickGrid({ categories, onSelect, onReorder }: Props) {
  const [order, setOrder] = useState(categories);
  const [dragId, setDragId] = useState<string | null>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const orderRef = useRef(categories);
  const categoriesRef = useRef(categories);
  const sessionRef = useRef<Session | null>(null);
  const baseRef = useRef(categories);
  const pointRef = useRef({ x: 0, y: 0 });
  const targetRef = useRef<number | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const inflight = useRef(0);
  const tailRef = useRef<Promise<void>>(Promise.resolve());
  const moveListener = useRef<(event: PointerEvent) => void>(() => {});
  const upListener = useRef<(event: PointerEvent) => void>(() => {});
  const pointerMove = useRef((event: PointerEvent) => {
    moveListener.current(event);
  });
  const pointerUp = useRef((event: PointerEvent) => {
    upListener.current(event);
  });

  categoriesRef.current = categories;

  function adopt(next: Category[]) {
    const prev = orderRef.current;
    if (
      prev.length === next.length &&
      prev.every((category, index) => category.id === next[index]?.id)
    ) {
      return;
    }
    orderRef.current = next;
    setOrder(next);
  }

  useEffect(() => {
    const move = pointerMove.current;
    const up = pointerUp.current;
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  useEffect(() => {
    if (sessionRef.current || inflight.current > 0) return;
    adopt(categories);
  }, [categories]);

  function placeGhost(x: number, y: number) {
    const session = sessionRef.current;
    const ghost = ghostRef.current;
    if (!session?.active || !ghost) return;
    ghost.style.transform = `translate(${x - session.offsetX}px, ${y - session.offsetY}px) scale(1.04)`;
  }

  /** Slot under the pointer, measured from the grid box so it does not follow moving cards. */
  function slotAt(x: number, y: number): number | null {
    const grid = gridRef.current;
    const count = orderRef.current.length;
    if (!grid || count === 0) return null;
    const rect = grid.getBoundingClientRect();
    const styles = getComputedStyle(grid);
    const padLeft = Number.parseFloat(styles.paddingLeft) || 0;
    const padRight = Number.parseFloat(styles.paddingRight) || 0;
    const padTop = Number.parseFloat(styles.paddingTop) || 0;
    const padBottom = Number.parseFloat(styles.paddingBottom) || 0;
    const innerLeft = rect.left + padLeft;
    const innerTop = rect.top + padTop;
    const innerWidth = rect.width - padLeft - padRight;
    const innerHeight = rect.height - padTop - padBottom;
    if (innerWidth <= 0 || innerHeight <= 0) return null;
    if (
      x < innerLeft ||
      y < innerTop ||
      x > innerLeft + innerWidth ||
      y > innerTop + innerHeight
    ) {
      return null;
    }
    const cols = Math.max(
      1,
      styles.gridTemplateColumns.split(" ").filter(Boolean).length,
    );
    const rows = Math.ceil(count / cols);
    const colGap = Number.parseFloat(styles.columnGap) || 0;
    const rowGap = Number.parseFloat(styles.rowGap) || 0;
    const col = Math.min(
      cols - 1,
      Math.max(0, Math.floor((x - innerLeft) / ((innerWidth + colGap) / cols))),
    );
    const row = Math.min(
      rows - 1,
      Math.max(0, Math.floor((y - innerTop) / ((innerHeight + rowGap) / rows))),
    );
    return Math.min(count - 1, row * cols + col);
  }

  function rememberTarget(index: number | null) {
    if (index === targetRef.current) return;
    targetRef.current = index;
    setTargetIndex(index);
  }

  function scrollSheet(y: number) {
    const sheet = gridRef.current?.closest(".sheet");
    if (!(sheet instanceof HTMLElement)) return;
    const max = sheet.scrollHeight - sheet.clientHeight;
    if (max <= 0) return;
    const rect = sheet.getBoundingClientRect();
    if (y < rect.top + SCROLL_EDGE_PX && sheet.scrollTop > 0) {
      sheet.scrollTop = Math.max(0, sheet.scrollTop - 8);
    } else if (y > rect.bottom - SCROLL_EDGE_PX && sheet.scrollTop < max) {
      sheet.scrollTop = Math.min(max, sheet.scrollTop + 8);
    }
  }

  useLayoutEffect(() => {
    if (!dragId) return;
    placeGhost(pointRef.current.x, pointRef.current.y);
  }, [dragId]);

  function syncAfterSave(saved: Category[]) {
    const latest = categoriesRef.current;
    if (!sameIdSet(latest, saved)) {
      adopt(latest);
      return;
    }
    const savedOrder = saved.every((c, i) => c.id === orderRef.current[i]?.id);
    if (!savedOrder) return;
    const propsMatch = latest.every((c, i) => c.id === saved[i]?.id);
    if (propsMatch) adopt(latest);
  }

  function commit(next: Category[], base: Category[]) {
    inflight.current += 1;
    tailRef.current = tailRef.current
      .catch(() => undefined)
      .then(async () => {
        try {
          await onReorder(next);
        } catch {
          const current = orderRef.current.map((c) => c.id).join("\0");
          const failed = next.map((c) => c.id).join("\0");
          if (current === failed) adopt(base);
        } finally {
          inflight.current -= 1;
          if (inflight.current === 0) syncAfterSave(next);
        }
      });
  }

  function detachPointer() {
    window.removeEventListener("pointermove", pointerMove.current);
    window.removeEventListener("pointerup", pointerUp.current);
    window.removeEventListener("pointercancel", pointerUp.current);
  }

  moveListener.current = (event: PointerEvent) => {
    const session = sessionRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    pointRef.current = { x: event.clientX, y: event.clientY };
    if (!session.active) {
      const distance = Math.hypot(
        event.clientX - session.startX,
        event.clientY - session.startY,
      );
      if (distance < DRAG_THRESHOLD_PX) return;
      session.active = true;
      setDragId(session.id);
    }
    // Do not reorder the DOM here. Moving a card toward the cursor makes the
    // browser emit another pointermove immediately, and right/down drags lock.
    placeGhost(event.clientX, event.clientY);
    scrollSheet(event.clientY);
    rememberTarget(slotAt(event.clientX, event.clientY));
  };

  upListener.current = (event: PointerEvent) => {
    const session = sessionRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    detachPointer();
    const wasActive = session.active;
    const to = targetRef.current;
    sessionRef.current = null;
    rememberTarget(null);
    setDragId(null);
    if (!wasActive) return;
    suppressClick.current = true;
    const base = baseRef.current;
    const from = base.findIndex((category) => category.id === session.id);
    if (from < 0 || to == null || to === from) return;
    const next = moveCategory(base, from, to);
    adopt(next);
    commit(next, base);
  };

  function onPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    category: Category,
  ) {
    if (event.button !== 0) return;
    suppressClick.current = false;
    detachPointer();
    const rect = event.currentTarget.getBoundingClientRect();
    const from = orderRef.current.findIndex((item) => item.id === category.id);
    sessionRef.current = {
      id: category.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    pointRef.current = { x: event.clientX, y: event.clientY };
    baseRef.current = orderRef.current;
    rememberTarget(from === -1 ? null : from);
    window.addEventListener("pointermove", pointerMove.current);
    window.addEventListener("pointerup", pointerUp.current);
    window.addEventListener("pointercancel", pointerUp.current);
  }

  const dragged = dragId
    ? order.find((category) => category.id === dragId)
    : undefined;
  const session = sessionRef.current;

  return (
    <>
      <div
        ref={gridRef}
        className={
          dragId
            ? "category-grid category-grid--reorder category-grid--dragging"
            : "category-grid category-grid--reorder"
        }
      >
        {order.map((category, index) => (
          <button
            key={category.id}
            type="button"
            data-cat-id={category.id}
            className={[
              "category-grid__item",
              category.id === dragId ? "category-grid__item--lifted" : "",
              dragId && index === targetIndex && category.id !== dragId
                ? "category-grid__item--target"
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onPointerDown={(event) => onPointerDown(event, category)}
            onContextMenu={(event) => event.preventDefault()}
            onClick={() => {
              if (suppressClick.current) {
                suppressClick.current = false;
                return;
              }
              onSelect(category);
            }}
          >
            <CategoryFace category={category} />
          </button>
        ))}
      </div>
      {dragged && session?.active
        ? createPortal(
            <div
              ref={ghostRef}
              className="category-grid__ghost"
              style={{ width: session.width, height: session.height }}
              aria-hidden
            >
              <CategoryFace category={dragged} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
