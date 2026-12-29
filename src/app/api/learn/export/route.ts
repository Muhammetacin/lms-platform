import { collectPersonalData, personalDataResponse } from "@/lib/personal-data-export";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** LMS-159 (#169): download everything Kademe stores about yourself in the current school. */
export async function GET() {
  try {
    const tenant = await requireTenantContext();
    const { db } = await import("@/lib/db");
    const membership = await db.organizationMembership.findFirst({
      where: { organizationId: tenant.organizationId, userId: tenant.userId },
      select: { id: true },
    });
    if (!membership) return Response.json({ error: "not_found" }, { status: 404, headers });
    const data = await collectPersonalData(db, tenant.organizationId, membership.id);
    return data ? personalDataResponse(data) : Response.json({ error: "not_found" }, { status: 404, headers });
  } catch (error) {
    if (error instanceof TenantContextError) return Response.json({ error: error.code }, { status: error.status, headers });
    logFailure("Personal data export could not be completed.", error, { operation: "self" });
    return Response.json({ error: "export_unavailable" }, { status: 503, headers });
  }
}
