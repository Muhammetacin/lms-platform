import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { can, requireOrganizationPermission } from "@/lib/authorization";
import { courseAiApprovalPermission, createCourseAiApprovalHandlers, type CourseAiApproval } from "@/lib/course-ai-approval-core";
import { createPrismaCourseAiApprovalStore } from "@/lib/course-ai-approval-prisma-store";
import { requireTenantContext } from "@/lib/tenant-context";

async function getStore() {
  const { db } = await import("@/lib/db");
  return createPrismaCourseAiApprovalStore(db);
}

export const courseAiApprovalHandlers = createCourseAiApprovalHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
});

/** Approval state for the course page; the caller has already checked MANAGE_COURSES. */
export async function getCourseAiApproval(courseId: string): Promise<(CourseAiApproval & { canApprove: boolean }) | null> {
  const tenant = await requireTenantContext();
  const approval = await (await getStore()).get(tenant.organizationId, courseId);
  if (!approval) return null;
  return { ...approval, canApprove: await can(tenant.organizationId, courseAiApprovalPermission) };
}
