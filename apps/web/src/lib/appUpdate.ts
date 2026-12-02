import { useCallback, useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";

type Listener = () => void;

let needRefresh = false;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return needRefresh;
}

/** Call once from main.tsx at boot. */
export function bootAppUpdate(): void {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefresh = true;
      emit();
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const check = () => {
        void registration.update();
      };
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
      window.addEventListener("focus", check);
    },
  });
}

export function useAppUpdate(): {
  needRefresh: boolean;
  applyUpdate: () => void;
} {
  const refresh = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const applyUpdate = useCallback(() => {
    void updateSW?.(true);
  }, []);
  return { needRefresh: refresh, applyUpdate };
}
