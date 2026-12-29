import { randomInt } from "node:crypto";
import { after } from "next/server";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { createLoginRateLimitStore, loginRateLimitKeys, LOGIN_RETRY_AFTER } from "@/lib/login-rate-limit";
import { parseResetEmail, resetPageUrl, sendResetLink } from "@/lib/password-reset-core";
import { passwordResetDelivery, passwordResetStore } from "@/lib/password-reset-server";
import { logFailure } from "@/lib/log-failure";

const headers = { "Cache-Control": "no-store" };
const RESET_SOURCE_LIMIT = 10;
const RESET_ACCOUNT_LIMIT = 3;

/** LMS-152 (#162): "Wachtwoord vergeten?". Always 202, whether or not the address exists. */
export async function POST(request: Request) {
  if (!isTrustedAuthRequest(request)) return Response.json({ error: "invalid_request" }, { status: 403, headers });
  const email = parseResetEmail(await readJsonBody(request, 1024));
  if (!email) return Response.json({ error: "invalid_request" }, { status: 400, headers });
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  // The mail follows the language in which the requester uses the app.
  const delivery = passwordResetDelivery([await readInterfaceLanguage()]);
  if (!resetPageUrl(appUrl) || !delivery.available) {
    return Response.json({ error: "reset_unavailable" }, { status: 503, headers });
  }
  try {
    const keys = loginRateLimitKeys(request.headers, email, {
      production: process.env.NODE_ENV === "production",
      secret: process.env.LOGIN_RATE_LIMIT_SECRET,
      trustedHeader: process.env.LOGIN_TRUSTED_CLIENT_IP_HEADER,
      purpose: "reset",
    });
    const { db } = await import("@/lib/db");
    const limiter = createLoginRateLimitStore(db);
    if (randomInt(32) === 0) await limiter.pruneExpired().catch((error) => logFailure("Reset rate limit cleanup failed.", error));
    // The same limits apply whether or not the address belongs to someone.
    if ((keys.source && !await limiter.reserve(keys.source, RESET_SOURCE_LIMIT)) || !await limiter.reserve(keys.account, RESET_ACCOUNT_LIMIT)) {
      return Response.json({ error: "reset_rate_limited" }, { status: 429, headers: { ...headers, "Retry-After": String(LOGIN_RETRY_AFTER) } });
    }
    after(async () => {
      try {
        const store = await passwordResetStore();
        const target = await store.findTargetByEmail(email);
        if (!target) return;
        if (await sendResetLink(target, store, delivery, appUrl) !== "sent") console.error("Password reset email delivery failed.");
      } catch (error) {
        logFailure("Password reset request could not be completed.", error);
      }
    });
    return Response.json({ accepted: true }, { status: 202, headers });
  } catch (error) {
    logFailure("Password reset request is unavailable.", error);
    return Response.json({ error: "reset_unavailable" }, { status: 503, headers });
  }
}
