import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError, type OrganizationPermission } from "../src/lib/authorization-core.ts";
import {
  aiProposalKind,
  aiProposalOptions,
  aiProposalStatus,
  createAiProposalHandlers,
  type AiProposalRecord,
  type AiProposalStore,
} from "../src/lib/ai-proposals-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "6f1b7c55-0c7a-4d31-9d0f-6f2b7f3e9a10";
const teacher = "1f6c9a3e-1d47-4b1c-8c0e-7a7d3c2b9e01";
const colleague = "2a7d0b4f-2e58-4c2d-9d1f-8b8e4d3c0f02";
const now = new Date("2026-12-22T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const target = { courseId: "3b8e1c50-3f69-4d3e-8e20-9c9f5e4d1a03", courseTitle: "Geschiedenis", lessonId: "4c9f2d61-4a7a-4e4f-9f31-0d0a6f5e2b04", lessonTitle: "De Zijderoute" };

function record(id: string, data: Partial<AiProposalRecord>): AiProposalRecord {
  return {
    id,
    userId: teacher,
    authorName: "Elif Kaya",
    kind: "QUIZ",
    status: "DRAFT",
    request: { questionCount: 8, language: "nl", quizLessonId: target.lessonId },
    output: { questions: [{ prompt: "Wat?" }] },
    createdAt: daysAgo(1),
    target,
    ...data,
  };
}

const ids = {
  mine: "5d0a3e72-5b8b-4f50-8a42-1e1b7a6f3c05",
  colleague: "6e1b4f83-6c9c-4a61-9b53-2f2c8b7a4d06",
  old: "7f2c5a94-7dad-4b72-8c64-3a3d9c8b5e07",
  oldAdded: "8a3d6ba5-8ebe-4c83-9d75-4b4e0d9c6f08",
  course: "9b4e7cb6-9fcf-4d94-8e86-5c5f1e0d7a09",
};

class MemoryProposalStore implements AiProposalStore {
  rows = [
    record(ids.mine, {}),
    record(ids.colleague, { userId: colleague, authorName: "Murat Şahin", request: { kind: "CROSSWORD", quizLessonId: target.lessonId } }),
    record(ids.old, { createdAt: daysAgo(31) }),
    record(ids.oldAdded, { createdAt: daysAgo(90), status: "APPLIED", kind: "TASK" }),
    record(ids.course, { userId: colleague, authorName: "Murat Şahin", kind: "COURSE", status: "APPLIED", request: { topic: "Tarih", secret: "x" }, output: { title: "Tarih ve kültür" }, target: null }),
  ];
  discarded: string[] = [];

  async list(_organizationId: string, query: { authorId: string | null; since: Date; limit: number }) {
    // The real store also returns old rows; the core must still hide proposals older than 30 days.
    return this.rows.filter((row) => !query.authorId || row.userId === query.authorId);
  }
  async get(_organizationId: string, id: string) { return this.rows.find((row) => row.id === id) ?? null; }
  async discard(_organizationId: string, id: string) {
    const row = this.rows.find((candidate) => candidate.id === id && candidate.status === "DRAFT");
    if (!row) return false;
    row.status = "DISCARDED";
    row.output = null;
    this.discarded.push(id);
    return true;
  }
}

function handlers(store: MemoryProposalStore, role: TenantContext["role"], { userId = teacher, trusted = true } = {}) {
  const rank = { MEMBER: 1, COACH: 2, ADMIN: 3, OWNER: 4 };
  return createAiProposalHandlers({
    requireTenantContext: async () => ({ userId, organizationId, role }),
    requirePermission: async (_organization: string, permission: OrganizationPermission) => {
      if (permission !== "MANAGE_COURSES" || rank[role] < rank.COACH) throw new AuthorizationError("forbidden");
    },
    getStore: async () => store,
    now: () => now,
    isTrustedRequest: () => trusted,
  });
}

const listRequest = (status?: string) => new Request(`https://lms.test/api/organizations/ai-generations${status ? `?status=${status}` : ""}`);
const post = () => new Request("https://lms.test/x", { method: "POST" });

test("kind and status follow the stored generation", () => {
  assert.equal(aiProposalKind({ kind: "QUIZ", request: { kind: "EXAM" } }), "EXAM");
  assert.equal(aiProposalKind({ kind: "QUIZ", request: { kind: "BOGUS" } }), "QUIZ");
  assert.equal(aiProposalKind({ kind: "COURSE", request: {} }), "COURSE");
  assert.equal(aiProposalStatus({ kind: "COURSE", status: "APPLIED" }), "course_created");
  assert.equal(aiProposalStatus({ kind: "TASK", status: "APPLIED" }), "applied");
  assert.equal(aiProposalStatus({ kind: "QUIZ", status: "DRAFT" }), "review");
  assert.deepEqual(aiProposalOptions({ questionCount: 8, quizLessonId: "x", documentName: "geheim.pdf" }), { questionCount: 8 });
});

test("a teacher sees only their own proposals from the last 30 days and everything they added", async () => {
  const response = await handlers(new MemoryProposalStore(), "COACH").list(listRequest());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.proposals.map((proposal: { id: string }) => proposal.id), [ids.mine, ids.oldAdded]);
  assert.deepEqual(body.counts, { all: 2, review: 1, applied: 1 });
  assert.equal(body.proposals[0].title, "De Zijderoute");
  assert.equal(body.proposals[0].mine, true);
  // Nothing about cost, tokens or the model leaves the server.
  assert.doesNotMatch(JSON.stringify(body), /cost|token|model|claude/i);
});

