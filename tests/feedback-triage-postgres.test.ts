import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaFeedbackTriageStore } from "../src/lib/feedback-triage-prisma-store.ts";
import { createPrismaFeedbackStore } from "../src/lib/feedback-prisma-store.ts";
import { parseFeedbackQueueFilters } from "../src/lib/feedback-triage-core.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL triage: queue, changes, duplicates, epics, bulk, notes and cleanup", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the feedback triage integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const triage = createPrismaFeedbackTriageStore(db);
  const submit = createPrismaFeedbackStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userIds: string[] = [];
  const epicIds: string[] = [];
  const marker = `T${crypto.randomUUID().slice(0, 8)}`;

  try {
    await db.organization.createMany({ data: [{ id: orgA, slug: orgA, name: "School A" }, { id: orgB, slug: orgB, name: "School B" }] });
    const user = async (organizationId: string) => {
      const created = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name: "Leraar" } });
      userIds.push(created.id);
      await db.organizationMembership.create({ data: { userId: created.id, organizationId, role: "COACH" } });
      return created.id;
    };
    const teacherA = await user(orgA);
    const teacherB = await user(orgB);
    const admin = (await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name: "Muhammet", platformAdmin: true } })).id;
    userIds.push(admin);
    const context = { pagePath: null, userAgent: null, viewport: null, appVersion: null, language: null, theme: null };
    const file = async (userId: string, organizationId: string, title: string, category: "BUG" | "UX" | "QUESTION" = "UX") => {
      const bug = category === "BUG" ? { stepsToReproduce: "1", expected: "a", actual: "b" } : { stepsToReproduce: null, expected: null, actual: null };
      const result = await submit.create({ userId, organizationId, canViewSchool: false }, { category, title: `${marker} ${title}`, description: "d", ...bug, courseId: null, lessonId: null, context });
      assert.equal(result.kind, "created");
      return result.kind === "created" ? result.ticket : (null as never);
    };
    const one = await file(teacherA, orgA, "Opslaan faalt", "BUG");
    const two = await file(teacherA, orgA, "Opslaan traag");
    const three = await file(teacherB, orgB, "Opslaan knop");
    const four = await file(teacherB, orgB, "Vraag over thema", "QUESTION");

    // The queue spans all schools; filters, search and sorting work together.
    const all = await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`q=${marker}`)));
    assert.equal(all.total, 4);
    assert.deepEqual(all.tickets.map((ticket) => ticket.number), [four.number, three.number, two.number, one.number]);
    assert.equal((await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`q=${marker}&school=${orgB}`)))).total, 2);
    assert.equal((await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`q=KD-${one.number}`)))).tickets[0]?.id, one.id);
    assert.equal((await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`q=${marker}&category=QUESTION`)))).total, 1);

    // Status, priority and category changes write the timeline; closing sets closedAt.
    const changed = await triage.change(admin, one.id, { status: "IN_REVIEW", priority: "URGENT" });
    assert.equal(changed.kind, "updated");
    assert.equal(changed.kind === "updated" && changed.ticket.priority, "URGENT");
    assert.ok((await triage.queue(parseFeedbackQueueFilters(new URLSearchParams()))).urgentOpenBugs >= 1);
    const byPriority = await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`q=${marker}&sort=priority`)));
    assert.equal(byPriority.tickets[0]?.id, one.id);
    assert.deepEqual(await triage.change(admin, two.id, { category: "LESSON_CONTENT" }), { kind: "needs_lesson" });
    const delivered = await triage.change(admin, one.id, { status: "DELIVERED" });
    assert.ok(delivered.kind === "updated" && delivered.ticket.closedAt);
    const reopened = await triage.change(admin, one.id, { status: "IN_PROGRESS" });
    assert.ok(reopened.kind === "updated" && reopened.ticket.closedAt === null);
    const timeline = reopened.kind === "updated" ? reopened.ticket.timeline.map((entry) => `${entry.kind}:${entry.toValue}`) : [];
    assert.deepEqual(timeline, ["PRIORITY_CHANGE:URGENT", "STATUS_CHANGE:IN_REVIEW", "STATUS_CHANGE:DELIVERED", "STATUS_CHANGE:IN_PROGRESS"]);

    // Duplicates: not of itself, chains are flattened to the original, no loops.
    assert.deepEqual(await triage.change(admin, two.id, { status: "DUPLICATE", duplicateOfId: two.id }), { kind: "invalid_duplicate" });
    assert.deepEqual(await triage.change(admin, two.id, { status: "DUPLICATE", duplicateOfId: crypto.randomUUID() }), { kind: "invalid_duplicate" });
    await triage.change(admin, three.id, { status: "DUPLICATE", duplicateOfId: two.id });
    const flattened = await triage.change(admin, two.id, { status: "DUPLICATE", duplicateOfId: one.id });
    assert.equal(flattened.kind, "updated");
    assert.equal((await db.feedbackTicket.findUniqueOrThrow({ where: { id: three.id } })).duplicateOfId, one.id, "three now points at the original");
    assert.deepEqual(await triage.change(admin, one.id, { status: "DUPLICATE", duplicateOfId: three.id }), { kind: "invalid_duplicate" }, "no loop");
    const original = await triage.get(one.id);
    assert.deepEqual(original?.duplicates.map((ticket) => ticket.id).sort(), [two.id, three.id].sort());
    // The submitter sees "duplicate of KD-…", the directeur of school B too.
    const forSubmitter = await submit.get({ userId: teacherB, organizationId: orgB, canViewSchool: false }, three.id);
    assert.equal(forSubmitter?.status, "DUPLICATE");
    assert.equal(forSubmitter?.duplicateOfNumber, one.number);
    // Leaving duplicate clears the link.
    const undone = await triage.change(admin, three.id, { status: "NEW" });
    assert.ok(undone.kind === "updated" && undone.ticket.duplicateOfId === null && undone.ticket.closedAt === null);

    // Epics and bulk assignment.
    const epic = await triage.createEpic({ title: `${marker} Opslaan`, description: null, status: "OPEN" });
    epicIds.push(epic.id);
    assert.deepEqual(await triage.bulk(admin, [three.id, crypto.randomUUID()], { epicId: epic.id }).then((r) => r.kind), "not_found");
    assert.deepEqual(await triage.bulk(admin, [three.id], { epicId: crypto.randomUUID() }), { kind: "invalid_epic" });
    assert.deepEqual(await triage.bulk(admin, [one.id, two.id, three.id], { epicId: epic.id, priority: "HIGH" }), { kind: "updated", updated: 3 });
    const [listed] = (await triage.epics()).filter((row) => row.id === epic.id);
    assert.equal(listed?.ticketCount, 3);
    assert.equal(listed?.closedCount, 1, "two is a closed duplicate");
    assert.equal((await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`epic=${epic.id}`)))).total, 3);
    assert.equal((await triage.queue(parseFeedbackQueueFilters(new URLSearchParams(`q=${marker}&epic=none`)))).total, 1);
    assert.equal((await triage.updateEpic(epic.id, { title: `${marker} Opslaan v2`, description: "x", status: "IN_PROGRESS" }))?.status, "IN_PROGRESS");

    // Internal notes stay with the platformbeheerder; reactions reach the submitter.
    assert.ok(await triage.comment(admin, four.id, "Wordt opgepakt", false));
    assert.ok(await triage.comment(admin, four.id, "Hangt samen met KD-1", true));
    const submitterView = await submit.get({ userId: teacherB, organizationId: orgB, canViewSchool: false }, four.id);
    assert.deepEqual(submitterView?.timeline.map((entry) => entry.kind), ["COMMENT"]);
    assert.equal(submitterView?.timeline[0]?.authorIsPlatformAdmin, true);
    assert.deepEqual((await triage.get(four.id))?.timeline.map((entry) => entry.kind), ["COMMENT", "INTERNAL_NOTE"]);

    // Screenshots of tickets closed longer than the cutoff are wiped; the ticket stays.
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const add = await submit.addAttachment({ userId: teacherB, organizationId: orgB, canViewSchool: false }, four.id, { name: "a.png", mediaType: "image/png", bytes: png });
    assert.equal(add.kind, "added");
    await triage.change(admin, four.id, { status: "REJECTED" });
    assert.equal(await triage.purgeAttachments(new Date(Date.now() - 60_000)), 0, "closed too recently");
    await db.feedbackTicket.update({ where: { id: four.id }, data: { closedAt: new Date("2026-01-01T00:00:00Z") } });
    assert.ok(await triage.purgeAttachments(new Date("2026-06-12T00:00:00Z")) >= 1);
    assert.equal((await triage.get(four.id))?.attachments.length, 0);

    // Delete a ticket.
    assert.equal(await triage.deleteTicket(four.id), true);
    assert.equal(await triage.deleteTicket(four.id), false);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    if (epicIds.length) await db.feedbackEpic.deleteMany({ where: { id: { in: epicIds } } });
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
