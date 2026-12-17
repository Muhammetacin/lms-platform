import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { createClassbookHandlers } from "@/lib/classbook-handlers";
import { createPrismaClassbookStore } from "@/lib/classbook-prisma-store";
import { requireTenantContext } from "@/lib/tenant-context";

export async function getClassbookStore() {
  const { db } = await import("@/lib/db");
  return createPrismaClassbookStore(db);
}

export const classbookHandlers = createClassbookHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore: getClassbookStore,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
});

/** Whether the module Klasboek is on for this school (menus and pages hide it otherwise). */
export async function isClassbookEnabled(organizationId: string) {
  return (await getClassbookStore()).isEnabled(organizationId);
}

/** For the admin page: the tenant of a teacher, school administrator or director. */
export async function requireClassbookManager() {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_CLASSBOOK");
  return tenant;
}
