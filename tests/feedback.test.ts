import assert from "node:assert/strict";
import test from "node:test";
import { ORGANIZATION_PERMISSION_ROLES, requireOrganizationPermission, AuthorizationError, type AuthorizationStore } from "../src/lib/authorization-core.ts";
import { FeedbackCategory, FeedbackPriority, FeedbackStatus } from "../src/generated/prisma/enums.ts";
import {
  FEEDBACK_ATTACHMENT_RETENTION_MONTHS,
  FEEDBACK_LIMITS,
  feedbackAttachmentCutoff,
  feedbackCategories,
  feedbackCategoryLabel,
  feedbackPriorities,
  feedbackPriorityLabel,
  feedbackStatusLabel,
  feedbackStatuses,
  feedbackStatusTone,
  feedbackTicketCode,
  isClosedFeedbackStatus,
} from "../src/lib/feedback-core.ts";

test("the shared lists match the database enums", () => {
  assert.deepEqual([...feedbackCategories], Object.values(FeedbackCategory));
  assert.deepEqual([...feedbackStatuses], Object.values(FeedbackStatus));
  assert.deepEqual([...feedbackPriorities], Object.values(FeedbackPriority));
});

test("every category, status and priority has a Dutch and Turkish label", () => {
  for (const language of ["nl", "tr"] as const) {
    for (const value of feedbackCategories) assert.ok(feedbackCategoryLabel(value, language));
    for (const value of feedbackStatuses) assert.ok(feedbackStatusLabel(value, language));
    for (const value of feedbackPriorities) assert.ok(feedbackPriorityLabel(value, language));
  }
  assert.equal(feedbackCategoryLabel("LESSON_CONTENT", "nl"), "Fout in lesinhoud");
  assert.equal(feedbackStatusLabel("IN_REVIEW", "tr"), "İnceleniyor");
  assert.equal(feedbackStatusTone("DELIVERED"), "positive");
  assert.equal(feedbackStatusTone("REJECTED"), "negative");
});

test("ticket codes, closed statuses and the agreed limits", () => {
  assert.equal(feedbackTicketCode(7), "KD-0007");
  assert.equal(feedbackTicketCode(12345), "KD-12345");
  assert.deepEqual(feedbackStatuses.filter(isClosedFeedbackStatus), ["DELIVERED", "REJECTED", "DUPLICATE"]);
  assert.equal(FEEDBACK_LIMITS.attachmentMaxBytes, 5 * 1024 * 1024);
  assert.equal(FEEDBACK_LIMITS.attachmentsPerTicket, 5);
  assert.equal(FEEDBACK_ATTACHMENT_RETENTION_MONTHS, 6);
  assert.equal(feedbackAttachmentCutoff(new Date("2026-12-12T10:00:00.000Z")).toISOString(), "2026-06-12T10:00:00.000Z");
});

test("teachers and up submit feedback; only the directeur reads reports", async () => {
  assert.equal(ORGANIZATION_PERMISSION_ROLES.SUBMIT_FEEDBACK, "COACH");
  assert.equal(ORGANIZATION_PERMISSION_ROLES.VIEW_SCHOOL_FEEDBACK, "OWNER");
  const organizationId = "11111111-1111-4111-8111-111111111111";
  const user = { id: "22222222-2222-4222-8222-222222222222", email: "x@example.test", name: null };
  const allowed = async (role: "MEMBER" | "COACH" | "ADMIN" | "OWNER", permission: "SUBMIT_FEEDBACK" | "VIEW_SCHOOL_FEEDBACK") => {
    const store: AuthorizationStore = { findOrganizationRole: async () => role };
    try {
      await requireOrganizationPermission(user, organizationId, permission, store);
      return true;
    } catch (error) {
      assert.ok(error instanceof AuthorizationError);
      return false;
    }
  };
  assert.deepEqual(await Promise.all((["MEMBER", "COACH", "ADMIN", "OWNER"] as const).map((role) => allowed(role, "SUBMIT_FEEDBACK"))), [false, true, true, true]);
  assert.deepEqual(await Promise.all((["MEMBER", "COACH", "ADMIN", "OWNER"] as const).map((role) => allowed(role, "VIEW_SCHOOL_FEEDBACK"))), [false, false, false, true]);
});

// --- LMS-143: indienen, reacties en screenshots -------------------------------------------

