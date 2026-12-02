import type { FastifyInstance } from "fastify";
import type { ApiEnv } from "../env.js";
import { assertAuthConfigured } from "../env.js";
import { getDb } from "../db/sqlite.js";
import {
  clearSessionCookie,
  createSession,
  destroySession,
  readSessionUser,
} from "../auth/session.js";
import {
  exchangeCode,
  fetchGoogleUser,
  googleAuthUrl,
} from "../google/oauth.js";
import { encryptSecret, newId, randomToken } from "../security/tokenCrypto.js";

const oauthStates = new Map<string, number>();

function pruneStates() {
  const now = Date.now();
  for (const [k, exp] of oauthStates) {
    if (exp < now) oauthStates.delete(k);
  }
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  env: ApiEnv,
): Promise<void> {
  app.get("/auth/me", async (request) => {
    const user = readSessionUser(env, request);
    if (!user) return { authenticated: false };
    const db = getDb(env);
    const linked = db
      .prepare(
        `SELECT 1 as ok FROM oauth_accounts WHERE user_id = ? AND provider = 'google'`,
      )
      .get(user.id);
    const meta = db
      .prepare(`SELECT updated_at, byte_size FROM backup_meta WHERE user_id = ?`)
      .get(user.id) as { updated_at: string; byte_size: number | null } | undefined;
    return {
      authenticated: true,
      email: user.email,
      googleLinked: Boolean(linked),
      lastBackupAt: meta?.updated_at ?? null,
      lastBackupBytes: meta?.byte_size ?? null,
    };
  });

  app.get("/auth/google", async (request, reply) => {
    try {
      assertAuthConfigured(env);
    } catch {
      return reply.redirect(`${env.PUBLIC_WEB_URL}/settings?google=notconfigured`);
    }
    pruneStates();
    const state = randomToken(24);
    oauthStates.set(state, Date.now() + 10 * 60_000);
    return reply.redirect(googleAuthUrl(env, state));
  });

  app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
    "/auth/google/callback",
    async (request, reply) => {
      assertAuthConfigured(env);
      if (request.query.error) {
        return reply.redirect(`${env.PUBLIC_WEB_URL}/settings?google=error`);
      }
      const { code, state } = request.query;
      if (!code || !state || !oauthStates.has(state)) {
        return reply.code(400).send({ error: "Invalid OAuth state" });
      }
      oauthStates.delete(state);

      const tokens = await exchangeCode(env, code);
      if (!tokens.refresh_token) {
        return reply.redirect(`${env.PUBLIC_WEB_URL}/settings?google=norefresh`);
      }
      const profile = await fetchGoogleUser(tokens.access_token);
      const db = getDb(env);
      const now = new Date().toISOString();
      const key = env.TOKEN_ENCRYPTION_KEY!;

      let user = db
        .prepare(`SELECT id, email FROM users WHERE email = ?`)
        .get(profile.email) as { id: string; email: string } | undefined;

      if (!user) {
        const id = newId();
        db.prepare(`INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)`).run(
          id,
          profile.email,
          now,
        );
        user = { id, email: profile.email };
      }

      const refreshEnc = encryptSecret(tokens.refresh_token, key);
      const accessEnc = encryptSecret(tokens.access_token, key);
      const accessExp = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

      db.prepare(
        `INSERT INTO oauth_accounts (
          user_id, provider, provider_sub, refresh_token_enc, access_token_enc,
          access_token_expires_at, scope, updated_at
        ) VALUES (?, 'google', ?, ?, ?, ?, ?, ?)
        ON CONFLICT(provider, provider_sub) DO UPDATE SET
          user_id = excluded.user_id,
          refresh_token_enc = excluded.refresh_token_enc,
          access_token_enc = excluded.access_token_enc,
          access_token_expires_at = excluded.access_token_expires_at,
          scope = excluded.scope,
          updated_at = excluded.updated_at`,
      ).run(
        user.id,
        profile.sub,
        refreshEnc,
        accessEnc,
        accessExp,
        tokens.scope,
        now,
      );

      await createSession(env, reply, user.id);
      return reply.redirect(`${env.PUBLIC_WEB_URL}/settings?google=connected`);
    },
  );

  app.post("/auth/logout", async (request, reply) => {
    destroySession(env, request);
    clearSessionCookie(env, reply);
    return { ok: true };
  });
}
