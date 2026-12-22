import type { PrismaClient } from "../generated/prisma/client.ts";
import {
  createRecoveryCodes, createTwoFactorSecret, decryptTwoFactorSecret, encryptTwoFactorSecret, matchTotp, parseTwoFactorCode,
} from "./two-factor-core.ts";

export type SecondFactorResult = "not_required" | "required" | "invalid" | "ok";

/** LMS-189 (#268). Every code works once: a time code by remembering its step, a recovery code by removing it. */
export function createTwoFactorStore(db: PrismaClient, key: () => Buffer) {
  async function check(row: { userId: string; secret: string; lastUsedStep: number | null }, value: unknown, now: Date) {
    const code = parseTwoFactorCode(value);
    if (!code) return false;
    if (code.kind === "recovery") {
      const used = await db.$executeRaw`
        UPDATE "TwoFactorCredential" SET "recoveryCodeHashes" = array_remove("recoveryCodeHashes", ${code.hash}), "updatedAt" = now()
        WHERE "userId" = ${row.userId}::uuid AND "enabledAt" IS NOT NULL AND ${code.hash} = ANY("recoveryCodeHashes")`;
      return used === 1;
    }
    const step = matchTotp(decryptTwoFactorSecret(row.secret, key(), row.userId), code.code, now);
    if (step === null) return false;
    const used = await db.twoFactorCredential.updateMany({
      where: { userId: row.userId, secret: row.secret, OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }] },
      data: { lastUsedStep: step },
    });
    return used.count === 1;
  }

  return {
    async status(userId: string) {
      const row = await db.twoFactorCredential.findUnique({ where: { userId }, select: { enabledAt: true, recoveryCodeHashes: true } });
      return { enabledAt: row?.enabledAt ?? null, recoveryCodesLeft: row?.enabledAt ? row.recoveryCodeHashes.length : 0 };
    },

    async verify(userId: string, code: unknown, now = new Date()): Promise<SecondFactorResult> {
      const row = await db.twoFactorCredential.findUnique({ where: { userId }, select: { userId: true, secret: true, enabledAt: true, lastUsedStep: true } });
      if (!row?.enabledAt) return "not_required";
      if (code === undefined || code === null || code === "") return "required";
      return await check(row, code, now) ? "ok" : "invalid";
    },

    /** A new secret that does nothing until the first code confirms it; null when the second step is already on. */
    async start(userId: string) {
      const secret = createTwoFactorSecret();
      const encrypted = encryptTwoFactorSecret(secret, key(), userId);
      const data = { secret: encrypted, lastUsedStep: null, recoveryCodeHashes: [] };
      return db.$transaction(async (transaction) => {
        const changed = await transaction.twoFactorCredential.updateMany({ where: { userId, enabledAt: null }, data });
        if (changed.count === 1) return secret;
        if (await transaction.twoFactorCredential.findUnique({ where: { userId }, select: { userId: true } })) return null;
        await transaction.twoFactorCredential.create({ data: { userId, ...data } });
        return secret;
      });
    },

    /** Turns the second step on, signs out every other device and returns the recovery codes (shown once). */
    async confirm(userId: string, code: unknown, currentSessionHash: string, now = new Date()): Promise<string[] | null> {
      const row = await db.twoFactorCredential.findUnique({ where: { userId }, select: { userId: true, secret: true, enabledAt: true, lastUsedStep: true } });
      if (!row || row.enabledAt || parseTwoFactorCode(code)?.kind !== "totp" || !await check(row, code, now)) return null;
      const { codes, hashes } = createRecoveryCodes();
      return db.$transaction(async (transaction) => {
        const enabled = await transaction.twoFactorCredential.updateMany({
          where: { userId, enabledAt: null, secret: row.secret }, data: { enabledAt: now, recoveryCodeHashes: hashes },
        });
        if (enabled.count !== 1) return null;
        await transaction.session.deleteMany({ where: { userId, tokenHash: { not: currentSessionHash } } });
        return codes;
      });
    },

    async disable(userId: string) {
      await db.twoFactorCredential.deleteMany({ where: { userId } });
    },
  };
}

export type TwoFactorStore = ReturnType<typeof createTwoFactorStore>;
