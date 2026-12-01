const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const BACKUP_NAME = "65coins-ledger.enc.json";

export async function findBackupFileId(accessToken: string): Promise<string | null> {
  const url = new URL(DRIVE_FILES);
  url.searchParams.set("spaces", "appDataFolder");
  url.searchParams.set("q", `name = '${BACKUP_NAME}' and trashed = false`);
  url.searchParams.set("fields", "files(id,name,modifiedTime)");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive list failed: ${res.status}`);
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

export async function uploadBackup(
  accessToken: string,
  ciphertextJson: string,
  existingFileId: string | null,
): Promise<{ fileId: string; size: number }> {
  const metadata = {
    name: BACKUP_NAME,
    parents: existingFileId ? undefined : ["appDataFolder"],
  };
  const boundary = "65coins_boundary";
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${ciphertextJson}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `${DRIVE_UPLOAD}/${existingFileId}?uploadType=multipart`
    : `${DRIVE_UPLOAD}?uploadType=multipart`;

  const res = await fetch(url, {
    method: existingFileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Drive upload failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { id: string };
  return { fileId: data.id, size: Buffer.byteLength(ciphertextJson, "utf8") };
}

export async function downloadBackup(
  accessToken: string,
  fileId: string,
): Promise<string> {
  const url = new URL(`${DRIVE_FILES}/${fileId}`);
  url.searchParams.set("alt", "media");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive download failed: ${res.status}`);
  return res.text();
}
