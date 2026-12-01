import type { FastifyReply, FastifyRequest } from "fastify";
import type { ApiEnv } from "../env.js";
import { getDb } from "../db/sqlite.js";
import { hashToken, newId, randomToken } from "../security/tokenCrypto.js";

const COOKIE_NAME = "65coins_session";
const SESSION_DAYS = 30;

export type SessionUser = {
  id: string;
  email: string;
};

export async function createSession(
  env: ApiEnv,
  reply: FastifyReply,
  userId: string,
): Promise<void> {
  const db = getDb(env);
  const sessionId = newId();
  const rawToken = randomToken(32);
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400_000);

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(sessionId, userId, tokenHash, expires.toISOString(), now.toISOString());

  reply.setCookie(COOKIE_NAME, `${sessionId}.${rawToken}`, {
    path: "/",
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    expires,
  });
}

export function clearSessionCookie(env: ApiEnv, reply: FastifyReply): void {
  reply.clearCookie(COOKIE_NAME, {
    path: "/",
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
  });
}

export function readSessionUser(
  env: ApiEnv,
  request: FastifyRequest,
): SessionUser | null {
  const raw = request.cookies[COOKIE_NAME];
  if (!raw) return null;
  const [sessionId, token] = raw.split(".");
  if (!sessionId || !token) return null;

  const db = getDb(env);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.id, u.email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
    )
    .get(sessionId) as
    | { token_hash: string; expires_at: string; id: string; email: string }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE id = ?`).run(sessionId);
    return null;
  }
  if (row.token_hash !== hashToken(token)) return null;
  return { id: row.id, email: row.email };
}

export function destroySession(env: ApiEnv, request: FastifyRequest): void {
  const raw = request.cookies[COOKIE_NAME];
  if (!raw) return;
  const [sessionId] = raw.split(".");
  if (!sessionId) return;
  getDb(env).prepare(`DELETE FROM sessions WHERE id = ?`).run(sessionId);
}
