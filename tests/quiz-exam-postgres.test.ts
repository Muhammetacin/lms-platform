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

test("PostgreSQL keeps toets and examen settings and enforces the attempt limit", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the exam integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const org = crypto.randomUUID();
  const learnerId = crypto.randomUUID();
  const author = createPrismaQuizAuthorStore(db);
  const publishing = createPrismaCoursePublishingStore(db);
  const learner = withoutReview(createPrismaLearnerQuizStore(db));
  const learnerWithReview = createPrismaLearnerQuizStore(db);
  const questions: AuthorQuizQuestion[] = Array.from({ length: 40 }, (_, index) => ({
    prompt: `Vraag ${index + 1}?`, options: ["Juist", "Fout"], correctIndex: 0,
  }));
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.create({ data: { id: org, slug: org, name: "Examen school" } });
    await db.user.create({ data: { id: learnerId, email: `${learnerId}@example.test` } });
    const member = await db.organizationMembership.create({ data: { organizationId: org, userId: learnerId } });
    const course = await db.course.create({ data: { title: "Examen cursus", organizationId: org } });
    const courseModule = await db.courseModule.create({ data: { title: "Module", organizationId: org, courseId: course.id, position: 1 } });
    const lesson = await db.lesson.create({
      data: { title: "Eindexamen", organizationId: org, moduleId: courseModule.id, position: 1, type: "QUIZ" },
    });
    const address = { courseId: course.id, lessonId: lesson.id };
    const identity = { organizationId: org, userId: learnerId };
    const exam = { kind: "EXAM" as const, maxAttempts: 2 };

    assert.equal(await author.replace(org, address, questions, null, exam), "invalid");
    assert.equal(await author.replace(org, address, questions, 60), "invalid");
    assert.equal(await author.replace(org, address, questions.slice(0, 20), 60, { kind: "TEST", maxAttempts: null }), "saved");
    assert.equal(await author.replace(org, address, questions, 60, { kind: "TEST", maxAttempts: null }), "invalid");
    assert.equal(await author.replace(org, address, questions, 60, exam), "saved");
    // Older clients leave the settings and pass mark out; the stored ones stay.
    assert.equal(await author.replace(org, address, questions), "saved");
    assert.equal(await author.replace(org, address, questions, null), "invalid");
    const saved = await author.get(org, address);
    assert.deepEqual(saved?.settings, exam);
    assert.equal(saved?.minimumScore, 60);
    assert.equal(saved?.questions.length, 40);
    await assert.rejects(db.quiz.update({ where: { lessonId_organizationId: { lessonId: lesson.id, organizationId: org } }, data: { minimumScore: null } }));
    await assert.rejects(db.quiz.update({ where: { lessonId_organizationId: { lessonId: lesson.id, organizationId: org } }, data: { maxAttempts: 11 } }));

    assert.equal((await publishing.publish(org, course.id)).kind, "published");
    await db.courseMemberAssignment.create({ data: { organizationId: org, courseId: course.id, membershipId: member.id } });
    const view = await learner.get(identity, address);
    assert.equal(view?.kind, "EXAM");
    assert.deepEqual(view?.attempts, { used: 0, max: 2 });
    assert.equal(view?.questions.length, 40);

    const wrong = Array(40).fill(1);
    const first = { submissionId: crypto.randomUUID(), selections: wrong };
    assert.deepEqual(await learner.submit(identity, address, first),
      { kind: "scored", result: { score: 0, totalQuestions: 40, passed: false } });
    // REGELS 5.4 (v1.4.14): with an attempt left the overview says wrong, without the right answer.
    const halfway = await learnerWithReview.get(identity, address);
    assert.equal(halfway?.review?.length, 40);
    assert.equal(halfway?.review?.every(({ correct }) => correct === false), true);
    assert.equal(halfway?.review?.some((item) => "correctAnswer" in item), false);
    assert.deepEqual(await learner.submit(identity, address, first),
      { kind: "scored", result: { score: 0, totalQuestions: 40, passed: false } });
    const right = { submissionId: crypto.randomUUID(), selections: Array(40).fill(0) };
    const extra = { submissionId: crypto.randomUUID(), selections: Array(40).fill(0) };
    const results = await Promise.all([learner.submit(identity, address, right), learner.submit(identity, address, extra)]);
    assert.deepEqual(results.map(({ kind }) => kind).sort(), ["limit", "scored"]);
    assert.deepEqual(await learner.submit(identity, address, { submissionId: crypto.randomUUID(), selections: wrong }), { kind: "limit" });
    // Repeating an attempt that already counted still answers with its score.
    assert.equal((await learner.submit(identity, address, first)).kind, "scored");
    assert.equal(await db.quizAttempt.count({ where: { membershipId: member.id } }), 2);
    assert.deepEqual((await learner.get(identity, address))?.attempts, { used: 2, max: 2 });
    // No attempts left: now the right answer is shown.
    const finished = await learnerWithReview.get(identity, address);
    assert.equal(finished?.review?.[0]?.correctAnswer, 0);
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
