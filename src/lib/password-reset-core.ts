import { createHash, randomBytes } from "node:crypto";
import { hashPassword, isPasswordValid } from "./auth-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * LMS-152 (#162): password reset. A link works once, for one hour; a newer link invalidates the older
 * ones; a finished reset signs the user out everywhere. The request screen always answers the same,
 * so nobody can find out which addresses exist.
 */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export type ResetStatus = "valid" | "invalid" | "expired" | "used";

export type ResetTarget = { userId: string; email: string };

export interface PasswordResetStore {
  /** A user who may reset: has a password and an active membership in an active school, or is the platformbeheerder. */
  findTargetByEmail(email: string): Promise<ResetTarget | null>;
  /** The same, for a membership of this school that the actor may manage. */
  findTargetByMembership(organizationId: string, membershipId: string, actorRole: string): Promise<ResetTarget | "not_found" | "forbidden" | "unavailable">;
  /** Invalidate older open links for the user and store the new one. */
  createToken(userId: string, tokenHash: string, expiresAt: Date, now: Date): Promise<void>;
  removeToken(tokenHash: string): Promise<void>;
  findToken(tokenHash: string): Promise<{ expiresAt: Date; consumedAt: Date | null } | null>;
  /** Atomically: consume the link, set the password, end all sessions, write the audit events. */
  complete(tokenHash: string, passwordHash: string, now: Date): Promise<ResetStatus>;
  recordSent(organizationId: string, actorUserId: string, membershipId: string): Promise<void>;
}

export interface PasswordResetDelivery {
  readonly available: boolean;
  send(email: string, resetUrl: string): Promise<void>;
}

export function createResetToken() {
  return randomBytes(32).toString("base64url");
}

export function hashResetToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isResetToken(value: unknown): value is string {
  return typeof value === "string" && tokenPattern.test(value);
}

export function resetStatus(token: { expiresAt: Date; consumedAt: Date | null } | null, now: Date): ResetStatus {
  if (!token) return "invalid";
  if (token.consumedAt) return "used";
  if (token.expiresAt.getTime() <= now.getTime()) return "expired";
  return "valid";
}

/** The reset page on our own origin; only https, or http on this machine. */
export function resetPageUrl(appUrl: string | undefined): URL | null {
  if (!appUrl) return null;
  try {
    const configured = new URL(appUrl);
    const localHttp = configured.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(configured.hostname);
    if (configured.protocol !== "https:" && !localHttp) return null;
    return new URL("/auth/reset-password", configured.origin);
  } catch {
    return null;
  }
}

export type SendResult = "sent" | "unavailable" | "delivery_failed";

/** Create a link for the target and mail it. A failed mail removes the link again. */
export async function sendResetLink(
  target: ResetTarget, store: PasswordResetStore, delivery: PasswordResetDelivery, appUrl: string | undefined, now = new Date(),
): Promise<SendResult> {
  const page = resetPageUrl(appUrl);
  if (!page || !delivery.available) return "unavailable";
  const token = createResetToken();
  const tokenHash = hashResetToken(token);
  await store.createToken(target.userId, tokenHash, new Date(now.getTime() + PASSWORD_RESET_TTL_MS), now);
  page.hash = new URLSearchParams({ token }).toString();
  try {
    await delivery.send(target.email, page.toString());
    return "sent";
  } catch {
    await store.removeToken(tokenHash).catch((error) => logFailure("Password reset cleanup failed.", error));
    return "delivery_failed";
  }
}

export function parseResetEmail(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 1 || typeof input.email !== "string") return null;
  const email = input.email.trim().toLowerCase();
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function parseResetToken(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  return Object.keys(input).length === 1 && isResetToken(input.token) ? input.token : null;
}

export function parseResetCompletion(value: unknown): { token: string; password: string; confirmPassword: string } | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 3 || !isResetToken(input.token)
      || typeof input.password !== "string" || typeof input.confirmPassword !== "string") return null;
  return { token: input.token, password: input.password, confirmPassword: input.confirmPassword };
}

const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

export function resetStatusResponse(status: ResetStatus) {
  switch (status) {
    case "valid": return json({ valid: true });
    case "expired": return json({ error: "reset_expired" }, 410);
    case "used": return json({ error: "reset_already_used" }, 410);
    default: return json({ error: "invalid_reset" }, 400);
  }
}

export function createPasswordResetTokenHandlers(dependencies: {
  store: PasswordResetStore;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
  now?(): Date;
}) {
  const now = () => dependencies.now?.() ?? new Date();
  return {
    async VALIDATE(request: Request) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const token = parseResetToken(await dependencies.readBody(request));
        if (!token) return json({ error: "invalid_request" }, 400);
        return resetStatusResponse(resetStatus(await dependencies.store.findToken(hashResetToken(token)), now()));
      } catch (error) {
        logFailure("Password reset validation could not be completed.", error);
        return json({ error: "reset_unavailable" }, 503);
      }
    },
    async COMPLETE(request: Request) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const parsed = parseResetCompletion(await dependencies.readBody(request));
        if (!parsed) return json({ error: "invalid_request" }, 400);
        if (parsed.password !== parsed.confirmPassword) return json({ error: "password_mismatch" }, 400);
        if (!isPasswordValid(parsed.password)) return json({ error: "invalid_password" }, 400);
        const tokenHash = hashResetToken(parsed.token);
        const current = resetStatus(await dependencies.store.findToken(tokenHash), now());
        if (current !== "valid") return resetStatusResponse(current);
        const status = await dependencies.store.complete(tokenHash, await hashPassword(parsed.password), now());
        return status === "valid" ? json({ success: true }) : resetStatusResponse(status);
      } catch (error) {
        logFailure("Password reset could not be completed.", error);
        return json({ error: "reset_unavailable" }, 503);
      }
    },
  };
}
