import "server-only";
import { after } from "next/server";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { AuthorizationError } from "@/lib/authorization-core";
import { can, requireOrganizationPermission } from "@/lib/authorization";
import { createBrevoEmailProvider, isBrevoEmailConfigured } from "@/lib/brevo-email-provider";
import { createFeedbackHandlers, type FeedbackTicketView, type FeedbackViewer } from "@/lib/feedback-core";
import { createFeedbackEmail } from "@/lib/feedback-email";
import { createPrismaFeedbackStore } from "@/lib/feedback-prisma-store";
import { readSupportEmail } from "@/lib/support-contact";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { imageMediaType, readUploadBody } from "@/lib/upload-body";

export async function getFeedbackStore() {
  const { db } = await import("@/lib/db");
  return createPrismaFeedbackStore(db);
}

/** Without SUPPORT_EMAIL or e-mail settings nothing is sent; the ticket is in the queue either way. */
function mailNewTicket({ organizationId }: FeedbackViewer, ticket: FeedbackTicketView) {
  const recipient = readSupportEmail(process.env.SUPPORT_EMAIL);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const configuration = { apiKey: process.env.BREVO_API_KEY, senderEmail: process.env.EMAIL_FROM_ADDRESS, senderName: process.env.EMAIL_FROM_NAME || "Kademe" };
  if (!recipient || !appUrl || !isBrevoEmailConfigured(configuration)) return;
  after(async () => {
    try {
      const { db } = await import("@/lib/db");
      const { name } = await db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true } });
      await createBrevoEmailProvider(configuration).send(createFeedbackEmail(ticket, name, appUrl, recipient));
    } catch {
      console.error("Feedback email delivery failed.");
    }
  });
}

export const feedbackHandlers = createFeedbackHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  hasPermission: can,
  getStore: getFeedbackStore,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
  readUpload: readUploadBody,
  detectImageType: imageMediaType,
  accessErrorStatus: (error) =>
    error instanceof AuthorizationError || error instanceof TenantContextError ? { status: error.status, code: error.code } : null,
  notifyCreated: mailNewTicket,
});

/**
 * For pages: the viewer of a teacher, school administrator, directeur or platformbeheerder.
 * Without `canViewSchool` the store returns only the viewer's own tickets (v1.5.4).
 */
export async function requireFeedbackViewer(): Promise<FeedbackViewer> {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "SUBMIT_FEEDBACK");
  return { userId: tenant.userId, organizationId: tenant.organizationId, canViewSchool: await can(tenant.organizationId, "VIEW_SCHOOL_FEEDBACK") };
}
