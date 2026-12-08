import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaAiCourseStore } from "../src/lib/ai-course-prisma-store.ts";
import { createPrismaAiQuizStore } from "../src/lib/ai-quiz-prisma-store.ts";
import { createPrismaAiTaskStore } from "../src/lib/ai-task-prisma-store.ts";
import { createPrismaCourseAiApprovalStore } from "../src/lib/course-ai-approval-prisma-store.ts";
import { createPrismaCoursePublishingStore } from "../src/lib/course-publishing-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL blocks publishing AI courses until a school administrator approves them", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the course AI approval integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const approvals = createPrismaCourseAiApprovalStore(db);
  const publishing = createPrismaCoursePublishingStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const teacher = crypto.randomUUID();
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "AI approval school" },
      { id: orgB, slug: orgB, name: "Other school" },
    ] });
    const admin = await db.user.create({ data: { email: `${orgA}@example.test`, name: "Beheerder Test" } });

    // 1. A course from an AI outline needs approval.
    const outline = await db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind: "COURSE", status: "DRAFT", model: "claude-sonnet-5-5", sourceLessonIds: [], request: {},
      output: { title: "AI cursus", description: null, modules: [{ title: "Module", description: null, lessons: [{ title: "Les een", text: "Inhoud." }] }] },
    } });
    const created = await createPrismaAiCourseStore(db).createFromGeneration(orgA, teacher, outline.id);
    assert.equal(created.kind, "created");
    const courseId = created.kind === "created" ? created.courseId : "";
    assert.deepEqual(await approvals.get(orgA, courseId), { aiContent: true, approvedAt: null, approvedByName: null });

    const blocked = await publishing.publish(orgA, courseId);
    assert.equal(blocked.kind, "not_publishable");
    assert.deepEqual(blocked.kind === "not_publishable" && blocked.issues, [{ code: "ai_approval_required" }]);

    assert.equal(await approvals.set(orgB, courseId, admin.id, true), "course_not_found");
    assert.equal(await approvals.set(orgA, courseId, admin.id, true), "changed");
    const approved = await approvals.get(orgA, courseId);
    assert.equal(approved?.approvedByName, "Beheerder Test");
    assert.ok(approved?.approvedAt);

    // 2. New AI content (a task) withdraws the approval.
    const courseModule = await db.courseModule.findFirstOrThrow({ where: { courseId } });
    const task = await db.lesson.create({ data: { title: "Taak", position: 2, type: "TASK", organizationId: orgA, moduleId: courseModule.id } });
    const taskGeneration = await db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind: "TASK", status: "DRAFT", model: "claude-sonnet-5-5", sourceLessonIds: [], request: {},
    } });
    assert.equal(await createPrismaAiTaskStore(db).save(orgA, teacher, { courseId, lessonId: task.id }, { instructions: "Doe dit.", criteria: [] }, taskGeneration.id), "saved");
    assert.equal((await approvals.get(orgA, courseId))?.approvedAt, null);

    // A manual save without AI keeps an approval.
    assert.equal(await approvals.set(orgA, courseId, admin.id, true), "changed");
    assert.equal(await createPrismaAiTaskStore(db).save(orgA, teacher, { courseId, lessonId: task.id }, { instructions: "Doe dat.", criteria: [] }, null), "saved");
    assert.ok((await approvals.get(orgA, courseId))?.approvedAt);

    const published = await publishing.publish(orgA, courseId);
    assert.equal(published.kind, "published");
    assert.equal(await approvals.set(orgA, courseId, admin.id, false), "published_course_structure_locked");

    // 3. An applied AI quiz marks a manual course.
    const manual = await db.course.create({ data: { title: "Handmatig", organizationId: orgA } });
    assert.equal(await approvals.set(orgA, manual.id, admin.id, true), "no_ai_content");
    const manualModule = await db.courseModule.create({ data: { title: "M", organizationId: orgA, courseId: manual.id, position: 1 } });
    const quizLesson = await db.lesson.create({ data: { title: "Quiz", position: 1, type: "QUIZ", organizationId: orgA, moduleId: manualModule.id } });
    const quizGeneration = await db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind: "QUIZ", status: "DRAFT", model: "claude-sonnet-5-5", sourceLessonIds: [], request: { quizLessonId: quizLesson.id },
    } });
    assert.equal(await createPrismaAiQuizStore(db).markApplied(orgA, quizGeneration.id, teacher), true);
    assert.equal((await approvals.get(orgA, manual.id))?.aiContent, true);

    // A course without AI content needs no approval.
    const plain = await db.course.create({ data: { title: "Zonder AI", organizationId: orgA } });
    const plainModule = await db.courseModule.create({ data: { title: "M", organizationId: orgA, courseId: plain.id, position: 1 } });
    await db.lesson.create({ data: { title: "Tekst", position: 1, type: "TEXT", textContent: "Inhoud", organizationId: orgA, moduleId: plainModule.id } });
    assert.equal((await publishing.publish(orgA, plain.id)).kind, "published");
  } finally {
    if (seeded) {
      await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
      await db.user.deleteMany({ where: { email: `${orgA}@example.test` } });
    }
    await db.$disconnect();
  }
});
