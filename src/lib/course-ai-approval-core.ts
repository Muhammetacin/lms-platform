import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import { isCourseId } from "./course-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * A course that contains AI-generated content (an AI course outline, an applied AI quiz or AI task)
 * can only be published after a school administrator has approved it. New AI content resets the approval.
 */

export type CourseAiApproval = {
  aiContent: boolean;
  approvedAt: Date | null;
  approvedByName: string | null;
};

export type CourseAiApprovalChange = "changed" | "course_not_found" | "no_ai_content" | "published_course_structure_locked";

export interface CourseAiApprovalStore {
  get(organizationId: string, courseId: string): Promise<CourseAiApproval | null>;
  /** approve=false withdraws the approval. Draft courses with AI content only. */
  set(organizationId: string, courseId: string, userId: string, approve: boolean): Promise<CourseAiApprovalChange>;
}

/** Who may approve: school administrators and the director. */
export const courseAiApprovalPermission: OrganizationPermission = "MANAGE_ORGANIZATION_SETTINGS";

type Dependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  getStore(): Promise<CourseAiApprovalStore>;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const changeStatus: Record<Exclude<CourseAiApprovalChange, "changed">, number> = {
  course_not_found: 404,
  no_ai_content: 409,
  published_course_structure_locked: 409,
};

const emptyBody = (value: unknown) =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0;

export function createCourseAiApprovalHandlers(dependencies: Dependencies) {
  async function change(request: Request, courseId: string, approve: boolean) {
    if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      await dependencies.requirePermission(tenant.organizationId, courseAiApprovalPermission);
      if (!isCourseId(courseId)) return json({ error: "course_not_found" }, 404);
      if (!emptyBody(await dependencies.readBody(request))) return json({ error: "invalid_request" }, 400);
      const store = await dependencies.getStore();
      const result = await store.set(tenant.organizationId, courseId, tenant.userId, approve);
      if (result !== "changed") return json({ error: result }, changeStatus[result]);
      return json({ approval: await store.get(tenant.organizationId, courseId) });
    } catch (error) {
      if (error instanceof AuthorizationError || error instanceof TenantContextError) {
        return json({ error: error.code }, error.status);
      }
      logFailure("Course AI approval could not be changed.", error);
      return json({ error: "course_ai_approval_unavailable" }, 503);
    }
  }
  return {
    POST: (request: Request, courseId: string) => change(request, courseId, true),
    DELETE: (request: Request, courseId: string) => change(request, courseId, false),
  };
}
