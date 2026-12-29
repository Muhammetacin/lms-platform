import { randomInt } from "node:crypto";
import { after } from "next/server";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { normalizeEmployeeEmail } from "@/lib/employee-management-core";
import { createEmployeeInvitation } from "@/lib/employee-invitation-core";
import { employeeInvitationDelivery } from "@/lib/employee-invitation-delivery";
import { employeeInvitationStore } from "@/lib/employee-invitation-store";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { createLoginRateLimitStore, loginRateLimitKeys, LOGIN_RETRY_AFTER } from "@/lib/login-rate-limit";
import { logFailure } from "@/lib/log-failure";

const headers = { "Cache-Control": "no-store" };
const ACTIVATION_SOURCE_LIMIT = 10;
const ACTIVATION_ACCOUNT_LIMIT = 1;

function activationUnavailable() {
  return Response.json({ error: "activation_unavailable" }, { status: 503, headers });
}

export async function POST(request: Request) {
  if (!isTrustedAuthRequest(request)) {
    return Response.json({ error: "invalid_request" }, { status: 403, headers });
  }
  const body = await readJsonBody(request, 1024);
  const email = body && typeof body === "object" && Object.keys(body).length === 1 && "email" in body
    ? normalizeEmployeeEmail(body.email)
    : null;
  if (!email) return Response.json({ error: "invalid_request" }, { status: 400, headers });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  // The mail follows the language in which the requester uses the app.
  const delivery = employeeInvitationDelivery([await readInterfaceLanguage()]);
  if (!appUrl || !delivery.available) return activationUnavailable();
  try {
    const keys = loginRateLimitKeys(request.headers, email, {
      production: process.env.NODE_ENV === "production",
      secret: process.env.LOGIN_RATE_LIMIT_SECRET,
      trustedHeader: process.env.LOGIN_TRUSTED_CLIENT_IP_HEADER,
      purpose: "activation",
    });
    const { db } = await import("@/lib/db");
    const limiter = createLoginRateLimitStore(db);
    if (randomInt(32) === 0) {
      await limiter.pruneExpired().catch((error) => logFailure("Activation rate limit cleanup failed.", error));
    }
    // Apply the same limits whether or not the submitted address belongs to a user.
    if ((keys.source && !await limiter.reserve(keys.source, ACTIVATION_SOURCE_LIMIT))
        || !await limiter.reserve(keys.account, ACTIVATION_ACCOUNT_LIMIT)) {
      return Response.json({ error: "activation_rate_limited" }, {
        status: 429, headers: { ...headers, "Retry-After": String(LOGIN_RETRY_AFTER) },
      });
    }
    after(async () => {
      try {
        const membership = await db.organizationMembership.findFirst({
          where: { role: "MEMBER", active: true, organization: { archivedAt: null, inactiveAt: null }, user: { email, passwordCredential: null } },
          orderBy: [{ createdAt: "asc" }, { organizationId: "asc" }],
          select: { id: true, organizationId: true },
        });
        if (!membership) return;
        const result = await createEmployeeInvitation(
          membership.organizationId, membership.id, employeeInvitationStore, delivery, appUrl,
        );
        if (result.status === "delivery_failed") console.error("First sign-in email delivery failed.");
      } catch (error) {
        logFailure("First sign-in request could not be completed.", error);
      }
    });
    return Response.json({ accepted: true }, { status: 202, headers });
  } catch (error) {
    logFailure("First sign-in request is unavailable.", error);
    return activationUnavailable();
  }
}
