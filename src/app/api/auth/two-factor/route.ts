import { cookies } from "next/headers";
import qrcode from "qrcode-generator";
import { hashSessionToken, isTrustedAuthRequest, readJsonBody, verifyPassword } from "@/lib/auth-core";
import { authStore, getAuthenticatedUser, getSessionCookieName } from "@/lib/auth-server";
import { createLoginRateLimitStore, loginRateLimitKeys, LOGIN_RETRY_AFTER, TWO_FACTOR_LIMIT } from "@/lib/login-rate-limit";
import { base32Encode, otpauthUri } from "@/lib/two-factor-core";
import { getTwoFactorStore } from "@/lib/two-factor-server";
import { logFailure } from "@/lib/log-failure";

const json = (body: unknown, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** The QR code as rows of dark squares; the page draws it, so the secret never becomes a file or a link. */
function qrRows(text: string) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => qr.isDark(row, column) ? "1" : "0").join(""));
}

/**
 * LMS-189 (#268): the platform administrator and (v2.0.38) a directeur or schoolbeheerder turn the second step on or off, only for their own account.
 * { action: "start", password } → { action: "confirm", code } or { action: "disable", password, code }.
 */
export async function POST(request: Request) {
  if (!isTrustedAuthRequest(request)) return json({ error: "invalid_request" }, 403);
  const body = await readJsonBody(request) as Record<string, unknown> | null;
  const action = body && typeof body === "object" ? body.action : null;
  if (!body || (action !== "start" && action !== "confirm" && action !== "disable")) return json({ error: "invalid_request" }, 400);
  try {
    const user = await getAuthenticatedUser();
    if (!user) return json({ error: "unauthenticated" }, 401);
    const { db } = await import("@/lib/db");
    const allowed = await db.user.count({
      where: { id: user.id, OR: [{ platformAdmin: true }, { memberships: { some: { active: true, role: { in: ["OWNER", "ADMIN"] } } } }] },
    });
    if (!allowed) return json({ error: "forbidden" }, 403);

    // A stolen session may not guess the password or a code without a limit either.
    const limiter = createLoginRateLimitStore(db);
    const { account: key } = loginRateLimitKeys(request.headers, user.email, {
      production: process.env.NODE_ENV === "production", secret: process.env.LOGIN_RATE_LIMIT_SECRET,
      trustedHeader: process.env.LOGIN_TRUSTED_CLIENT_IP_HEADER, purpose: "two-factor",
    });
    const window = await limiter.reserve(key, TWO_FACTOR_LIMIT);
    if (!window) return json({ error: "rate_limited" }, 429, { "Retry-After": String(LOGIN_RETRY_AFTER) });

    const store = await getTwoFactorStore();
    if (action !== "confirm") {
      const { password } = body;
      const record = await authStore.findCredentialByEmail(user.email);
      if (typeof password !== "string" || password.length > 1024 || !record || !await verifyPassword(password, record.passwordHash)) {
        return json({ error: "invalid_password" }, 400);
      }
    }
    if (action === "start") {
      const secret = await store.start(user.id);
      await limiter.release(key, window);
      if (!secret) return json({ error: "already_enabled" }, 409);
      return json({ secret: base32Encode(secret), qr: qrRows(otpauthUri(secret, user.email)) });
    }
    if (action === "confirm") {
      const token = (await cookies()).get(getSessionCookieName())?.value ?? "";
      const codes = await store.confirm(user.id, body.code, hashSessionToken(token));
      if (!codes) return json({ error: "invalid_code" }, 400);
      await limiter.release(key, window);
      return json({ recoveryCodes: codes });
    }
    const result = await store.verify(user.id, body.code);
    if (result === "required" || result === "invalid") return json({ error: "invalid_code" }, 400);
    await store.disable(user.id);
    await limiter.release(key, window);
    return json({ disabled: true });
  } catch (error) {
    logFailure("Two-factor request could not be completed.", error);
    return json({ error: "unavailable" }, 503);
  }
}
