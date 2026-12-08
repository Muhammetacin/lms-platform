import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaAiCourseStore } from "../src/lib/ai-course-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL turns a teacher's own AI outline into one draft course", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the AI course integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaAiCourseStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const teacher = crypto.randomUUID();
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "AI course school" },
      { id: orgB, slug: orgB, name: "Other school" },
    ] });
    const output = {
      title: "De waterkringloop",
      description: "Hoe water rondgaat.",
      modules: [
        { title: "Verdamping", description: null, lessons: [{ title: "Wat is verdamping", text: "Water wordt damp." }, { title: "Warmte", text: "De zon verwarmt." }] },
        { title: "Neerslag", description: "Regen en sneeuw.", lessons: [{ title: "Wolken", text: "Damp wordt wolk." }] },
      ],
    };
    const generation = (kind: "COURSE" | "QUIZ", status: "DRAFT" | "FAILED" = "DRAFT") => db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind, status, model: "claude-sonnet-5-5", sourceLessonIds: [], request: {}, output,
    } });
    const draft = await generation("COURSE");
    const quiz = await generation("QUIZ");
    const failed = await generation("COURSE", "FAILED");

    assert.deepEqual(await store.createFromGeneration(orgB, teacher, draft.id), { kind: "not_found" });
    assert.deepEqual(await store.createFromGeneration(orgA, crypto.randomUUID(), draft.id), { kind: "not_found" });
    assert.deepEqual(await store.createFromGeneration(orgA, teacher, quiz.id), { kind: "not_found" });
    assert.deepEqual(await store.createFromGeneration(orgA, teacher, failed.id), { kind: "not_found" });

    const [first, second] = await Promise.all([
      store.createFromGeneration(orgA, teacher, draft.id),
      store.createFromGeneration(orgA, teacher, draft.id),
    ]);
    const created = [first, second].filter((result) => result.kind === "created");
    assert.equal(created.length, 1);
    const courseId = created[0]!.kind === "created" ? created[0]!.courseId : "";

    const course = await db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: {
        organizationId: true, title: true, description: true, status: true,
        modules: { orderBy: { position: "asc" }, select: { title: true, description: true, position: true,
          lessons: { orderBy: { position: "asc" }, select: { title: true, type: true, position: true, textContent: true, organizationId: true } } } },
      },
    });
    assert.equal(course.organizationId, orgA);
    assert.equal(course.status, "DRAFT");
    assert.equal(course.title, "De waterkringloop");
    assert.deepEqual(course.modules.map((item) => [item.position, item.title, item.description, item.lessons.length]), [
      [1, "Verdamping", null, 2],
      [2, "Neerslag", "Regen en sneeuw.", 1],
    ]);
    assert.deepEqual(course.modules[0]!.lessons.map((item) => [item.position, item.title, item.type, item.textContent, item.organizationId]), [
      [1, "Wat is verdamping", "TEXT", "Water wordt damp.", orgA],
      [2, "Warmte", "TEXT", "De zon verwarmt.", orgA],
    ]);
    assert.equal((await db.aiGeneration.findUniqueOrThrow({ where: { id: draft.id } })).status, "APPLIED");
    assert.equal(await db.course.count({ where: { organizationId: orgA } }), 1);
  } finally {
    if (seeded) await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    await db.$disconnect();
  }
});
