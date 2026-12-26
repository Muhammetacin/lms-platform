import { isTrustedAuthRequest } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { isCourseId } from "@/lib/course-core";
import { lockCourseStructure } from "@/lib/course-structure-lock";
import { lessonImageRules } from "@/lib/lesson-rich-text";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { imageMediaType, readUploadBody } from "@/lib/upload-body";

const headers = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

/** Bewaart één afbeelding voor de opgemaakte tekst; de les zelf verwijst ernaar zodra de leraar opslaat. */
export async function POST(request: Request, { params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  if (!isTrustedAuthRequest(request, "application/octet-stream")) return fail("invalid_request", 403);
  try {
    const { courseId, lessonId } = await params;
    const { organizationId } = await requireTenantContext();
    await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
    if (!isCourseId(courseId) || !isCourseId(lessonId)) return fail("lesson_not_found", 404);
    const bytes = await readUploadBody(request, lessonImageRules.limitMB * 1024 * 1024);
    if (!bytes) return fail("image_too_large", 413);
    const mediaType = imageMediaType(bytes);
    if (!mediaType) return fail("invalid_image", 415);

    const { db } = await import("@/lib/db");
    return await db.$transaction(async (transaction) => {
      const course = await lockCourseStructure(transaction, organizationId, courseId);
      const lesson = course && await transaction.lesson.findFirst({
        where: { id: lessonId, organizationId, type: "TEXT", module: { courseId } },
        select: { _count: { select: { images: true } } },
      });
      if (!lesson) return fail("lesson_not_found", 404);
      if (course.status !== "DRAFT") return fail("published_course_structure_locked", 409);
      if (lesson._count.images >= lessonImageRules.maxPerLesson) return fail("too_many_images", 409);
      const { id } = await transaction.lessonImage.create({ data: { lessonId, mediaType, bytes }, select: { id: true } });
      return Response.json({ id }, { status: 201, headers });
    });
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) return fail(error.code, error.status);
    console.error("Lesson image could not be stored.");
    return fail("lesson_builder_unavailable", 503);
  }
}
