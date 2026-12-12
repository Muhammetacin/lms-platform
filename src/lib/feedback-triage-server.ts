import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { AuthorizationError } from "@/lib/authorization-core";
import { requireAuthenticatedUser } from "@/lib/authorization";
import { createFeedbackTriageHandlers } from "@/lib/feedback-triage-core";
import { createPrismaFeedbackTriageStore } from "@/lib/feedback-triage-prisma-store";

export async function getFeedbackTriageStore() {
  const { db } = await import("@/lib/db");
  return createPrismaFeedbackTriageStore(db);
}

/** Only the single platformbeheerder triages; returns the user id or throws 401/403. */
export async function requireFeedbackTriage() {
  const user = await requireAuthenticatedUser();
  const { db } = await import("@/lib/db");
  const { isPlatformAdmin } = await import("@/lib/platform-admin-access");
  if (!await isPlatformAdmin(db, user.id)) throw new AuthorizationError("forbidden");
  return user.id;
}

export const feedbackTriageHandlers = createFeedbackTriageHandlers({
  requirePlatformAdmin: requireFeedbackTriage,
  getStore: getFeedbackTriageStore,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
  accessErrorStatus: (error) => (error instanceof AuthorizationError ? { status: error.status, code: error.code } : null),
});
