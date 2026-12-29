import "server-only";
import { requireOrganizationPermission } from "@/lib/authorization";
import { createCourseTaskStore } from "@/lib/course-task-prisma-store";
import { ownClassesUserId } from "@/lib/team-scope";
import type { TenantContext } from "@/lib/tenant-context-core";
import { requireTenantContext } from "@/lib/tenant-context";

export async function getCourseTaskStore(tenant: TenantContext) {
  const { db } = await import("@/lib/db");
  return createCourseTaskStore(db, ownClassesUserId(tenant));
}

export async function requireTaskReviewer() {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
  return tenant;
}