import {
  createFeedbackHandlers,
  feedbackAttachmentHeaders,
  feedbackAttachmentName,
  feedbackPagePath,
  parseFeedbackComment,
  parseFeedbackInput,
  type FeedbackDependencies,
  type FeedbackStore,
  type FeedbackTicketView,
  type FeedbackViewer,
} from "../src/lib/feedback-core.ts";
import { createFeedbackEmail } from "../src/lib/feedback-email.ts";

const lessonId = "33333333-3333-4333-8333-333333333333";

test("a new ticket is validated per category", () => {
  const base = { category: "QUESTION", title: "  Hoe  werkt  dit? ", description: "Regel 1\r\nRegel 2" };
  const question = parseFeedbackInput(base);
  assert.equal(question?.title, "Hoe werkt dit?");
  assert.equal(question?.description, "Regel 1\nRegel 2");
  assert.equal(question?.stepsToReproduce, null);

  // A bug needs steps, expected and actual result.
  assert.equal(parseFeedbackInput({ ...base, category: "BUG" }), null);
  assert.equal(parseFeedbackInput({ ...base, category: "BUG", stepsToReproduce: "1", expected: "a" }), null);
  const bug = parseFeedbackInput({ ...base, category: "BUG", stepsToReproduce: "1. Klik", expected: "Opslaan", actual: "Niets" });
  assert.equal(bug?.actual, "Niets");
  // Bug fields are dropped on other categories.
  assert.equal(parseFeedbackInput({ ...base, stepsToReproduce: "x", expected: "y", actual: "z" })?.actual, null);

  // An error in lesson content needs a lesson.
  assert.equal(parseFeedbackInput({ ...base, category: "LESSON_CONTENT" }), null);
  assert.equal(parseFeedbackInput({ ...base, category: "LESSON_CONTENT", lessonId: "les-1" }), null);
  assert.equal(parseFeedbackInput({ ...base, category: "LESSON_CONTENT", lessonId })?.lessonId, lessonId);

  for (const broken of [
    null, [], { ...base, extra: 1 }, { ...base, category: "OTHER" }, { ...base, title: "" },
    { ...base, title: "x".repeat(121) }, { ...base, description: "x".repeat(5001) }, { ...base, description: "a\u0000b" },
    { ...base, courseId: 12 },
  ]) {
    assert.equal(parseFeedbackInput(broken), null, JSON.stringify(broken));
  }
});

test("context is best effort and keeps only the page path", () => {
  const input = parseFeedbackInput({
    category: "UX", title: "t", description: "d",
    context: { pagePath: "/admin/courses/abc?token=geheim#x", userAgent: "Mozilla/5.0", viewport: "1440x900", appVersion: "v1.1.1", language: "tr", theme: "mor-dark" },
  });
  assert.deepEqual(input?.context, { pagePath: "/admin/courses/abc", userAgent: "Mozilla/5.0", viewport: "1440x900", appVersion: "v1.1.1", language: "tr", theme: "mor-dark" });
  const junk = parseFeedbackInput({ category: "UX", title: "t", description: "d", context: { pagePath: "https://evil.test/x", viewport: "groot", language: "en", appVersion: 3 } });
  assert.deepEqual(junk?.context, { pagePath: null, userAgent: null, viewport: null, appVersion: null, language: null, theme: null });
  assert.equal(feedbackPagePath("//evil.test"), null);
  assert.equal(feedbackPagePath("/learn/courses/<script>"), null);
});

test("comments, file names and private headers", () => {
  assert.equal(parseFeedbackComment({ body: "  Ook op mijn tablet " }), "Ook op mijn tablet");
  assert.equal(parseFeedbackComment({ body: "" }), null);
  assert.equal(parseFeedbackComment({ body: "x".repeat(3001) }), null);
  assert.equal(parseFeedbackComment({ body: "ok", extra: true }), null);
  assert.equal(feedbackAttachmentName("C:\\fakepath\\scherm\"1\".png", "image/png"), "scherm1.png");
  assert.equal(feedbackAttachmentName(null, "image/webp"), "screenshot.webp");
  const headers = feedbackAttachmentHeaders({ name: "scherm ı.png", mediaType: "image/png" });
  assert.equal(headers["Cache-Control"], "private, no-store");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.match(headers["Content-Security-Policy"], /default-src 'none'/);
  assert.equal(headers["Content-Disposition"], "inline; filename*=UTF-8''scherm%20%C4%B1.png");
});

class Forbidden extends Error {}

