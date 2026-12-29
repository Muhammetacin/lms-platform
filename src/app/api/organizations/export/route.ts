import { recordAuditEvent } from "@/lib/audit-event";
import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { collectSchoolData, schoolExportFiles } from "@/lib/school-export";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { streamFrom, zipStream } from "@/lib/zip-stream";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** LMS-180 (#259): the directeur (or the platformbeheerder) downloads everything Kademe stores for the school, as one zip. */
export async function GET() {
  try {
    const tenant = await requireTenantContext();
    await requireOrganizationPermission(tenant.organizationId, "EXPORT_ORGANIZATION");
    const language = await readInterfaceLanguage();
    const { db } = await import("@/lib/db");
    const now = new Date();
    const data = await db.$transaction(async (transaction) => {
      await recordAuditEvent(transaction, tenant.organizationId, tenant.userId, "ORGANIZATION_DATA_EXPORTED", tenant.organizationId);
      return collectSchoolData(transaction, tenant.organizationId, now);
    }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
    if (!data) return Response.json({ error: "organization_not_found" }, { status: 404, headers });

    const body = streamFrom(zipStream(schoolExportFiles(db, data, language), now), (error) => {
      logFailure("School data export stopped before the end.", error);
    });
    return new Response(body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="kademe-school-${now.toISOString().slice(0, 10)}.zip"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) {
      return Response.json({ error: error.code }, { status: error.status, headers });
    }
    logFailure("School data export could not be completed.", error);
    return Response.json({ error: "export_unavailable" }, { status: 503, headers });
  }
}
