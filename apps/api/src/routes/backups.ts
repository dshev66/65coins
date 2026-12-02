import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getValidAccessToken } from "../auth/googleTokens.js";
import { readSessionUser } from "../auth/session.js";
import { getDb } from "../db/sqlite.js";
import type { ApiEnv } from "../env.js";
import { assertAuthConfigured } from "../env.js";
import {
  downloadBackup,
  findBackupFileId,
  uploadBackup,
} from "../google/drive.js";

/** Plaintext LedgerSnapshot — backups are not encrypted. */
const payloadSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  app: z.literal("65coins"),
  accounts: z.array(z.unknown()),
  categories: z.array(z.unknown()),
  transactions: z.array(z.unknown()),
  recurrences: z.array(z.unknown()),
  settings: z.record(z.string(), z.unknown()),
});

function looksLikeLegacyEncrypted(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return v.alg === "AES-GCM" && typeof v.ciphertext === "string";
}

export async function registerBackupRoutes(
  app: FastifyInstance,
  env: ApiEnv,
): Promise<void> {
  app.get("/backups/latest", async (request, reply) => {
    assertAuthConfigured(env);
    const user = readSessionUser(env, request);
    if (!user) return reply.code(401).send({ error: "Unauthorized" });

    const accessToken = await getValidAccessToken(env, user.id);
    const db = getDb(env);
    const meta = db
      .prepare(`SELECT drive_file_id, updated_at, byte_size, checksum FROM backup_meta WHERE user_id = ?`)
      .get(user.id) as
      | {
          drive_file_id: string | null;
          updated_at: string;
          byte_size: number | null;
          checksum: string | null;
        }
      | undefined;

    let fileId = meta?.drive_file_id ?? null;
    if (!fileId) {
      fileId = await findBackupFileId(accessToken);
    }
    if (!fileId) {
      return reply.code(404).send({ error: "No backup" });
    }

    const raw = await downloadBackup(accessToken, fileId);
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return reply.code(502).send({ error: "Corrupt backup payload" });
    }

    if (looksLikeLegacyEncrypted(payload)) {
      // Client treats this as "no usable remote" and overwrites with plaintext on push.
      return reply.code(502).send({
        error: "Legacy encrypted backup is no longer supported. Push a new plaintext backup from the app.",
      });
    }

    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) {
      return reply.code(502).send({ error: "Invalid backup schema" });
    }

    return {
      meta: {
        updatedAt: meta?.updated_at ?? null,
        byteSize: meta?.byte_size ?? Buffer.byteLength(raw),
        checksum: meta?.checksum ?? null,
        driveFileId: fileId,
      },
      payload: parsed.data,
    };
  });

  app.put("/backups/latest", async (request, reply) => {
    assertAuthConfigured(env);
    const user = readSessionUser(env, request);
    if (!user) return reply.code(401).send({ error: "Unauthorized" });

    const parsed = payloadSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid ledger snapshot" });
    }

    const accessToken = await getValidAccessToken(env, user.id);
    const db = getDb(env);
    const existing = db
      .prepare(`SELECT drive_file_id FROM backup_meta WHERE user_id = ?`)
      .get(user.id) as { drive_file_id: string | null } | undefined;

    let fileId = existing?.drive_file_id ?? null;
    if (!fileId) {
      fileId = await findBackupFileId(accessToken);
    }

    const json = JSON.stringify(parsed.data);
    const uploaded = await uploadBackup(accessToken, json, fileId);
    const checksum = createHash("sha256").update(json).digest("hex");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO backup_meta (user_id, drive_file_id, schema_version, byte_size, checksum, updated_at)
       VALUES (?, ?, 1, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         drive_file_id = excluded.drive_file_id,
         byte_size = excluded.byte_size,
         checksum = excluded.checksum,
         updated_at = excluded.updated_at`,
    ).run(user.id, uploaded.fileId, uploaded.size, checksum, now);

    return {
      ok: true,
      meta: {
        updatedAt: now,
        byteSize: uploaded.size,
        checksum,
        driveFileId: uploaded.fileId,
      },
    };
  });
}
