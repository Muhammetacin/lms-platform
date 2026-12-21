import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaCoursePublishingStore } from "../src/lib/course-publishing-prisma-store.ts";
import { createPrismaLearnerQuizStore } from "../src/lib/learner-quiz-prisma-store.ts";
import { withoutReview } from "./quiz-store-without-review.ts";
import { createPrismaQuizAuthorStore } from "../src/lib/quiz-author-prisma-store.ts";
import type { AuthorQuizQuestion } from "../src/lib/quiz-core.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL stores crossword words and grades the grid without showing the words", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the crossword integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const org = crypto.randomUUID();
  const learnerId = crypto.randomUUID();
  const author = createPrismaQuizAuthorStore(db);
  const publishing = createPrismaCoursePublishingStore(db);
  const learner = withoutReview(createPrismaLearnerQuizStore(db));
  const words: AuthorQuizQuestion[] = [
    { type: "WORD", prompt: "Hij geeft licht overdag", word: "zon" },
    { type: "WORD", prompt: "Groen deel van een plant", word: "blad" },
    { type: "WORD", prompt: "Kleinste bouwsteen van leven", word: "cel" },
    { type: "WORD", prompt: "Gas dat planten maken", word: "zuurstof" },
  ];
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.create({ data: { id: org, slug: org, name: "Puzzel school" } });
    await db.user.create({ data: { id: learnerId, email: `${learnerId}@example.test` } });
    const member = await db.organizationMembership.create({ data: { organizationId: org, userId: learnerId } });
    const course = await db.course.create({ data: { title: "Puzzel cursus", organizationId: org, awardKind: "BADGE" } });
    const courseModule = await db.courseModule.create({ data: { title: "Module", organizationId: org, courseId: course.id, position: 1 } });
    const lesson = await db.lesson.create({
      data: { title: "Plantenpuzzel", organizationId: org, moduleId: courseModule.id, position: 1, type: "QUIZ" },
    });
    const address = { courseId: course.id, lessonId: lesson.id };
    const identity = { organizationId: org, userId: learnerId };
    const crossword = { kind: "CROSSWORD" as const, maxAttempts: null };

    assert.equal(await author.replace(org, address, words.slice(0, 2), null, crossword), "invalid");
    assert.equal(await author.replace(org, address, words, null), "invalid");
    assert.equal(await author.replace(org, address, words, null, crossword), "saved");
    const saved = await author.get(org, address);
    assert.deepEqual(saved?.questions, words);
    assert.deepEqual(saved?.settings, crossword);
    const quiz = await db.quiz.findFirstOrThrow({ where: { lessonId: lesson.id } });
    await assert.rejects(db.quizQuestion.create({
      data: { organizationId: org, quizId: quiz.id, position: 9, type: "WORD", prompt: "Zonder woord", options: [], correctIndex: 0 },
    }));

    assert.equal((await publishing.publish(org, course.id)).kind, "published");
    await db.courseMemberAssignment.create({ data: { organizationId: org, courseId: course.id, membershipId: member.id } });
    const view = await learner.get(identity, address);
    assert.equal(view?.kind, "CROSSWORD");
    assert.equal(view?.crossword?.entries.length, 4);
    assert.deepEqual(view?.questions[0], { type: "WORD", prompt: "Hij geeft licht overdag", options: [] });
    const visible = JSON.stringify(view).toLowerCase();
    for (const word of ["zuurstof", "blad"]) assert.ok(!visible.includes(`"${word}"`) && !visible.includes(word), `${word} leaks`);

    assert.deepEqual(await learner.submit(identity, address, { submissionId: crypto.randomUUID(), answers: ["ZON", "BLAT", "", "zuurstof"] }),
      { kind: "scored", result: { score: 2, totalQuestions: 4 } });
    assert.equal(await db.courseAward.count({ where: { membershipId: member.id } }), 1);
    assert.deepEqual(await learner.submit(identity, address, { submissionId: crypto.randomUUID(), answers: ["ZON", 1, "", "x"] }), { kind: "invalid" });
  } finally {
    try {
      if (seeded) {
        await db.organization.deleteMany({ where: { id: org } });
        await db.user.deleteMany({ where: { id: learnerId } });
      }
    } finally {
      await db.$disconnect();
    }
  }
});
