import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { isEmployeeId } from "@/lib/employee-management-core";
import { assignableEmployeeRole, canChangeEmployeeRole } from "@/lib/employee-role-policy";
import { recordAuditEvent } from "@/lib/audit-event";
import { findEffectiveOrganizationRole, hasPlatformAdminAccess } from "@/lib/platform-admin-access";
import { Prisma } from "@/generated/prisma/client";

const json = (body: { error: string } | { role: string }, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function PATCH(request: Request, { params }: { params: Promise<{ employeeId: string }> }) {
  if (!isTrustedAuthRequest(request)) return json({ error: "invalid_request" }, 403);
  try {
    const { userId, organizationId } = await requireTenantContext();
    const { employeeId } = await params;
    if (!isEmployeeId(employeeId)) return json({ error: "employee_not_found" }, 404);

    const body = await readJsonBody(request);
    if (!body || typeof body !== "object" || Object.keys(body).length !== 1 || !("role" in body)
      || !assignableEmployeeRole(body.role, true)) return json({ error: "invalid_request" }, 400);
    const role = body.role;

    const { db } = await import("@/lib/db");
    return await db.$transaction(async (transaction) => {
      const [actor, platformAdmin, target] = await Promise.all([
        findEffectiveOrganizationRole(transaction, userId, organizationId),
        hasPlatformAdminAccess(transaction, userId, organizationId),
        transaction.organizationMembership.findFirst({
          where: { id: employeeId, organizationId },
          select: { role: true, active: true, userId: true, user: { select: { passwordCredential: { select: { id: true } } } } },
        }),
      ]);
      if (!actor || !assignableEmployeeRole(role, platformAdmin) || !canChangeEmployeeRole(actor, role, platformAdmin)) {
        return json({ error: "forbidden" }, 403);
      }
      if (!target) return json({ error: "employee_not_found" }, 404);
      if (!canChangeEmployeeRole(actor, target.role, platformAdmin) || target.userId === userId) return json({ error: "forbidden" }, 403);
      if (!target.active || (role !== "MEMBER" && !target.user.passwordCredential)) {
        return json({ error: "employee_role_account_inactive" }, 409);
      }
      if (target.role === "OWNER" && role !== "OWNER") {
        const activeOwners = await transaction.organizationMembership.count({ where: { organizationId, role: "OWNER", active: true } });
        if (activeOwners <= 1) return json({ error: "last_owner_required" }, 409);
      }
      if (target.role !== role) {
        await transaction.organizationMembership.update({ where: { id: employeeId }, data: { role } });
        await recordAuditEvent(transaction, organizationId, userId, "EMPLOYEE_ROLE_UPDATED", employeeId);
      }
      return json({ role }, 200);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof TenantContextError) return json({ error: error.code }, error.status);
    return json({ error: "employee_management_unavailable" }, 503);
  }
}
