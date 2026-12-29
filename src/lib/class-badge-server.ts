import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { classBadgePermission, createClassBadgeHandlers } from "@/lib/class-badge-core";
import { createPrismaClassBadgeStore } from "@/lib/class-badge-prisma-store";
import { ownClassesUserId } from "@/lib/team-scope";
import type { TenantContext } from "@/lib/tenant-context-core";
import { requireTenantContext } from "@/lib/tenant-context";

export async function getClassBadgeStore(tenant: TenantContext) {
  const { db } = await import("@/lib/db");
  return createPrismaClassBadgeStore(db, ownClassesUserId(tenant));
}

export const classBadgeHandlers = createClassBadgeHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore: getClassBadgeStore,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
});

/** For admin pages: the tenant of a teacher, school administrator or director. */
export async function requireClassBadgeManager() {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, classBadgePermission);
  return tenant;
}
