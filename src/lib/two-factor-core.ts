import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/** LMS-189 (#268): time-based codes (RFC 6238, SHA-1, 6 digits, 30 seconds), as every authenticator app makes them. */
const STEP_SECONDS = 30;
const DIGITS = 6;
const SECRET_BYTES = 20;
const RECOVERY_CODES = 8;
/** v2.0.38: a remembered device skips the code for this long, counted from the code and never extended. */
export const TRUSTED_DEVICE_SECONDS = 7 * 24 * 60 * 60;
const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += base32Alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return bits > 0 ? output + base32Alphabet[(value << (5 - bits)) & 31] : output;
}

export function createTwoFactorSecret(): Buffer {
  return randomBytes(SECRET_BYTES);
}

export function totpStep(now: Date): number {
  return Math.floor(now.getTime() / 1000 / STEP_SECONDS);
}

export function totpCode(secret: Uint8Array, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const offset = digest[digest.length - 1]! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS).padStart(DIGITS, "0");
}

/** The step the code belongs to (one step early or late is allowed for a phone clock that is off), or null. */
export function matchTotp(secret: Uint8Array, code: string, now: Date): number | null {
  const current = totpStep(now);
  let match: number | null = null;
  for (const step of [current - 1, current, current + 1]) {
    if (timingSafeEqual(Buffer.from(totpCode(secret, step)), Buffer.from(code))) match = step;
  }
  return match;
}

export type TwoFactorCode = { kind: "totp"; code: string } | { kind: "recovery"; hash: string };

/** Accepts "123 456" and a recovery code such as "ABCDE-FGHIJ"; anything else is null. */
export function parseTwoFactorCode(value: unknown): TwoFactorCode | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const clean = value.replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{6}$/.test(clean)) return { kind: "totp", code: clean };
  if (/^[A-Z2-7]{10}$/.test(clean)) return { kind: "recovery", hash: hashRecoveryCode(clean) };
  return null;
}

function hashRecoveryCode(clean: string) {
  return createHash("sha256").update(clean, "utf8").digest("hex");
}

/** Shown once; only the hashes are stored. 50 random bits each. */
export function createRecoveryCodes(): { codes: string[]; hashes: string[] } {
  const raw = Array.from({ length: RECOVERY_CODES }, () => base32Encode(randomBytes(7)).slice(0, 10));
  return { codes: raw.map((code) => `${code.slice(0, 5)}-${code.slice(5)}`), hashes: raw.map(hashRecoveryCode) };
}

export function otpauthUri(secret: Uint8Array, email: string): string {
  const label = `Kademe:${email}`;
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${base32Encode(secret)}&issuer=Kademe&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

/** The secret is stored encrypted, so a copy of the database alone cannot make codes. */
export function twoFactorKey(config: { production: boolean; secret?: string }): Buffer {
  if (config.production && (!config.secret || Buffer.byteLength(config.secret) < 32)) throw new Error("Two-factor encryption is not configured.");
  return Buffer.from(hkdfSync("sha256", config.secret || "development-only", "", "kademe-two-factor", 32));
}

export function encryptTwoFactorSecret(secret: Uint8Array, key: Buffer, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((part) => typeof part === "string" ? part : part.toString("base64url")).join(".");
}

/** Throws when the key changed or the row was moved to another user. */
export function decryptTwoFactorSecret(stored: string, key: Buffer, userId: string): Buffer {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Two-factor secret is not readable.");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 }).setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]);
}

/** v2.0.38: the platform administrator decides per school; without a choice it is on in production and off elsewhere, such as staging. */
export function isTwoFactorRequiredForSchool(choice: boolean | null, production: boolean): boolean {
  return choice ?? production;
}
