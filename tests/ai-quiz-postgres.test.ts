import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaAiQuizStore } from "../src/lib/ai-quiz-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL serves AI quiz sources only from the school's own course", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the AI quiz integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaAiQuizStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const teacher = crypto.randomUUID();
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "AI quiz school" },
      { id: orgB, slug: orgB, name: "Other school" },
    ] });
    const course = await db.course.create({ data: { title: "Biologie", organizationId: orgA } });
    const otherCourse = await db.course.create({ data: { title: "Andere", organizationId: orgA } });
    const foreignCourse = await db.course.create({ data: { title: "Vreemd", organizationId: orgB } });
    const courseModule = await db.courseModule.create({ data: { title: "Cellen", organizationId: orgA, courseId: course.id, position: 1 } });
    const otherModule = await db.courseModule.create({ data: { title: "Andere", organizationId: orgA, courseId: otherCourse.id, position: 1 } });
    const foreignModule = await db.courseModule.create({ data: { title: "Vreemd", organizationId: orgB, courseId: foreignCourse.id, position: 1 } });
    const lesson = (title: string, position: number, type: "TEXT" | "PDF" | "QUIZ" | "VIDEO", extra: Record<string, unknown> = {}) =>
      db.lesson.create({ data: { title, position, type, organizationId: orgA, moduleId: courseModule.id, ...extra } });
    const text = await lesson("De cel", 1, "TEXT", { textContent: "  Een cel heeft een kern.  " });
    const emptyText = await lesson("Leeg", 2, "TEXT", { textContent: "   " });
    const pdf = await lesson("Fotosynthese", 3, "PDF");
    await db.lessonUpload.create({ data: { lessonId: pdf.id, name: "foto.pdf", mediaType: "application/pdf", bytes: new Uint8Array([37, 80, 68, 70]) } });
    const word = await lesson("Werkblad", 4, "PDF");
    await db.lessonUpload.create({ data: { lessonId: word.id, name: "blad.docx", mediaType: "application/msword", bytes: new Uint8Array([1]) } });
    await lesson("Video", 5, "VIDEO", { contentUrl: "https://example.test/video" });
    const quiz = await lesson("Quiz", 6, "QUIZ");
    const otherText = await db.lesson.create({ data: { title: "Andere cursus", position: 1, type: "TEXT", textContent: "Andere inhoud", organizationId: orgA, moduleId: otherModule.id } });
    const foreignText = await db.lesson.create({ data: { title: "Vreemd", position: 1, type: "TEXT", textContent: "Geheim", organizationId: orgB, moduleId: foreignModule.id } });

    assert.deepEqual(await store.target(orgA, { courseId: course.id, lessonId: quiz.id }), { editable: true });
    assert.equal(await store.target(orgA, { courseId: course.id, lessonId: text.id }), null);
    assert.equal(await store.target(orgB, { courseId: course.id, lessonId: quiz.id }), null);
    await db.course.update({ where: { id: course.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    assert.deepEqual(await store.target(orgA, { courseId: course.id, lessonId: quiz.id }), { editable: false });

    assert.deepEqual((await store.listSources(orgA, course.id)).map(({ title, kind, moduleTitle }) => [title, kind, moduleTitle]), [
      ["De cel", "text", "Cellen"],
      ["Leeg", "unsupported", "Cellen"],
      ["Fotosynthese", "pdf", "Cellen"],
      ["Werkblad", "unsupported", "Cellen"],
    ]);
    assert.deepEqual(await store.listSources(orgB, course.id), []);

    const loaded = await store.loadSources(orgA, course.id, [pdf.id, text.id, emptyText.id, otherText.id, foreignText.id, quiz.id]);
    assert.deepEqual(loaded.map((source) => [source.title, source.kind]), [["Fotosynthese", "pdf"], ["De cel", "text"]]);
    assert.equal(loaded[1]!.kind === "text" && loaded[1]!.text, "Een cel heeft een kern.");
    assert.deepEqual(await store.loadSources(orgB, course.id, [text.id]), []);

    const generation = await db.aiGeneration.create({ data: {
      organizationId: orgA, userId: teacher, kind: "QUIZ", status: "DRAFT", model: "claude-sonnet-5-5", sourceLessonIds: [text.id], request: {},
    } });
    assert.equal(await store.markApplied(orgB, generation.id, teacher), false);
    assert.equal(await store.markApplied(orgA, generation.id, crypto.randomUUID()), false);
    assert.equal(await store.markApplied(orgA, generation.id, teacher), true);
    assert.equal((await db.aiGeneration.findUniqueOrThrow({ where: { id: generation.id } })).status, "APPLIED");
    await db.aiGeneration.update({ where: { id: generation.id }, data: { status: "FAILED" } });
    assert.equal(await store.markApplied(orgA, generation.id, teacher), false);
  } finally {
    if (seeded) await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    await db.$disconnect();
  }
});
