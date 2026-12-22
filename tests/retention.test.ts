import assert from "node:assert/strict";
import test from "node:test";
import {
  formatRetentionReport,
  isDeletionSoon,
  retentionCutoffs,
  scheduledDeletionDate,
} from "../src/lib/retention-core.ts";

test("a deactivated member is scheduled for deletion 12 calendar months later; an active one never", () => {
  assert.equal(scheduledDeletionDate(null), null);
  assert.equal(scheduledDeletionDate(new Date("2026-03-15T10:00:00.000Z"))?.toISOString(), "2027-03-15T10:00:00.000Z");
});

test("the school is warned 30 days ahead, also for overdue deletions", () => {
  const now = new Date("2027-01-01T00:00:00.000Z");
  assert.equal(isDeletionSoon(null, now), false);
  assert.equal(isDeletionSoon(new Date("2027-01-31T00:00:00.000Z"), now), true);
  assert.equal(isDeletionSoon(new Date("2027-02-01T00:00:00.000Z"), now), false);
  assert.equal(isDeletionSoon(new Date("2026-12-01T00:00:00.000Z"), now), true);
});

test("retention cutoffs follow the approved terms", () => {
  const now = new Date("2027-06-30T12:00:00.000Z");
  const cutoffs = retentionCutoffs(now);
  assert.equal(cutoffs.inactiveMembers.toISOString(), "2026-06-30T12:00:00.000Z");
  assert.equal(cutoffs.feedbackTickets.toISOString(), "2025-06-30T12:00:00.000Z");
  assert.equal(cutoffs.aiGenerations.toISOString(), "2026-06-30T12:00:00.000Z");
  assert.equal(cutoffs.aiProposals.toISOString(), "2027-05-31T12:00:00.000Z");
  assert.equal(cutoffs.sessions.toISOString(), now.toISOString());
  assert.equal(cutoffs.invitations.toISOString(), "2027-05-31T12:00:00.000Z");
  assert.equal(cutoffs.resetLinks.toISOString(), "2027-06-29T12:00:00.000Z");
});

test("the report only contains counts", () => {
  const report = formatRetentionReport({ inactiveMembers: 2, deletedAccounts: 1, feedbackTickets: 0, aiGenerations: 3, aiProposals: 2, sessions: 4, invitations: 5, resetLinks: 6, loginAttempts: 7 }, true);
  assert.match(report, /^Would remove 2 membership\(s\).*\(1 account\(s\)/);
  assert.equal(report.trim().split("\n").length, 8);
  assert.match(report, /Would clear 2 AI proposal\(s\) not added within 30 days/);
  assert.doesNotMatch(report, /@/);
});
