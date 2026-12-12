import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

async function rejects(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error: unknown) => pattern.test(String((error as Error)?.message ?? error)));
}

test("PostgreSQL stores feedback tickets with private screenshots, timeline and guards", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the feedback integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const orgId = crypto.randomUUID();
  const userIds: string[] = [];
  let epicId: string | null = null;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    await db.organization.create({ data: { id: orgId, slug: orgId, name: "Weekendschool" } });
    const teacher = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name: "Leraar" } });
    userIds.push(teacher.id);
    await db.organizationMembership.create({ data: { userId: teacher.id, organizationId: orgId, role: "COACH" } });
    const course = await db.course.create({ data: { organizationId: orgId, title: "Koran 1" } });
    const courseModule = await db.courseModule.create({ data: { organizationId: orgId, courseId: course.id, title: "Module", position: 1 } });
    const lesson = await db.lesson.create({ data: { organizationId: orgId, moduleId: courseModule.id, title: "Les 1", type: "TEXT", position: 1 } });

    const base = { organizationId: orgId, authorUserId: teacher.id, authorRole: "COACH" as const, description: "Beschrijving" };
    const bug = await db.feedbackTicket.create({ data: { ...base, category: "BUG", title: "Knop werkt niet", stepsToReproduce: "1. Klik", expected: "Opslaan", actual: "Niets" } });
    const content = await db.feedbackTicket.create({ data: { ...base, category: "LESSON_CONTENT", title: "Typfout in les", courseId: course.id, lessonId: lesson.id, courseTitleSnapshot: course.title, lessonTitleSnapshot: lesson.title } });
    assert.equal(bug.status, "NEW");
    assert.equal(bug.priority, null);
    assert.ok(content.number > bug.number, "ticket numbers increase");

    // Screenshots: only PNG/JPEG/WEBP, size must match the bytes and stay within 5 MB.
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
    await db.feedbackAttachment.create({ data: { ticketId: bug.id, name: "scherm.png", mediaType: "image/png", size: png.byteLength, bytes: png, uploadedByUserId: teacher.id } });
    await rejects(db.feedbackAttachment.create({ data: { ticketId: bug.id, name: "x.svg", mediaType: "image/svg+xml", size: png.byteLength, bytes: png } }), /FeedbackAttachment_media_type/);
    await rejects(db.feedbackAttachment.create({ data: { ticketId: bug.id, name: "x.png", mediaType: "image/png", size: 99, bytes: png } }), /FeedbackAttachment_size/);

    // Duplicates and closing stay consistent.
    await rejects(db.feedbackTicket.update({ where: { id: bug.id }, data: { duplicateOfId: bug.id, status: "DUPLICATE", closedAt: new Date() } }), /FeedbackTicket_not_duplicate_of_self/);
    await rejects(db.feedbackTicket.update({ where: { id: bug.id }, data: { duplicateOfId: content.id } }), /FeedbackTicket_duplicate_link_needs_status/);
    await rejects(db.feedbackTicket.update({ where: { id: bug.id }, data: { status: "DELIVERED" } }), /FeedbackTicket_closed_at_matches_status/);
    await rejects(db.feedbackTicket.create({ data: { ...base, category: "QUESTION", title: "x".repeat(121) } }), /FeedbackTicket_title_length/);
    const duplicate = await db.feedbackTicket.update({ where: { id: content.id }, data: { status: "DUPLICATE", duplicateOfId: bug.id, closedAt: new Date() } });
    assert.equal(duplicate.duplicateOfId, bug.id);

    // Epics group tickets; removing an epic keeps its tickets.
    const epic = await db.feedbackEpic.create({ data: { title: "Opslaan verbeteren" } });
    epicId = epic.id;
    await db.feedbackTicket.updateMany({ where: { id: { in: [bug.id, content.id] } }, data: { epicId: epic.id } });
    assert.equal(await db.feedbackTicket.count({ where: { epicId: epic.id } }), 2);

    await db.feedbackComment.createMany({ data: [
      { ticketId: bug.id, authorUserId: teacher.id, kind: "COMMENT", body: "Ook in Chrome" },
      { ticketId: bug.id, kind: "STATUS_CHANGE", fromValue: "NEW", toValue: "IN_REVIEW" },
    ] });

    // A deleted lesson or course leaves the ticket with its title snapshot.
    await db.course.delete({ where: { id: course.id } });
    const afterCourse = await db.feedbackTicket.findUniqueOrThrow({ where: { id: content.id } });
    assert.equal(afterCourse.courseId, null);
    assert.equal(afterCourse.lessonId, null);
    assert.equal(afterCourse.lessonTitleSnapshot, "Les 1");

    // A deleted account keeps the ticket, its comments and screenshots.
    await db.user.delete({ where: { id: teacher.id } });
    userIds.length = 0;
    const orphan = await db.feedbackTicket.findUniqueOrThrow({ where: { id: bug.id }, include: { comments: true, attachments: true } });
    assert.equal(orphan.authorUserId, null);
    assert.equal(orphan.comments.length, 2);
    assert.equal(orphan.attachments[0]?.uploadedByUserId, null);
    await db.feedbackTicket.delete({ where: { id: bug.id } });
    assert.equal(await db.feedbackAttachment.count({ where: { ticketId: bug.id } }), 0);
    assert.equal(await db.feedbackComment.count({ where: { ticketId: bug.id } }), 0);
    // Deleting the original keeps the duplicate (link becomes empty, status stays).
    const stillDuplicate = await db.feedbackTicket.findUniqueOrThrow({ where: { id: content.id } });
    assert.equal(stillDuplicate.duplicateOfId, null);
    assert.equal(stillDuplicate.status, "DUPLICATE");

    // Removing a school removes its tickets.
    await db.organization.delete({ where: { id: orgId } });
    assert.equal(await db.feedbackTicket.count({ where: { organizationId: orgId } }), 0);
  } finally {
    if (epicId) await db.feedbackEpic.deleteMany({ where: { id: epicId } });
    await db.organization.deleteMany({ where: { id: orgId } });
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});