function harness(options: { role?: "MEMBER" | "COACH" | "OWNER"; trusted?: boolean; store?: Partial<FeedbackStore> } = {}) {
  const calls: Array<{ method: string; viewer: FeedbackViewer; args: unknown[] }> = [];
  const record = (method: string) => async (viewer: FeedbackViewer, ...args: unknown[]) => {
    calls.push({ method, viewer, args });
    return (options.store as Record<string, (...a: unknown[]) => unknown> | undefined)?.[method]?.(viewer, ...args);
  };
  const store = new Proxy({} as FeedbackStore, { get: (_target, method: string) => (method === "then" ? undefined : record(method)) });
  const role = options.role ?? "COACH";
  const notified: FeedbackTicketView[] = [];
  const dependencies: FeedbackDependencies = {
    requireTenantContext: async () => ({ userId: "u1", organizationId: "o1", role }),
    requirePermission: async () => { if (role === "MEMBER") throw new Forbidden(); },
    hasPermission: async () => role === "OWNER",
    getStore: async () => store,
    isTrustedRequest: () => options.trusted ?? true,
    readBody: async (request) => request.json(),
    readUpload: async (request, limit) => {
      const bytes = new Uint8Array(await request.arrayBuffer());
      return bytes.byteLength > limit ? null : bytes;
    },
    detectImageType: (bytes) => (bytes[0] === 137 ? "image/png" : null),
    accessErrorStatus: (error) => (error instanceof Forbidden ? { status: 403, code: "forbidden" } : null),
    notifyCreated: (_viewer, ticket) => { notified.push(ticket); },
  };
  return { handlers: createFeedbackHandlers(dependencies), calls, notified };
}

