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
} from "@/lib/auth-server";

import { organizationSelectionCookie } from "@/lib/organization-selection";
import {
  createLoginRateLimitStore, loginRateLimitKeys, LOGIN_RETRY_AFTER, withLoginRateLimit,
} from "@/lib/login-rate-limit";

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

  const credentials = parseLoginCredentials(await readJsonBody(request));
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
      await limiter.pruneExpired().catch(() => console.error("Login rate limit cleanup failed."));
    }
    const outcome = await withLoginRateLimit(limiter, keys, () => loginWithCredentials(credentials, authStore),
      () => console.error("Login rate limit reservation could not be released."));
    if (outcome.limited) return rateLimited();
    const { result } = outcome;
    if (!result) {
      return Response.json({ error: "invalid_credentials" }, { status: 401, headers: privateJsonHeaders });
    }

    const cookieStore = await cookies();
    cookieStore.set(
      getSessionCookieName(),
      result.sessionToken,
      getSessionCookieOptions(result.expiresAt),
    );
    cookieStore.set(organizationSelectionCookie, "", getSessionCookieOptions());
    return Response.json({ user: result.user }, { headers: privateJsonHeaders });
  } catch {
    console.error("Authentication request could not be completed.", { operation: "login" });
    return Response.json({ error: "authentication_unavailable" }, { status: 503, headers: privateJsonHeaders });
  }
}
