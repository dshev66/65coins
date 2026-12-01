const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

const PBKDF2_ITERATIONS = 310_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface EncryptedPayload {
  v: 1;
  alg: "AES-GCM";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function asBufferSource(bytes: Uint8Array): BufferSource {
  return bytes as BufferSource;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: asBufferSource(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

/** Encrypt arbitrary UTF-8 plaintext with a user password (client-side). */
export async function encryptWithPassword(
  plaintext: string,
  password: string,
): Promise<EncryptedPayload> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(password, salt, ["encrypt"]);

  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asBufferSource(iv) },
    key,
    TEXT_ENCODER.encode(plaintext),
  );

  return {
    v: 1,
    alg: "AES-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptWithPassword(
  payload: EncryptedPayload,
  password: string,
): Promise<string> {
  if (payload.v !== 1 || payload.alg !== "AES-GCM") {
    throw new Error("Unsupported encrypted payload");
  }

  const salt = fromBase64(payload.salt);
  const iv = fromBase64(payload.iv);
  const key = await deriveAesKey(password, salt, ["decrypt"]);

  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: asBufferSource(iv) },
    key,
    asBufferSource(fromBase64(payload.ciphertext)),
  );

  return TEXT_DECODER.decode(plainBuf);
}

/** Store a verifier locally — never send the password to the server. */
export async function createPasswordVerifier(
  password: string,
): Promise<EncryptedPayload> {
  return encryptWithPassword("65coins-unlock-ok", password);
}

export async function verifyPassword(
  verifier: EncryptedPayload,
  password: string,
): Promise<boolean> {
  try {
    const plain = await decryptWithPassword(verifier, password);
    return plain === "65coins-unlock-ok";
  } catch {
    return false;
  }
}
