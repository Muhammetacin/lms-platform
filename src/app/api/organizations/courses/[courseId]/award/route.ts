import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { parseCourseAwardSetting } from "@/lib/course-award-core";
import { setCourseAwardKind } from "@/lib/course-award-prisma-store";
import { isCourseId } from "@/lib/course-core";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function PUT(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  if (!isTrustedAuthRequest(request)) return json({ error: "invalid_request" }, 403);
  try {
    const tenant = await requireTenantContext();
    await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
    const { courseId } = await params;
    if (!isCourseId(courseId)) return json({ error: "course_not_found" }, 404);
    const awardKind = parseCourseAwardSetting(await readJsonBody(request, 256));
    if (awardKind === undefined) return json({ error: "invalid_request" }, 400);
    const { db } = await import("@/lib/db");
    const result = await setCourseAwardKind(db, tenant.organizationId, courseId, awardKind);
    if (result === "missing") return json({ error: "course_not_found" }, 404);
    if (result === "locked") return json({ error: "published_course_structure_locked" }, 409);
    return json({ awardKind });
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof TenantContextError) {
      return json({ error: error.code }, error.status);
    }
    logFailure("Course award setting could not be saved.", error);
    return json({ error: "course_award_unavailable" }, 503);
  }
}
