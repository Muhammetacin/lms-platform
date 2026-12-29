import { isTrustedAuthRequest } from "@/lib/auth-core";
import { isCourseId } from "@/lib/course-core";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";
import { imageMediaType, readUploadBody } from "@/lib/upload-body";
import { uploadedMediaPolicy } from "@/lib/security-headers";
import { logFailure } from "@/lib/log-failure";

const photoLimit = 2 * 1024 * 1024;
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const response = (status: number) => new Response(null, { status, headers: privateHeaders });

async function withMember(operation: (identity: { userId: string; organizationId: string }) => Promise<Response>) {
  try {
    const tenant = await requireTenantContext();
    if (tenant.role !== "MEMBER") return response(403);
    return await operation(tenant);
  } catch (error) {
    if (error instanceof TenantContextError) return response(error.status);
    logFailure("Profile photo request could not be completed.", error);
    return response(503);
  }
}

export function GET(request: Request) {
  return withMember(async ({ userId, organizationId }) => {
    const memberId = new URL(request.url).searchParams.get("member");
    if (!isCourseId(memberId)) return response(404);
    const { db } = await import("@/lib/db");
    const photo = await db.learnerProfilePhoto.findFirst({
      where: {
        membershipId: memberId,
        membership: {
          organizationId,
          role: "MEMBER",
          active: true,
          userId,
        },
      },
      select: { mediaType: true, bytes: true },
    });
    if (!photo) return response(404);
    return new Response(new Uint8Array(photo.bytes), { headers: { ...privateHeaders, "Content-Type": photo.mediaType, "Content-Security-Policy": uploadedMediaPolicy } });
  });
}

export function PUT(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0];
  if (!mediaType || !["image/jpeg", "image/png", "image/webp"].includes(mediaType)) return response(415);
  if (!isTrustedAuthRequest(request, mediaType)) return response(403);
  return withMember(async ({ userId, organizationId }) => {
    const bytes = await readUploadBody(request, photoLimit);
    if (!bytes) return response(413);
    if (imageMediaType(bytes) !== mediaType) return response(415);
    const { db } = await import("@/lib/db");
    return db.$transaction(async (transaction) => {
      const member = await transaction.organizationMembership.findFirst({
        where: { userId, organizationId, active: true, role: "MEMBER" },
        select: { id: true },
      });
      if (!member) return response(403);
      await transaction.learnerProfilePhoto.upsert({
        where: { membershipId: member.id },
        create: { membershipId: member.id, mediaType, bytes },
        update: { mediaType, bytes },
      });
      return response(204);
    });
  });
}

export function DELETE(request: Request) {
  if (!isTrustedAuthRequest(request)) return response(403);
  return withMember(async ({ userId, organizationId }) => {
    const { db } = await import("@/lib/db");
    await db.learnerProfilePhoto.deleteMany({ where: { membership: { userId, organizationId, active: true, role: "MEMBER" } } });
    return response(204);
  });
}
