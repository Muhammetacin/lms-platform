import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import {
  isTrustedAuthRequest,
  loginWithCredentials,
  parseLoginCredentials,
  readJsonBody,
} from "@/lib/auth-core";
import {
  authStore,
  getSessionCookieName,
  getSessionCookieOptions,
  getTrustedDeviceCookieName,
} from "@/lib/auth-server";

import { getTwoFactorStore } from "@/lib/two-factor-server";
import { organizationSelectionCookie } from "@/lib/organization-selection";
import {
  createLoginRateLimitStore, loginRateLimitKeys, LOGIN_RETRY_AFTER, TWO_FACTOR_LIMIT, withLoginRateLimit,
} from "@/lib/login-rate-limit";
import { logFailure } from "@/lib/log-failure";

function rateLimited() {
  return Response.json({ error: "login_rate_limited" }, {
    status: 429,
    headers: { ...privateJsonHeaders, "Retry-After": String(LOGIN_RETRY_AFTER) },
  });
}

const privateJsonHeaders = {
  "Cache-Control": "no-store",
};

export async function POST(request: Request) {
  if (!isTrustedAuthRequest(request)) {
    return Response.json({ error: "invalid_request" }, { status: 403, headers: privateJsonHeaders });
  }

  const body = await readJsonBody(request);
  const credentials = parseLoginCredentials(body);
  if (!credentials) {
    return Response.json({ error: "invalid_request" }, { status: 400, headers: privateJsonHeaders });
  }

  try {
    const keys = loginRateLimitKeys(request.headers, credentials.email, {
      production: process.env.NODE_ENV === "production",
      secret: process.env.LOGIN_RATE_LIMIT_SECRET,
      trustedHeader: process.env.LOGIN_TRUSTED_CLIENT_IP_HEADER,
    });
    const { db } = await import("@/lib/db");
    const limiter = createLoginRateLimitStore(db);
    if (randomInt(32) === 0) {
      await limiter.pruneExpired().catch((error) => logFailure("Login rate limit cleanup failed.", error));
    }

    // LMS-189 (#268): after the right password an account with a second step also needs a code. Only a wrong code
    // counts as a failed attempt; asking for the code does not.
    const { code, rememberDevice } = body as Record<string, unknown>;
    const cookieStore = await cookies();
    let codeAccepted = false;
    let codeError: "two_factor_required" | "invalid_code" | "login_rate_limited" | null = null;
    async function secondStep(userId: string) {
      const store = await getTwoFactorStore();
      if (!code) {
        if (await store.verify(userId, null) === "not_required") return true;
        // v2.0.38: "Onthoud dit toestel": the password was right and this device gave a code in the last 7 days.
        if (await store.isTrustedDevice(userId, cookieStore.get(getTrustedDeviceCookieName())?.value)) return true;
        codeError = "two_factor_required";
        return false;
      }
      const key = loginRateLimitKeys(request.headers, credentials!.email, {
        production: process.env.NODE_ENV === "production", secret: process.env.LOGIN_RATE_LIMIT_SECRET,
        trustedHeader: process.env.LOGIN_TRUSTED_CLIENT_IP_HEADER, purpose: "two-factor",
      }).account;
      const window = await limiter.reserve(key, TWO_FACTOR_LIMIT);
      if (!window) { codeError = "login_rate_limited"; return false; }
      const result = await store.verify(userId, code);
      if (result === "invalid") { codeError = "invalid_code"; return false; }
      await limiter.release(key, window);
      codeAccepted = result === "ok";
      return true;
    }
    const outcome = await withLoginRateLimit(limiter, keys, async () => {
      const signedIn = await loginWithCredentials(credentials, authStore, new Date(), secondStep);
      return signedIn ?? (codeError === "two_factor_required" ? codeError : null);
    },
      () => console.error("Login rate limit reservation could not be released."));
    if (outcome.limited) return rateLimited();
    const { result } = outcome;
    if (codeError === "login_rate_limited") return rateLimited();
    if (result === "two_factor_required" || codeError === "invalid_code") {
      return Response.json({ error: codeError }, { status: 401, headers: privateJsonHeaders });
    }
    if (!result) {
      return Response.json({ error: "invalid_credentials" }, { status: 401, headers: privateJsonHeaders });
    }

    if (codeAccepted && rememberDevice === true) {
      const device = await (await getTwoFactorStore()).trustDevice(result.user.id);
      cookieStore.set(getTrustedDeviceCookieName(), device.token, getSessionCookieOptions(device.expiresAt));
    }
    cookieStore.set(
      getSessionCookieName(),
      result.sessionToken,
      getSessionCookieOptions(result.expiresAt),
    );
    cookieStore.set(organizationSelectionCookie, "", getSessionCookieOptions());
    return Response.json({ user: result.user }, { headers: privateJsonHeaders });
  } catch (error) {
    logFailure("Authentication request could not be completed.", error, { operation: "login" });
    return Response.json({ error: "authentication_unavailable" }, { status: 503, headers: privateJsonHeaders });
  }
}
