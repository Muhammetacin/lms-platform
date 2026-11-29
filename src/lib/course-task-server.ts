import "server-only";
import { requireOrganizationPermission } from "@/lib/authorization";
import { createCourseTaskStore } from "@/lib/course-task-prisma-store";
import { requireTenantContext } from "@/lib/tenant-context";

export async function getCourseTaskStore() {
  const { db } = await import("@/lib/db");
  return createCourseTaskStore(db);
}

export async function requireTaskReviewer() {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
  return tenant;
}
