import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { isEmployeeId } from "@/lib/employee-management-core";
import { bothLanguages } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { sendResetLink } from "@/lib/password-reset-core";
import { passwordResetDelivery, passwordResetStore } from "@/lib/password-reset-server";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

type Context = { params: Promise<{ employeeId: string }> };
const headers = { "Cache-Control": "no-store" };
const json = (body: unknown, status: number) => Response.json(body, { status, headers });

/** LMS-152 (#162): the schoolbeheerder or directeur sends a reset link, e.g. for a young learner. */
export async function POST(request: Request, { params }: Context) {
  if (!isTrustedAuthRequest(request)) return json({ error: "invalid_request" }, 403);
  const { employeeId } = await params;
  try {
    const tenant = await requireTenantContext();
    const actor = await requireOrganizationPermission(tenant.organizationId, "SEND_PASSWORD_RESET");
    const body = await readJsonBody(request);
    if (!body || typeof body !== "object" || Object.keys(body).length !== 0) return json({ error: "invalid_request" }, 400);
    if (!isEmployeeId(employeeId)) return json({ error: "employee_not_found" }, 404);
    const store = await passwordResetStore();
    const target = await store.findTargetByMembership(tenant.organizationId, employeeId, actor.role);
    if (target === "not_found") return json({ error: "employee_not_found" }, 404);
    if (target === "forbidden") return json({ error: "forbidden" }, 403);
    if (target === "unavailable") return json({ error: "password_reset_unavailable" }, 409);
    const delivery = passwordResetDelivery(bothLanguages(await readInterfaceLanguage()));
    const result = await sendResetLink(target, store, delivery, process.env.NEXT_PUBLIC_APP_URL);
    if (result === "unavailable") return json({ error: "reset_delivery_unavailable" }, 503);
    if (result === "delivery_failed") return json({ error: "reset_delivery_failed" }, 503);
    await store.recordSent(tenant.organizationId, tenant.userId, employeeId);
    return json({ success: true }, 201);
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) return json({ error: error.code }, error.status);
    logFailure("Password reset could not be sent.", error);
    return json({ error: "reset_unavailable" }, 503);
  }
}
