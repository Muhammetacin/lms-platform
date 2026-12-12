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

test("teachers and up submit feedback; only the directeur reads the whole school", async () => {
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
