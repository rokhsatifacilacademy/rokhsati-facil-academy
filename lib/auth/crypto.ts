import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const VERSION = "v1";

function getEncryptionSecret(): string | null {
  const authSecret = process.env.AUTH_SECRET?.trim();
  if (authSecret) {
    return authSecret;
  }

  // Keep the minimal Supabase setup working when AUTH_SECRET is not set. The
  // service-role key never leaves the server, so it is a safe fallback source
  // of key material, but AUTH_SECRET is recommended and lets the key rotate
  // independently from Supabase credentials.
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY?.trim();
  return supabaseSecret || null;
}

function getKey(): Buffer {
  const secret = getEncryptionSecret();

  if (!secret) {
    throw new Error(
      "AUTH_SECRET (or SUPABASE_SECRET_KEY) is required to encrypt server-side Supabase sessions.",
    );
  }

  return createHash("sha256").update(secret, "utf8").digest();
}

export function isTokenEncryptionConfigured() {
  return getEncryptionSecret() !== null;
}

/** Encrypts a token for storage in the server-side Supabase session store. */
export function encryptAuthToken(token: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

/** Returns null for malformed, tampered, or undecryptable values. */
export function decryptAuthToken(value: string): string | null {
  try {
    const [version, ivPart, tagPart, ciphertextPart] = value.split(".");

    if (version !== VERSION || !ivPart || !tagPart || !ciphertextPart) {
      return null;
    }

    const iv = Buffer.from(ivPart, "base64url");
    const tag = Buffer.from(tagPart, "base64url");
    const ciphertext = Buffer.from(ciphertextPart, "base64url");

    if (iv.length !== IV_BYTES || tag.length !== 16 || ciphertext.length === 0) {
      return null;
    }

    const decipher = createDecipheriv(ALGORITHM, getKey(), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    return plaintext.toString("utf8");
  } catch {
    return null;
  }
}