test("PostgreSQL feedback store: submit, read, react and attach per school and role", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the feedback integration test.");
  const { createPrismaFeedbackStore } = await import("../src/lib/feedback-prisma-store.ts");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaFeedbackStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userIds: string[] = [];

  try {
    await db.organization.createMany({ data: [{ id: orgA, slug: orgA, name: "School A" }, { id: orgB, slug: orgB, name: "School B" }] });
    const person = async (organizationId: string | null, role: "COACH" | "OWNER" | null, platformAdmin = false) => {
      const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name: `Persoon ${userIds.length}`, platformAdmin } });
      userIds.push(user.id);
      if (organizationId && role) await db.organizationMembership.create({ data: { userId: user.id, organizationId, role } });
      return user.id;
    };
    const teacher = await person(orgA, "COACH");
    const colleague = await person(orgA, "COACH");
    const director = await person(orgA, "OWNER");
    const view = (userId: string, canViewSchool = false, organizationId = orgA) => ({ userId, organizationId, canViewSchool });

    const course = await db.course.create({ data: { organizationId: orgA, title: "Koran 1" } });
    const mod = await db.courseModule.create({ data: { organizationId: orgA, courseId: course.id, title: "M", position: 1 } });
    const lesson = await db.lesson.create({ data: { organizationId: orgA, moduleId: mod.id, title: "Les Fatiha", type: "TEXT", position: 1 } });
    const otherCourse = await db.course.create({ data: { organizationId: orgB, title: "Andere" } });

    const context = { pagePath: "/admin/courses", userAgent: "UA", viewport: "1440x900", appVersion: "v1.1.1", language: "nl", theme: "gece-light" };
    const input = { category: "LESSON_CONTENT" as const, title: "Typfout", description: "In de tweede alinea", stepsToReproduce: null, expected: null, actual: null, courseId: null, lessonId: lesson.id, context };

    // A lesson of another school, or a mismatching course, is refused.
    assert.deepEqual(await store.create(view(teacher, false, orgB), input), { kind: "invalid_lesson" });
    assert.deepEqual(await store.create(view(teacher), { ...input, courseId: otherCourse.id }), { kind: "invalid_lesson" });
    assert.deepEqual(await store.create(view(teacher), { ...input, category: "QUESTION", lessonId: null, courseId: otherCourse.id }), { kind: "invalid_course" });

    const created = await store.create(view(teacher), input);
    assert.equal(created.kind, "created");
    const ticket = created.kind === "created" ? created.ticket : null;
    assert.ok(ticket);
    assert.equal(ticket.courseId, course.id, "course is taken from the lesson");
    assert.equal(ticket.lessonTitle, "Les Fatiha");
    assert.equal(ticket.status, "NEW");
    assert.equal(ticket.isOwn, true);
    assert.equal("priority" in ticket, false, "the submitter never sees the priority");
    const row = await db.feedbackTicket.findUniqueOrThrow({ where: { id: ticket.id } });
    assert.equal(row.authorRole, "COACH");
    assert.equal(row.pagePath, "/admin/courses");

    // The platformbeheerder files without a membership: no role is stored.
    const admin = await person(null, null, true);
    const byAdmin = await store.create(view(admin, true), { ...input, category: "QUESTION", lessonId: null });
    assert.equal(byAdmin.kind, "created");
    assert.equal((await db.feedbackTicket.findFirstOrThrow({ where: { authorUserId: admin } })).authorRole, null);

    // Visibility: own tickets; the directeur reads the school; a colleague and another school do not.
    assert.equal((await store.list(view(teacher), "mine")).length, 1);
    assert.equal((await store.list(view(colleague), "mine")).length, 0);
    assert.equal(await store.get(view(colleague), ticket.id), null);
    assert.equal(await store.get(view(director, true, orgB), ticket.id), null);
    const forDirector = await store.get(view(director, true), ticket.id);
    assert.equal(forDirector?.isOwn, false);
    assert.equal((await store.list(view(director, true), "school")).length, 2);
    assert.equal((await store.list(view(director, false), "school")).length, 0, "school scope needs the right");

    // Comments: only the submitter; internal notes and priority changes stay hidden.
    assert.equal((await store.addComment(view(director, true), ticket.id, "Gezien")).kind, "forbidden");
    assert.equal((await store.addComment(view(colleague), ticket.id, "Ik ook")).kind, "not_found");
    const comment = await store.addComment(view(teacher), ticket.id, "Ook in les 2");
    assert.equal(comment.kind, "added");
    await db.feedbackComment.createMany({ data: [
      { ticketId: ticket.id, authorUserId: admin, kind: "INTERNAL_NOTE", body: "Geheim" },
      { ticketId: ticket.id, kind: "PRIORITY_CHANGE", fromValue: null, toValue: "HIGH" },
      { ticketId: ticket.id, authorUserId: admin, kind: "STATUS_CHANGE", fromValue: "NEW", toValue: "IN_REVIEW" },
    ] });
    const timeline = (await store.get(view(teacher), ticket.id))?.timeline ?? [];
    assert.deepEqual(timeline.map((entry) => entry.kind), ["COMMENT", "STATUS_CHANGE"]);
    assert.equal(timeline[1]?.authorIsPlatformAdmin, true);

    // Screenshots: max 5, only the submitter adds or removes, private to who may read the ticket.
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 9]);
    const file = { name: "scherm.png", mediaType: "image/png", bytes: png };
    assert.equal((await store.addAttachment(view(director, true), ticket.id, file)).kind, "forbidden");
    assert.equal((await store.addAttachment(view(colleague), ticket.id, file)).kind, "not_found");
    const results = await Promise.all(Array.from({ length: 6 }, () => store.addAttachment(view(teacher), ticket.id, file)));
    assert.equal(results.filter((result) => result.kind === "added").length, 5);
    assert.equal(results.filter((result) => result.kind === "too_many").length, 1);
    const first = results.find((result) => result.kind === "added");
    const firstId = first?.kind === "added" ? first.attachment.id : "";
    assert.deepEqual((await store.readAttachment(view(director, true), ticket.id, firstId))?.bytes, png);
    assert.equal(await store.readAttachment(view(colleague), ticket.id, firstId), null);
    assert.equal(await store.readAttachment(view(director, true, orgB), ticket.id, firstId), null);
    assert.equal(await store.deleteAttachment(view(director, true), ticket.id, firstId), "forbidden");
    assert.equal(await store.deleteAttachment(view(teacher), ticket.id, firstId), "deleted");
    assert.equal(await store.deleteAttachment(view(teacher), ticket.id, firstId), "not_found");

    // A closed ticket takes no new screenshots.
    await db.feedbackTicket.update({ where: { id: ticket.id }, data: { status: "DELIVERED", closedAt: new Date() } });
    assert.equal((await store.addAttachment(view(teacher), ticket.id, file)).kind, "closed");
    const remaining = (await store.get(view(teacher), ticket.id))?.attachments ?? [];
    assert.equal(remaining.length, 4);
    assert.equal(await store.deleteAttachment(view(teacher), ticket.id, remaining[0]!.id), "closed");
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
