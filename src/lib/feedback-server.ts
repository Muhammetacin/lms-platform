import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { AuthorizationError } from "@/lib/authorization-core";
import { can, requireOrganizationPermission } from "@/lib/authorization";
import { createFeedbackHandlers, type FeedbackViewer } from "@/lib/feedback-core";
import { createPrismaFeedbackStore } from "@/lib/feedback-prisma-store";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { imageMediaType, readUploadBody } from "@/lib/upload-body";

export async function getFeedbackStore() {
  const { db } = await import("@/lib/db");
  return createPrismaFeedbackStore(db);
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
});

/**
 * For pages: the viewer of a teacher, school administrator, directeur or platformbeheerder.
 * Pages that show tickets must also check `canViewSchool` (only directeur and platformbeheerder, v1.1.8).
 */
export async function requireFeedbackViewer(): Promise<FeedbackViewer> {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "SUBMIT_FEEDBACK");
  return { userId: tenant.userId, organizationId: tenant.organizationId, canViewSchool: await can(tenant.organizationId, "VIEW_SCHOOL_FEEDBACK") };
}
