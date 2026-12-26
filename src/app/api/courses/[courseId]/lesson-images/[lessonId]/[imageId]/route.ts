import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { isCourseId } from "@/lib/course-core";
import { accessibleCourseWhere } from "@/lib/learner-course-prisma-store";
import { uploadedMediaPolicy } from "@/lib/security-headers";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const empty = (status: number) => new Response(null, { status, headers });

/** Zelfde toegang als de les: een leerling alleen via een cursus die hij mag openen, personeel met cursusbeheer. */
export async function GET(_request: Request, { params }: { params: Promise<{ courseId: string; lessonId: string; imageId: string }> }) {
  try {
    const { courseId, lessonId, imageId } = await params;
    if (![courseId, lessonId, imageId].every(isCourseId)) return empty(404);
    const tenant = await requireTenantContext();
    const { organizationId } = tenant;
    const courseAccess = tenant.role === "MEMBER" ? accessibleCourseWhere(tenant) : undefined;
    if (!courseAccess) await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
    const { db } = await import("@/lib/db");
    const image = await db.lessonImage.findFirst({
      where: { id: imageId, lessonId, lesson: { organizationId, module: { course: { id: courseId, organizationId, AND: courseAccess } } } },
      select: { mediaType: true, bytes: true },
    });
    if (!image) return empty(404);
    return new Response(new Uint8Array(image.bytes), {
      headers: { ...headers, "Content-Type": image.mediaType, "Content-Security-Policy": uploadedMediaPolicy, "Content-Disposition": "inline" },
    });
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) return empty(error.status);
    console.error("Lesson image could not be read.");
    return empty(503);
  }
}
