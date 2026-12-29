import "server-only";
import { requireOrganizationPermission } from "@/lib/authorization";
import { readAssignedCourseProgress } from "@/lib/learning-progress-prisma-store";
import { ownClassesUserId } from "@/lib/team-scope";
import { requireTenantContext } from "@/lib/tenant-context";

export async function getAssignedCourseProgress(courseId: string, page: number) {
  const tenant = await requireTenantContext();
  const { organizationId } = tenant;
  await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
  const { db } = await import("@/lib/db");
  return readAssignedCourseProgress(db, organizationId, courseId, page, ownClassesUserId(tenant));
}
