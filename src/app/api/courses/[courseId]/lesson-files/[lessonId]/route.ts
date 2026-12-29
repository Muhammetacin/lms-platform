import { isTrustedAuthRequest } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization-core";
import { isCourseId } from "@/lib/course-core";
import { lockCourseStructure } from "@/lib/course-structure-lock";
import { accessibleCourseWhere } from "@/lib/learner-course-prisma-store";
import { acceptsLessonFile, byteRange, isUploadLesson, lessonFileRules } from "@/lib/lesson-upload-core";
import { uploadMediaType } from "@/lib/lesson-upload-validation";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { readUploadBody } from "@/lib/upload-body";
import { uploadedMediaPolicy } from "@/lib/security-headers";
import { logFailure } from "@/lib/log-failure";

type Context = { params: Promise<{ courseId: string; lessonId: string }> };
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const empty = (status: number) => new Response(null, { status, headers: privateHeaders });

async function withLesson({ params }: Context, run: (
  tenant: Awaited<ReturnType<typeof requireTenantContext>>,
  ids: Awaited<Context["params"]>,
) => Promise<Response>) {
  try {
    const ids = await params;
    if (!isCourseId(ids.courseId) || !isCourseId(ids.lessonId)) return empty(404);
    return await run(await requireTenantContext(), ids);
  } catch (error) {
    if (error instanceof TenantContextError || error instanceof AuthorizationError) return empty(error.status);
    logFailure("Lesson file request could not be completed.", error);
    return empty(503);
  }
}

export function GET(request: Request, context: Context) {
  return withLesson(context, async (tenant, { courseId, lessonId }) => {
    const { organizationId } = tenant;
    const courseAccess = tenant.role === "MEMBER" ? accessibleCourseWhere(tenant) : undefined;
    if (!courseAccess) await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
    const { db } = await import("@/lib/db");
    const file = await db.lessonUpload.findFirst({
      where: { lessonId, lesson: { organizationId, module: { course: { id: courseId, organizationId, AND: courseAccess } } } },
      select: { name: true, mediaType: true, downloadable: true, bytes: true },
    });
    if (!file) return empty(404);
    const download = new URL(request.url).searchParams.has("download") || file.mediaType.startsWith("application/") && file.mediaType !== "application/pdf";
    // De leraar kan downloaden van een PDF uitzetten. Het venster in de les haalt hem dan nog op, een eigen tabblad niet.
    if (tenant.role === "MEMBER" && file.mediaType === "application/pdf" && !file.downloadable
      && (download || request.headers.get("sec-fetch-dest") === "document")) return empty(403);
    const headers = new Headers({
      ...privateHeaders,
      "Accept-Ranges": "bytes",
      "Content-Type": file.mediaType,
      // LMS-155: images and videos never run as a page. PDFs stay unsandboxed: browsers refuse to show them in a sandbox.
      ...(file.mediaType.startsWith("image/") || file.mediaType.startsWith("video/") ? { "Content-Security-Policy": uploadedMediaPolicy } : {}),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/[!'()*]/g, (character) => "%" + character.charCodeAt(0).toString(16))}`,
    });
    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      const range = byteRange(rangeHeader, file.bytes.length);
      if (!range) {
        headers.set("Content-Range", `bytes */${file.bytes.length}`);
        return new Response(null, { status: 416, headers });
      }
      const bytes = new Uint8Array(file.bytes.subarray(range.start, range.end + 1));
      headers.set("Content-Range", `bytes ${range.start}-${range.end}/${file.bytes.length}`);
      headers.set("Content-Length", String(bytes.length));
      return new Response(bytes, { status: 206, headers });
    }
    headers.set("Content-Length", String(file.bytes.length));
    return new Response(new Uint8Array(file.bytes), { headers });
  });
}

async function mutate(request: Request, context: Context, remove: boolean) {
  const mime = remove ? "application/json" : "application/octet-stream";
  if (!isTrustedAuthRequest(request, mime)) return empty(403);
  return withLesson(context, async ({ organizationId }, { courseId, lessonId }) => {
    await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
    const { db } = await import("@/lib/db");
    const where = { id: lessonId, organizationId, module: { courseId } };
    const requested = await db.lesson.findFirst({ where, select: { type: true } });
    if (!requested || !isUploadLesson(requested.type)) return empty(404);
    if (!remove && !acceptsLessonFile(requested.type)) {
      return Response.json({ error: "video_upload_disabled" }, { status: 403, headers: privateHeaders });
    }
    const rules = lessonFileRules[requested.type];
    const url = new URL(request.url);
    const name = (url.searchParams.get("name") ?? "").normalize("NFC").replace(/\p{Cf}/gu, "").trim();
    const altText = url.searchParams.get("alt")?.trim() ?? "";
    if (!remove && (!name || name.length > 180 || /[\p{C}\/\\]/u.test(name))) {
      return Response.json({ error: "invalid_file_name" }, { status: 400, headers: privateHeaders });
    }
    if (!remove && requested.type === "IMAGE" && (!altText || altText.length > 240)) {
      return Response.json({ error: "invalid_alt_text" }, { status: 400, headers: privateHeaders });
    }
    const bytes = remove ? null : await readUploadBody(request, rules.limitMB * 1024 * 1024);
    if (!remove && !bytes) return empty(413);
    const mediaType = bytes && uploadMediaType(bytes);
    if (!remove && (!mediaType || !rules.types.includes(mediaType))) return empty(415);

    return db.$transaction(async (transaction) => {
      const course = await lockCourseStructure(transaction, organizationId, courseId);
      if (!course) return empty(404);
      if (course.status !== "DRAFT") return empty(409);
      const lesson = await transaction.lesson.findFirst({ where, select: { type: true } });
      if (lesson?.type !== requested.type) return empty(409);
      if (bytes && mediaType) {
        const data = { name, mediaType, altText: lesson.type === "IMAGE" ? altText : null, bytes };
        await transaction.lessonUpload.upsert({ where: { lessonId }, create: { lessonId, ...data }, update: data });
        await transaction.lesson.update({ where: { id: lessonId }, data: { contentUrl: null } });
      } else {
        await transaction.lessonUpload.deleteMany({ where: { lessonId } });
      }
      return empty(204);
    });
  });
}

/** Mogen leerlingen deze PDF downloaden? Mag ook bij een gepubliceerde cursus: de inhoud verandert niet. */
export async function PATCH(request: Request, context: Context) {
  if (!isTrustedAuthRequest(request)) return empty(403);
  return withLesson(context, async ({ organizationId }, { courseId, lessonId }) => {
    await requireOrganizationPermission(organizationId, "MANAGE_COURSES");
    const body: unknown = await request.json().catch(() => null);
    const downloadable = body && typeof body === "object" && "downloadable" in body ? body.downloadable : null;
    if (typeof downloadable !== "boolean") return empty(400);
    const { db } = await import("@/lib/db");
    const { count } = await db.lessonUpload.updateMany({
      where: { lessonId, mediaType: "application/pdf", lesson: { organizationId, module: { courseId } } },
      data: { downloadable },
    });
    return empty(count ? 204 : 404);
  });
}

export function PUT(request: Request, context: Context) {
  return mutate(request, context, false);
}

export function DELETE(request: Request, context: Context) {
  return mutate(request, context, true);
}