const ticketId = "44444444-4444-4444-8444-444444444444";
const attachmentId = "55555555-5555-4555-8555-555555555555";
const post = (body: unknown) => new Request("https://kademe.test/api/feedback", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const upload = (bytes: Uint8Array<ArrayBuffer>, type = "image/png") => new Request(`https://kademe.test/api/feedback/${ticketId}/attachments?name=a.png`, { method: "POST", body: bytes, headers: { "content-type": type } });

test("learners cannot file or read tickets; teachers can", async () => {
  const learner = harness({ role: "MEMBER" });
  assert.equal((await learner.handlers.create(post({ category: "QUESTION", title: "t", description: "d" }))).status, 403);
  assert.equal((await learner.handlers.list(new Request("https://kademe.test/api/feedback"))).status, 403);
  assert.equal(learner.calls.length, 0);

  const teacher = harness({ store: { create: async () => ({ kind: "created", ticket: { id: ticketId } }) as never } });
  const created = await teacher.handlers.create(post({ category: "QUESTION", title: "t", description: "d" }));
  assert.equal(created.status, 201);
  assert.deepEqual(teacher.calls[0]?.viewer, { userId: "u1", organizationId: "o1", canViewSchool: false });
  assert.equal(teacher.notified.length, 1);
  assert.equal((await teacher.handlers.create(post({ category: "BUG", title: "t", description: "d" }))).status, 400);
  assert.equal((await harness({ trusted: false }).handlers.create(post({ category: "QUESTION", title: "t", description: "d" }))).status, 403);
});

test("support gets a mail about a new ticket, without what the reporter wrote", async () => {
  const refused = harness({ store: { create: async () => ({ kind: "invalid_course" }) } });
  assert.equal((await refused.handlers.create(post({ category: "QUESTION", title: "t", description: "d" }))).status, 422);
  assert.equal(refused.notified.length, 0);

  const ticket = { number: 7, category: "BUG", title: "Ayşe kan niet inloggen", authorName: "Meester Can" } as FeedbackTicketView;
  const mail = createFeedbackEmail(ticket, "School <A>", "https://app.kademe.test", "support@kademe.test");
  assert.equal(mail.to, "support@kademe.test");
  assert.equal(mail.subject, "Nieuwe melding KD-0007: Bug");
  assert.match(mail.text, /https:\/\/app\.kademe\.test\/feedback\?q=KD-0007/);
  assert.match(mail.html, /School &lt;A&gt;/);
  assert.doesNotMatch(JSON.stringify(mail), /Ayşe|Can/);
});

test("teachers follow and answer their own reports; only the directeur reads the school (v1.5.4)", async () => {
  const teacher = harness({ store: {
    list: async () => [], get: async () => null, readAttachment: async () => null,
    addComment: async () => ({ kind: "not_found" }), deleteAttachment: async () => "deleted",
  } });
  assert.equal((await teacher.handlers.list(new Request("https://kademe.test/api/feedback?scope=school"))).status, 403);
  assert.equal(teacher.calls.length, 0);
  assert.equal((await teacher.handlers.list(new Request("https://kademe.test/api/feedback"))).status, 200);
  assert.deepEqual(teacher.calls[0]?.args, ["mine"]);
  // Someone else's report: the store hides it, so it looks like it does not exist.
  assert.equal((await teacher.handlers.get(new Request("https://kademe.test/x"), ticketId)).status, 404);
  assert.equal((await teacher.handlers.download(new Request("https://kademe.test/x"), ticketId, attachmentId)).status, 404);
  const comment = new Request("https://kademe.test/x", { method: "POST", body: JSON.stringify({ body: "Hallo" }), headers: { "content-type": "application/json" } });
  assert.equal((await teacher.handlers.comment(comment, ticketId)).status, 404);
  assert.equal((await teacher.handlers.removeAttachment(new Request("https://kademe.test/x", { method: "DELETE", headers: { "content-type": "application/json" } }), ticketId, attachmentId)).status, 204);
  assert.ok(teacher.calls.every((call) => call.viewer.canViewSchool === false));

  const learner = harness({ role: "MEMBER" });
  assert.equal((await learner.handlers.get(new Request("https://kademe.test/x"), ticketId)).status, 403);
  assert.equal(learner.calls.length, 0);

  const director = harness({ role: "OWNER", store: { list: async () => [] } });
  assert.equal((await director.handlers.list(new Request("https://kademe.test/api/feedback"))).status, 200);
  assert.deepEqual(director.calls[0]?.args, ["mine"]);
  assert.equal((await director.handlers.list(new Request("https://kademe.test/api/feedback?scope=school"))).status, 200);
  assert.deepEqual(director.calls[1]?.args, ["school"]);
  assert.equal(director.calls[1]?.viewer.canViewSchool, true);
});

test("screenshots are checked on type and size before they reach the store", async () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ok = harness({ store: { addAttachment: async () => ({ kind: "added", attachment: { id: attachmentId } }) as never } });
  assert.equal((await ok.handlers.upload(upload(png), ticketId)).status, 201);
  assert.equal((ok.calls[0]?.args[1] as { name: string }).name, "a.png");
  assert.equal((await ok.handlers.upload(upload(png, "image/svg+xml"), ticketId)).status, 415);
  assert.equal((await ok.handlers.upload(upload(new Uint8Array([1, 2, 3])), ticketId)).status, 415, "content must match the type");
  assert.equal((await ok.handlers.upload(upload(new Uint8Array(5 * 1024 * 1024 + 1).fill(137)), ticketId)).status, 413);
  assert.equal((await ok.handlers.upload(upload(png), "geen-id")).status, 404);
  assert.equal(ok.calls.length, 1);

  for (const [kind, status] of [["too_many", 409], ["closed", 409], ["forbidden", 403], ["not_found", 404]] as const) {
    const refused = harness({ store: { addAttachment: async () => ({ kind }) } });
    assert.equal((await refused.handlers.upload(upload(png), ticketId)).status, status, kind);
  }
});

test("downloads are private and unknown files are 404", async () => {
  const found = harness({ role: "OWNER", store: { readAttachment: async () => ({ name: "a.png", mediaType: "image/png", bytes: new Uint8Array([137]) }) } });
  const response = await found.handlers.download(new Request("https://kademe.test/x"), ticketId, attachmentId);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("content-type"), "image/png");
  const missing = harness({ role: "OWNER", store: { readAttachment: async () => null } });
  assert.equal((await missing.handlers.download(new Request("https://kademe.test/x"), ticketId, attachmentId)).status, 404);
});

test("comments map store refusals", async () => {
  const request = () => new Request("https://kademe.test/x", { method: "POST", body: JSON.stringify({ body: "Hallo" }), headers: { "content-type": "application/json" } });
  assert.equal((await harness({ role: "OWNER", store: { addComment: async () => ({ kind: "forbidden" }) } }).handlers.comment(request(), ticketId)).status, 403);
  assert.equal((await harness({ role: "OWNER", store: { addComment: async () => ({ kind: "not_found" }) } }).handlers.comment(request(), ticketId)).status, 404);
  assert.equal((await harness({ role: "OWNER", store: { addComment: async () => ({ kind: "added", entry: {} }) as never } }).handlers.comment(request(), ticketId)).status, 201);
});
