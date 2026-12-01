import type { ApiEnv } from "../env.js";
import { getDb } from "../db/sqlite.js";
import { refreshAccessToken } from "../google/oauth.js";
import { decryptSecret, encryptSecret } from "../security/tokenCrypto.js";

export async function getValidAccessToken(
  env: ApiEnv,
  userId: string,
): Promise<string> {
  if (!env.TOKEN_ENCRYPTION_KEY) {
    throw new Error("TOKEN_ENCRYPTION_KEY missing");
  }
  const db = getDb(env);
  const row = db
    .prepare(
      `SELECT refresh_token_enc, access_token_enc, access_token_expires_at
       FROM oauth_accounts WHERE user_id = ? AND provider = 'google'`,
    )
    .get(userId) as
    | {
        refresh_token_enc: string;
        access_token_enc: string | null;
        access_token_expires_at: string | null;
      }
    | undefined;

  if (!row) throw new Error("Google account not linked");

  const expiresAt = row.access_token_expires_at
    ? new Date(row.access_token_expires_at).getTime()
    : 0;
  if (row.access_token_enc && expiresAt > Date.now() + 60_000) {
    return decryptSecret(row.access_token_enc, env.TOKEN_ENCRYPTION_KEY);
  }

  const refresh = decryptSecret(row.refresh_token_enc, env.TOKEN_ENCRYPTION_KEY);
  const tokens = await refreshAccessToken(env, refresh);
  const accessEnc = encryptSecret(tokens.access_token, env.TOKEN_ENCRYPTION_KEY);
  const accessExp = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
  db.prepare(
    `UPDATE oauth_accounts
     SET access_token_enc = ?, access_token_expires_at = ?, updated_at = ?
     WHERE user_id = ? AND provider = 'google'`,
  ).run(accessEnc, accessExp, new Date().toISOString(), userId);

  return tokens.access_token;
}
