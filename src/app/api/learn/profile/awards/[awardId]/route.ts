import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { requireTenantContext, TenantContextError } from "@/lib/tenant-context";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function PUT(request: Request, { params }: { params: Promise<{ awardId: string }> }) {
  if (!isTrustedAuthRequest(request)) return json({ error: "invalid_request" }, 403);
  try {
    const tenant = await requireTenantContext();
    if (tenant.role !== "MEMBER") return json({ error: "forbidden" }, 403);
    const body = await readJsonBody(request, 256);
    if (typeof body !== "object" || body === null || Object.keys(body).length !== 1 ||
      !("sharedWithColleagues" in body) || typeof body.sharedWithColleagues !== "boolean") {
      return json({ error: "invalid_request" }, 400);
    }
    const { awardId } = await params;
    const saved = await (await getLearnerAwardProfileStore()).setSharing(tenant, awardId, body.sharedWithColleagues);
    return saved ? json({ sharedWithColleagues: body.sharedWithColleagues }) : json({ error: "award_not_found" }, 404);
  } catch (error) {
    if (error instanceof TenantContextError) return json({ error: error.code }, error.status);
    console.error("Course award sharing could not be updated.");
    return json({ error: "course_award_unavailable" }, 503);
  }
}
