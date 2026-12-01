import {
  createPasswordVerifier,
  verifyPassword,
  type EncryptedPayload,
} from "@65coins/crypto";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getUnlockVerifier, setUnlockVerifier } from "../db/database";

type SessionContextValue = {
  unlocked: boolean;
  /** In-memory only — used to encrypt cloud/local snapshots. Never persisted. */
  sessionPassword: string | null;
  hasPasswordConfigured: boolean | null;
  unlock: (password: string) => Promise<boolean>;
  setupPassword: (password: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<boolean>;
  lock: () => void;
  refreshPasswordState: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [sessionPassword, setSessionPassword] = useState<string | null>(null);
  const [hasPasswordConfigured, setHasPasswordConfigured] = useState<
    boolean | null
  >(null);

  const refreshPasswordState = useCallback(async () => {
    const verifier = await getUnlockVerifier();
    setHasPasswordConfigured(Boolean(verifier));
  }, []);

  const unlock = useCallback(async (password: string) => {
    const verifier = await getUnlockVerifier();
    if (!verifier) return false;
    const ok = await verifyPassword(verifier, password);
    if (!ok) return false;
    setSessionPassword(password);
    setUnlocked(true);
    return true;
  }, []);

  const setupPassword = useCallback(async (password: string) => {
    if (password.length < 4) {
      throw new Error("Password too short");
    }
    const verifier = await createPasswordVerifier(password);
    await setUnlockVerifier(verifier);
    setHasPasswordConfigured(true);
    setSessionPassword(password);
    setUnlocked(true);
  }, []);

  const changePassword = useCallback(
    async (current: string, next: string) => {
      const verifier = await getUnlockVerifier();
      if (!verifier) return false;
      const ok = await verifyPassword(verifier, current);
      if (!ok) return false;
      if (next.length < 4) return false;
      const nextVerifier = await createPasswordVerifier(next);
      await setUnlockVerifier(nextVerifier);
      setSessionPassword(next);
      return true;
    },
    [],
  );

  const lock = useCallback(() => {
    setSessionPassword(null);
    setUnlocked(false);
  }, []);

  const value = useMemo(
    () => ({
      unlocked,
      sessionPassword,
      hasPasswordConfigured,
      unlock,
      setupPassword,
      changePassword,
      lock,
      refreshPasswordState,
    }),
    [
      unlocked,
      sessionPassword,
      hasPasswordConfigured,
      unlock,
      setupPassword,
      changePassword,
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

export type { EncryptedPayload };
