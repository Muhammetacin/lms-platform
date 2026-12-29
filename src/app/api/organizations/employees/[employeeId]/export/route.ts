import { recordAuditEvent } from "@/lib/audit-event";
import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { isEmployeeId } from "@/lib/employee-management-core";
import { collectPersonalData, personalDataResponse } from "@/lib/personal-data-export";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ employeeId: string }> };
const headers = { "Cache-Control": "no-store" };
const notFound = () => Response.json({ error: "employee_not_found" }, { status: 404, headers });

/**
 * LMS-159 (#169): the school answers a request for access (a learner, or a parent of a learner under 13)
 * by downloading that member's data. Only the directeur; members download their own data at /api/learn/export.
 */
export async function GET(_request: Request, { params }: Context) {
  const { employeeId } = await params;
  try {
    const tenant = await requireTenantContext();
    await requireOrganizationPermission(tenant.organizationId, "EXPORT_MEMBER_DATA");
    if (!isEmployeeId(employeeId)) return notFound();
    const { db } = await import("@/lib/db");
    const target = await db.organizationMembership.findFirst({
      where: { id: employeeId, organizationId: tenant.organizationId },
      select: { id: true },
    });
    if (!target) return notFound();
    const data = await db.$transaction(async (transaction) => {
      await recordAuditEvent(transaction, tenant.organizationId, tenant.userId, "EMPLOYEE_DATA_EXPORTED", employeeId);
      return collectPersonalData(transaction, tenant.organizationId, employeeId);
    });
    return data ? personalDataResponse(data) : notFound();
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) {
      return Response.json({ error: error.code }, { status: error.status, headers });
    }
    logFailure("Personal data export could not be completed.", error, { operation: "member" });
    return Response.json({ error: "export_unavailable" }, { status: 503, headers });
  }
}
