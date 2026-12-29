import { randomInt } from "node:crypto";
import { createBrevoEmailProvider, isBrevoEmailConfigured } from "@/lib/brevo-email-provider";
import { answerDemoRequestPreflight, handleDemoRequest, readWebsiteOrigin, type DemoRequestSettings } from "@/lib/demo-request-core";
import { createLoginRateLimitStore, loginRateLimitKeys } from "@/lib/login-rate-limit";
import { readSupportEmail } from "@/lib/support-contact";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

/** Per 5 minuten: per netwerk, per e-mailadres en voor de hele website samen. */
const SOURCE_LIMIT = 5;
const ADDRESS_LIMIT = 2;
const TOTAL_LIMIT = 30;

function brevoConfiguration() {
  return { apiKey: process.env.BREVO_API_KEY, senderEmail: process.env.EMAIL_FROM_ADDRESS, senderName: process.env.EMAIL_FROM_NAME || "Kademe" };
}

function settings(): DemoRequestSettings {
  return {
    origin: readWebsiteOrigin(process.env.WEBSITE_ORIGIN),
    recipient: readSupportEmail(process.env.DEMO_REQUEST_EMAIL),
    emailAvailable: isBrevoEmailConfigured(brevoConfiguration()),
  };
}

async function reserve(request: Request, email: string): Promise<boolean> {
  const keys = (value: string) => loginRateLimitKeys(request.headers, value, {
    production: process.env.NODE_ENV === "production",
    secret: process.env.LOGIN_RATE_LIMIT_SECRET,
    trustedHeader: process.env.LOGIN_TRUSTED_CLIENT_IP_HEADER,
    purpose: "demo",
  });
  const { account, source } = keys(email);
  const { db } = await import("@/lib/db");
  const limiter = createLoginRateLimitStore(db);
  if (randomInt(32) === 0) await limiter.pruneExpired().catch((error) => logFailure("Demo rate limit cleanup failed.", error));
  if (source && !await limiter.reserve(source, SOURCE_LIMIT)) return false;
  return Boolean(await limiter.reserve(account, ADDRESS_LIMIT) && await limiter.reserve(keys("*").account, TOTAL_LIMIT));
}

/** Demo-aanvraag van de website (docs/website.md): gaat als mail naar DEMO_REQUEST_EMAIL, er wordt niets bewaard. */
export function POST(request: Request) {
  return handleDemoRequest(request, {
    settings: settings(),
    reserve,
    send: (email) => createBrevoEmailProvider(brevoConfiguration()).send(email),
  });
}

export function OPTIONS(request: Request) {
  return answerDemoRequestPreflight(request, settings());
}
