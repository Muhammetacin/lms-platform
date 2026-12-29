import { isTrustedAuthRequest } from "@/lib/auth-core";
import { recordAuditEvent } from "@/lib/audit-event";
import { isEmployeeId } from "@/lib/employee-management-core";
import { hasPlatformAdminAccess } from "@/lib/platform-admin-access";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { removeTwoFactor } from "@/lib/two-factor-prisma-store";
import { logFailure } from "@/lib/log-failure";

const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** v2.0.38: phone and recovery codes both lost. Only the platform administrator; the person sets it up again at the next sign-in. */
export async function POST(request: Request, { params }: { params: Promise<{ employeeId: string }> }) {
  if (!isTrustedAuthRequest(request)) return json({ error: "invalid_request" }, 403);
  try {
    const { userId, organizationId } = await requireTenantContext();
    const { employeeId } = await params;
    const { db } = await import("@/lib/db");
    return await db.$transaction(async (transaction) => {
      if (!await hasPlatformAdminAccess(transaction, userId, organizationId)) return json({ error: "forbidden" }, 403);
      const target = isEmployeeId(employeeId)
        ? await transaction.organizationMembership.findFirst({ where: { id: employeeId, organizationId }, select: { userId: true } })
        : null;
      if (!target) return json({ error: "employee_not_found" }, 404);
      // The own account keeps the way through /platform/security, which asks for the password and a code.
      if (target.userId === userId) return json({ error: "forbidden" }, 403);
      await removeTwoFactor(transaction, target.userId);
      await transaction.session.deleteMany({ where: { userId: target.userId } });
      await recordAuditEvent(transaction, organizationId, userId, "TWO_FACTOR_RESET", employeeId);
      return json({ success: true }, 200);
    });
  } catch (error) {
    if (error instanceof TenantContextError) return json({ error: error.code }, error.status);
    logFailure("Two-factor sign-in could not be reset.", error);
    return json({ error: "employee_management_unavailable" }, 503);
  }
}
