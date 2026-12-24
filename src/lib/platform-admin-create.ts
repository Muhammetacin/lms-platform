import { randomBytes } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { hashPassword } from "./auth-core.ts";
import { parseResetEmail } from "./password-reset-core.ts";

export type CreatePlatformAdminResult = "created" | "already_configured" | "other_admin_exists" | "account_exists" | "invalid_email" | "invalid_name";

/**
 * First account in an empty database (production). It gets a random password that is never shown:
 * the administrator chooses their own through "Wachtwoord vergeten?", so no password or link ends up in a log.
 */
export async function createPlatformAdmin(db: PrismaClient, input: { email?: string; name?: string }): Promise<CreatePlatformAdminResult> {
  const email = parseResetEmail({ email: input.email });
  if (!email) return "invalid_email";
  const name = input.name?.trim() ?? "";
  if (!name || [...name].length > 120 || /[\p{Cc}\p{Cs}]/u.test(name)) return "invalid_name";
  const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));

  return db.$transaction(async (tx) => {
    const admin = await tx.user.findFirst({ where: { platformAdmin: true }, select: { email: true } });
    if (admin) return admin.email.toLowerCase() === email ? "already_configured" : "other_admin_exists";
    if (await tx.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } })) return "account_exists";
    await tx.user.create({ data: { email, name, platformAdmin: true, passwordCredential: { create: { passwordHash } } } });
    return "created";
  }, { isolationLevel: "Serializable" });
}
