import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { parseCourseFile } from "../src/lib/course-import-core.ts";
import { createPrismaCourseImportStore } from "../src/lib/course-import-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL stores a course file as one complete draft course", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the course import integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const organizationId = crypto.randomUUID();
  let seeded = false;
  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.create({ data: { id: organizationId, slug: organizationId, name: "Import school" } });
    const parsed = parseCourseFile({
      format: "kademe-course", version: 1, title: "Ünite 1", award: "BADGE", aiContent: true,
      modules: [
        { title: "Gün 1", lessons: [
          { title: "Elif", type: "TEXT", text: "Elif dimdik durur. ا" },
          { title: "Ödev", type: "TASK", text: "Besmeleyi oku.", criteria: ["Ezbere okudu"] },
        ] },
        { title: "Sınav", lessons: [
          { title: "Video", type: "VIDEO", url: "https://example.com/elif" },
          { title: "Ünite sınavı", type: "QUIZ", quiz: { kind: "TEST", minimumScore: 70, maxAttempts: 3, questions: [
            { prompt: "Bir", options: ["A", "B"], correctIndex: 1 },
            { type: "MULTIPLE", prompt: "İki", options: ["A", "B", "C"], correctIndexes: [0, 2] },
          ] } },
        ] },
      ],
    });
    assert.ok(parsed.ok);
    const store = createPrismaCourseImportStore(db);
    const courseId = await store.create(organizationId, parsed.course);

    const course = await db.course.findUniqueOrThrow({
      where: { id: courseId },
      include: { modules: { orderBy: { position: "asc" }, include: { lessons: {
        orderBy: { position: "asc" }, include: { quiz: { include: { questions: { orderBy: { position: "asc" } } } } },
      } } } },
    });
    assert.deepEqual([course.organizationId, course.status, course.awardKind, course.aiContent, course.aiApprovedAt],
      [organizationId, "DRAFT", "BADGE", true, null]);
    assert.deepEqual(course.modules.map((item) => [item.position, item.title]), [[1, "Gün 1"], [2, "Sınav"]]);
    const [text, task] = course.modules[0]!.lessons;
    const [video, exam] = course.modules[1]!.lessons;
    assert.equal(text!.textContent, "Elif dimdik durur. ا");
    assert.deepEqual(task!.taskCriteria, ["Ezbere okudu"]);
    assert.equal(video!.contentUrl, "https://example.com/elif");
    assert.deepEqual([exam!.quiz!.kind, exam!.quiz!.minimumScore, exam!.quiz!.maxAttempts], ["TEST", 70, 3]);
    assert.deepEqual(exam!.quiz!.questions.map((item) => [item.position, item.type, item.correctIndex, item.correctIndexes]),
      [[1, "SINGLE", 1, []], [2, "MULTIPLE", 0, [0, 2]]]);

    // A failure halfway leaves no course behind.
    const broken = structuredClone(parsed.course);
    broken.modules[1]!.lessons.push({ title: "Kapot", type: "TEXT", text: "nul \u0000" });
    await assert.rejects(store.create(organizationId, broken));
    assert.equal(await db.course.count({ where: { organizationId } }), 1);
  } finally {
    if (seeded) await db.organization.deleteMany({ where: { id: organizationId } });
    await db.$disconnect();
  }
});
