import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaAiTaskStore } from "../src/lib/ai-task-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL saves AI tasks with criteria only in the school's own draft course", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the AI task integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaAiTaskStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const teacher = crypto.randomUUID();
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "AI task school" },
      { id: orgB, slug: orgB, name: "Other school" },
    ] });
    const course = await db.course.create({ data: { title: "Biologie", organizationId: orgA } });
    const courseModule = await db.courseModule.create({ data: { title: "Cellen", organizationId: orgA, courseId: course.id, position: 1 } });
    const text = await db.lesson.create({ data: { title: "De cel", position: 1, type: "TEXT", textContent: "Een cel heeft een kern.", organizationId: orgA, moduleId: courseModule.id } });
    const task = await db.lesson.create({ data: { title: "Opdracht", position: 2, type: "TASK", organizationId: orgA, moduleId: courseModule.id } });
    const address = { courseId: course.id, lessonId: task.id };

    assert.deepEqual(await store.getForAuthoring(orgA, address), { title: "Opdracht", instructions: "", criteria: [], editable: true });
    assert.equal(await store.getForAuthoring(orgA, { courseId: course.id, lessonId: text.id }), null);
    assert.equal(await store.getForAuthoring(orgB, address), null);
    assert.deepEqual((await store.loadSources(orgA, course.id, [text.id])).map(({ title }) => title), ["De cel"]);

    const generation = await db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind: "TASK", status: "DRAFT", model: "claude-sonnet-5-5", sourceLessonIds: [text.id], request: {},
    } });
    const quizGeneration = await db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind: "QUIZ", status: "DRAFT", model: "claude-sonnet-5-5", sourceLessonIds: [text.id], request: {},
    } });
    const draft = { instructions: "Leg uit wat een cel is.", criteria: ["Noemt de kern.", "Geeft een voorbeeld."] };

    assert.equal(await store.save(orgB, teacher, address, draft, null), "task_not_found");
    assert.equal(await store.save(orgA, teacher, address, draft, quizGeneration.id), "ai_generation_not_found");
    assert.equal(await store.save(orgA, crypto.randomUUID(), address, draft, generation.id), "ai_generation_not_found");
    assert.equal((await db.lesson.findUniqueOrThrow({ where: { id: task.id } })).textContent, null);

    assert.equal(await store.save(orgA, teacher, address, draft, generation.id), "saved");
    assert.equal((await db.aiGeneration.findUniqueOrThrow({ where: { id: generation.id } })).status, "APPLIED");
    assert.deepEqual(await store.getForAuthoring(orgA, address), { title: "Opdracht", ...draft, editable: true });

    assert.equal(await store.save(orgA, teacher, address, { instructions: "Nieuw.", criteria: [] }, null), "saved");
    assert.deepEqual((await db.lesson.findUniqueOrThrow({ where: { id: task.id } })).taskCriteria, []);

    await db.course.update({ where: { id: course.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    assert.equal((await store.getForAuthoring(orgA, address))?.editable, false);
    assert.equal(await store.save(orgA, teacher, address, draft, null), "published_course_structure_locked");
  } finally {
    if (seeded) await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    await db.$disconnect();
  }
});
