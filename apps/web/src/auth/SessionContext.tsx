import { createPasswordVerifier, verifyPassword } from "@65coins/crypto";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  clearUnlockVerifier,
  getUnlockVerifier,
  setUnlockVerifier,
} from "../db/database";

const MIN_PIN_LENGTH = 4;

type SessionContextValue = {
  unlocked: boolean;
  hasUnlockPassword: boolean | null;
  unlock: (password: string) => Promise<boolean>;
  setupUnlockPassword: (password: string) => Promise<void>;
  changeUnlockPassword: (current: string, next: string) => Promise<boolean>;
  /** Remove unlock password after verifying the current one. */
  clearUnlockPassword: (current: string) => Promise<boolean>;
  lock: () => void;
  refreshPasswordState: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [hasUnlockPassword, setHasUnlockPassword] = useState<boolean | null>(
    null,
  );

  const refreshPasswordState = useCallback(async () => {
    const unlockVerifier = await getUnlockVerifier();
    const hasUnlock = Boolean(unlockVerifier);
    setHasUnlockPassword(hasUnlock);
    if (!hasUnlock) {
      setUnlocked(true);
    }
  }, []);

  const unlock = useCallback(async (password: string) => {
    const verifier = await getUnlockVerifier();
    if (!verifier) return false;
    const ok = await verifyPassword(verifier, password);
    if (!ok) return false;
    setUnlocked(true);
    return true;
  }, []);

  const setupUnlockPassword = useCallback(async (password: string) => {
    if (password.length < MIN_PIN_LENGTH) {
      throw new Error("Password too short");
    }
    const verifier = await createPasswordVerifier(password);
    await setUnlockVerifier(verifier);
    setHasUnlockPassword(true);
    setUnlocked(true);
  }, []);

  const changeUnlockPassword = useCallback(
    async (current: string, next: string) => {
      const verifier = await getUnlockVerifier();
      if (!verifier) return false;
      const ok = await verifyPassword(verifier, current);
      if (!ok) return false;
      if (next.length < MIN_PIN_LENGTH) return false;
      const nextVerifier = await createPasswordVerifier(next);
      await setUnlockVerifier(nextVerifier);
      return true;
    },
    [],
  );

  const clearUnlockPassword = useCallback(async (current: string) => {
    const verifier = await getUnlockVerifier();
    if (!verifier) return false;
    const ok = await verifyPassword(verifier, current);
    if (!ok) return false;
    await clearUnlockVerifier();
    setHasUnlockPassword(false);
    setUnlocked(true);
    return true;
  }, []);

  const lock = useCallback(() => {
    setUnlocked(false);
  }, []);

  const value = useMemo(
    () => ({
      unlocked,
      hasUnlockPassword,
      unlock,
      setupUnlockPassword,
      changeUnlockPassword,
      clearUnlockPassword,
      lock,
      refreshPasswordState,
    }),
    [
      unlocked,
      hasUnlockPassword,
      unlock,
      setupUnlockPassword,
      changeUnlockPassword,
      clearUnlockPassword,
      lock,
      refreshPasswordState,
    ],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside SessionProvider");
  return ctx;
}
