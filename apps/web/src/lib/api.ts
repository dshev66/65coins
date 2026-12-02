const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8787";

export type AuthMe = {
  authenticated: boolean;
  email?: string;
  googleLinked?: boolean;
  lastBackupAt?: string | null;
  lastBackupBytes?: number | null;
  message?: string;
};

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
}

export async function fetchAuthMe(): Promise<AuthMe> {
  try {
    const res = await apiFetch("/auth/me");
    if (!res.ok) return { authenticated: false };
    return (await res.json()) as AuthMe;
  } catch {
    return { authenticated: false };
  }
}

export async function fetchApiHealth(): Promise<{
  ok: boolean;
  /** null when health could not be read — caller must keep previous value */
  authConfigured: boolean | null;
}> {
  try {
    const res = await apiFetch("/health");
    if (!res.ok) return { ok: false, authConfigured: null };
    const data = (await res.json()) as {
      ok?: boolean;
      authConfigured?: boolean;
    };
    return {
      ok: Boolean(data.ok),
      authConfigured: Boolean(data.authConfigured),
    };
  } catch {
    return { ok: false, authConfigured: null };
  }
}

export function googleConnectUrl(): string {
  return `${API_BASE}/auth/google`;
}

export async function logoutApi(): Promise<void> {
  await apiFetch("/auth/logout", { method: "POST" });
}

export async function pullLatestBackup(): Promise<{
  meta: { updatedAt: string | null; byteSize: number | null };
  payload: import("@65coins/core").LedgerSnapshot;
} | null> {
  const res = await apiFetch("/backups/latest");
  if (res.status === 404) return null;
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { error?: string };
      detail = body.error ?? "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    // Legacy AES backup: treat as empty remote so push can overwrite with plaintext.
    if (
      res.status === 502 &&
      /legacy encrypted/i.test(detail)
    ) {
      return null;
    }
    throw new Error(
      detail ? `Pull failed: ${res.status} ${detail}` : `Pull failed: ${res.status}`,
    );
  }
  return (await res.json()) as {
    meta: { updatedAt: string | null; byteSize: number | null };
    payload: import("@65coins/core").LedgerSnapshot;
  };
}

export async function pushLatestBackup(
  payload: import("@65coins/core").LedgerSnapshot,
): Promise<void> {
  const res = await apiFetch("/backups/latest", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { error?: string };
      detail = body.error ?? "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(
      detail ? `Push failed: ${res.status} ${detail}` : `Push failed: ${res.status}`,
    );
  }
}

export async function fetchHealth(): Promise<{ ok: boolean; authConfigured?: boolean }> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) return { ok: false };
  return (await res.json()) as { ok: boolean; authConfigured?: boolean };
}
