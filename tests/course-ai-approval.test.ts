import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError, type OrganizationPermission } from "../src/lib/authorization-core.ts";
import {
  createCourseAiApprovalHandlers,
  type CourseAiApproval,
  type CourseAiApprovalChange,
  type CourseAiApprovalStore,
} from "../src/lib/course-ai-approval-core.ts";
import { mapPublishIssues } from "../src/lib/course-builder-ui-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef";
const courseId = "2efc943b-32ac-4af9-8db7-8d5bfa9cc6aa";

class Store implements CourseAiApprovalStore {
  state: CourseAiApproval = { aiContent: true, approvedAt: null, approvedByName: null };
  result: CourseAiApprovalChange = "changed";
  calls: Array<[string, boolean]> = [];
  async get() { return this.state; }
  async set(_org: string, _course: string, user: string, approve: boolean) {
    this.calls.push([user, approve]);
    if (this.result === "changed") this.state = { ...this.state, approvedAt: approve ? new Date(0) : null, approvedByName: approve ? "Beheerder" : null };
    return this.result;
  }
}

function handlers(store: Store, role: TenantContext["role"]) {
  const levels = { MEMBER: 1, COACH: 2, ADMIN: 3, OWNER: 4 } as const;
  return createCourseAiApprovalHandlers({
    requireTenantContext: async () => ({ userId, organizationId, role }),
    requirePermission: async (_org: string, permission: OrganizationPermission) => {
      const needed = permission === "MANAGE_ORGANIZATION_SETTINGS" ? 3 : 2;
      if (levels[role] < needed) throw new AuthorizationError("forbidden");
    },
    getStore: async () => store,
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
}

const request = (body: unknown = {}) => new Request("https://lms.test", { method: "POST", body: JSON.stringify(body) });

test("only school administrators and the director approve AI courses", async () => {
  for (const role of ["MEMBER", "COACH"] as const) {
    const store = new Store();
    assert.equal((await handlers(store, role).POST(request(), courseId)).status, 403);
    assert.deepEqual(store.calls, []);
  }
  for (const role of ["ADMIN", "OWNER"] as const) {
    const store = new Store();
    const response = await handlers(store, role).POST(request(), courseId);
    assert.equal(response.status, 200);
    assert.deepEqual(store.calls, [[userId, true]]);
    assert.equal(((await response.json()) as { approval: { approvedByName: string } }).approval.approvedByName, "Beheerder");
  }
});

test("approval requests are validated", async () => {
  const store = new Store();
  assert.equal((await handlers(store, "ADMIN").POST(request({ approve: true }), courseId)).status, 400);
  assert.equal((await handlers(store, "ADMIN").POST(request(), "nope")).status, 404);
  assert.equal((await handlers(store, "ADMIN").DELETE(request(), courseId)).status, 200);
  assert.deepEqual(store.calls, [[userId, false]]);
  store.result = "no_ai_content";
  assert.equal((await handlers(store, "ADMIN").POST(request(), courseId)).status, 409);
  store.result = "published_course_structure_locked";
  assert.equal((await handlers(store, "ADMIN").POST(request(), courseId)).status, 409);
});

test("the publish panel explains a missing AI approval", () => {
  const body = { error: "course_not_publishable", issues: [{ code: "ai_approval_required" }], truncated: false };
  const mapped = mapPublishIssues(body, { courseId, status: "DRAFT", publishedAt: null, modules: [] }, "nl");
  assert.match(mapped.messages[0]!, /schoolbeheerder moet de cursus eerst goedkeuren/);
  assert.match(mapPublishIssues(body, { courseId, status: "DRAFT", publishedAt: null, modules: [] }, "tr").messages[0]!, /okul yöneticisinin/);
});