test("the schoolbeheerder and directeur see every proposal of the school, filtered by status", async () => {
  for (const role of ["ADMIN", "OWNER"] as const) {
    const body = await (await handlers(new MemoryProposalStore(), role).list(listRequest())).json();
    assert.deepEqual(body.proposals.map((proposal: { id: string }) => proposal.id), [ids.mine, ids.colleague, ids.oldAdded, ids.course], role);
    assert.deepEqual(body.counts, { all: 4, review: 2, applied: 2 }, role);
    const course = body.proposals.find((proposal: { id: string }) => proposal.id === ids.course);
    assert.equal(course.title, "Tarih ve kültür");
    assert.equal(course.status, "course_created");
    assert.equal(body.proposals.find((proposal: { id: string }) => proposal.id === ids.colleague).kind, "CROSSWORD");
    const review = await (await handlers(new MemoryProposalStore(), role).list(listRequest("review"))).json();
    assert.deepEqual(review.proposals.map((proposal: { id: string }) => proposal.id), [ids.mine, ids.colleague], role);
  }
});

test("learners cannot read proposals", async () => {
  assert.equal((await handlers(new MemoryProposalStore(), "MEMBER").list(listRequest())).status, 403);
  assert.equal((await handlers(new MemoryProposalStore(), "MEMBER").get(listRequest(), ids.mine)).status, 403);
});

test("a proposal opens for its author or a manager, with only the teacher's choices", async () => {
  const store = new MemoryProposalStore();
  const own = await handlers(store, "COACH").get(listRequest(), ids.mine);
  assert.equal(own.status, 200);
  const { proposal } = await own.json();
  assert.deepEqual(proposal.options, { questionCount: 8, language: "nl" });
  assert.deepEqual(proposal.output, { questions: [{ prompt: "Wat?" }] });
  // A colleague's proposal, an old proposal and an unknown id all look the same to a teacher.
  assert.equal((await handlers(store, "COACH").get(listRequest(), ids.colleague)).status, 404);
  assert.equal((await handlers(store, "COACH").get(listRequest(), ids.old)).status, 404);
  assert.equal((await handlers(store, "COACH").get(listRequest(), "not-an-id")).status, 404);
  assert.equal((await handlers(store, "ADMIN").get(listRequest(), ids.colleague)).status, 200);
  const course = await (await handlers(store, "OWNER").get(listRequest(), ids.course)).json();
  assert.deepEqual(course.proposal.options, { topic: "Tarih" });
});

test("only a proposal still waiting for review can be thrown away, by its author or a manager", async () => {
  const store = new MemoryProposalStore();
  assert.equal((await handlers(store, "COACH", { trusted: false }).discard(post(), ids.mine)).status, 403);
  assert.equal((await handlers(store, "COACH").discard(post(), ids.colleague)).status, 404);
  assert.equal((await handlers(store, "COACH").discard(post(), ids.oldAdded)).status, 404);
  assert.equal((await handlers(store, "COACH").discard(post(), ids.old)).status, 404);
  assert.equal((await handlers(store, "COACH").discard(post(), ids.mine)).status, 200);
  assert.equal((await handlers(store, "ADMIN").discard(post(), ids.colleague)).status, 200);
  assert.deepEqual(store.discarded, [ids.mine, ids.colleague]);
  const { proposal } = await (await handlers(store, "COACH").get(listRequest(), ids.mine)).json();
  assert.equal(proposal.status, "discarded");
  assert.equal(proposal.output, null);
});
