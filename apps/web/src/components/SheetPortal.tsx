import { type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Renders overlays on document.body so bottom-nav cannot cover them. */
export function SheetPortal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}
