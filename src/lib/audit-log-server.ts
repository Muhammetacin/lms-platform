import "server-only";
import type { AuditFilters } from "@/lib/audit-log-core";
import { listAuditEvents } from "@/lib/audit-log-prisma-store";
import { requireOrganizationPermission } from "@/lib/authorization";
import { requireTenantContext } from "@/lib/tenant-context";

/** The audit log of the active school, for its directeur or the platformbeheerder. */
export async function getAuditLog(filters: AuditFilters) {
  const { organizationId } = await requireTenantContext();
  await requireOrganizationPermission(organizationId, "VIEW_AUDIT_LOG");
  const { db } = await import("@/lib/db");
  return listAuditEvents(db, organizationId, filters);
}
