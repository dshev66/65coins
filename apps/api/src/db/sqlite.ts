import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { ApiEnv } from "../env.js";

let db: DatabaseSync | null = null;

export function getDb(env: ApiEnv): DatabaseSync {
  if (db) return db;
  const file =
    env.DATABASE_URL && env.DATABASE_URL.startsWith("file:")
      ? env.DATABASE_URL.replace(/^file:/, "")
      : resolve(process.cwd(), "data", "65coins-api.sqlite");
  mkdirSync(dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  return db;
}

export function migrate(env: ApiEnv): void {
  const database = getDb(env);
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_accounts (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      provider_sub TEXT NOT NULL,
      refresh_token_enc TEXT NOT NULL,
      access_token_enc TEXT,
      access_token_expires_at TEXT,
      scope TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (provider, provider_sub)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS oauth_accounts_user_provider_idx
      ON oauth_accounts (user_id, provider);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);

    CREATE TABLE IF NOT EXISTS backup_meta (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      drive_file_id TEXT,
      schema_version INTEGER NOT NULL DEFAULT 1,
      byte_size INTEGER,
      checksum TEXT,
      updated_at TEXT NOT NULL
    );
  `);
}
