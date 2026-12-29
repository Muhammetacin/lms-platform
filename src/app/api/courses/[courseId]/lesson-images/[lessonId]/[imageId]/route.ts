import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { isCourseId } from "@/lib/course-core";
import { accessibleCourseWhere } from "@/lib/learner-course-prisma-store";
import { uploadedMediaPolicy } from "@/lib/security-headers";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const empty = (status: number) => new Response(null, { status, headers });

/** Zelfde toegang als de les: een leerling alleen via een cursus die hij mag openen, personeel met cursusbeheer. */
export async function GET(request: Request, { params }: { params: Promise<{ courseId: string; lessonId: string; imageId: string }> }) {
  try {
    const { courseId, lessonId, imageId } = await params;
    if (![courseId, lessonId, imageId].every(isCourseId)) return empty(404);
    const tenant = await requireTenantContext();
    const { organizationId } = tenant;
    const courseAccess = tenant.role === "MEMBER" ? accessibleCourseWhere(tenant) : undefined;
    if (!courseAccess) await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
    const { db } = await import("@/lib/db");
    const where = { id: imageId, lessonId, lesson: { organizationId, module: { course: { id: courseId, organizationId, AND: courseAccess } } } };
    // Een afbeelding verandert nooit. De browser bewaart ze, maar vraagt telkens eerst of deze gebruiker ze nog mag zien.
    const etag = `"${imageId}"`;
    const cached = { ...headers, "Cache-Control": "private, no-cache", ETag: etag };
    if (request.headers.get("if-none-match")?.includes(etag) && await db.lessonImage.count({ where })) {
      return new Response(null, { status: 304, headers: cached });
    }
    const image = await db.lessonImage.findFirst({ where, select: { mediaType: true, bytes: true } });
    if (!image) return empty(404);
    return new Response(new Uint8Array(image.bytes), {
      headers: { ...cached, "Content-Type": image.mediaType, "Content-Security-Policy": uploadedMediaPolicy, "Content-Disposition": "inline" },
    });
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) return empty(error.status);
    logFailure("Lesson image could not be read.", error);
    return empty(503);
  }
}
