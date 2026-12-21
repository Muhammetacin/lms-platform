import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createCourseTaskStore } from "../src/lib/course-task-prisma-store.ts";
import { setCourseAwardKind } from "../src/lib/course-award-prisma-store.ts";
import { createPrismaLearnerCourseStore } from "../src/lib/learner-course-prisma-store.ts";
import { createPrismaLearnerQuizStore } from "../src/lib/learner-quiz-prisma-store.ts";
import { withoutReview } from "./quiz-store-without-review.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("concurrent completions issue a single certificate with a preserved title", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the award integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const organizationId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const reviewerId = crypto.randomUUID();
  const identity = { organizationId, userId };
  const learners = createPrismaLearnerCourseStore(db);
  const quizzes = withoutReview(createPrismaLearnerQuizStore(db));
  const tasks = createCourseTaskStore(db);
  let seeded = false;
  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.create({ data: { id: organizationId, slug: organizationId, name: "Award organization" } });
    await db.user.createMany({
      data: [userId, reviewerId].map((id) => ({ id, email: `${id}@example.test`, name: "Award account" })),
    });
    const member = await db.organizationMembership.create({ data: identity });
    await db.organizationMembership.create({ data: { organizationId, userId: reviewerId, role: "ADMIN" } });
    const course = await db.course.create({ data: { organizationId, title: "Original title" } });
    const courseId = course.id;
    assert.equal(await setCourseAwardKind(db, organizationId, courseId, "CERTIFICATE"), "saved");
    const courseModule = await db.courseModule.create({ data: { organizationId, courseId, position: 1, title: "Module" } });
    const text = await db.lesson.create({ data: { organizationId, moduleId: courseModule.id, position: 1, title: "Text", type: "TEXT", textContent: "Lesson" } });
    const quizLesson = await db.lesson.create({ data: { organizationId, moduleId: courseModule.id, position: 2, title: "Quiz", type: "QUIZ" } });
    const task = await db.lesson.create({ data: { organizationId, moduleId: courseModule.id, position: 3, title: "Task", type: "TASK", textContent: "Instructions" } });
    const quiz = await db.quiz.create({ data: { organizationId, lessonId: quizLesson.id, minimumScore: 75 } });
    await db.quizQuestion.create({ data: { organizationId, quizId: quiz.id, position: 1, prompt: "One?", options: ["Yes", "No"], correctIndex: 0 } });
    await db.course.update({ where: { id: courseId }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    assert.equal(await setCourseAwardKind(db, organizationId, courseId, "BADGE"), "locked");

    await db.courseMemberAssignment.create({ data: { organizationId, courseId, membershipId: member.id } });
    const quizAddress = { courseId, lessonId: quizLesson.id };
    const taskAddress = { courseId, lessonId: task.id };
    const submission = { requestId: crypto.randomUUID(), text: "Answer" };
    const passing = { submissionId: crypto.randomUUID(), selections: [0] };
    const approval = { status: "APPROVED", feedback: null } as const;
    assert.equal(await tasks.submit(identity, taskAddress, submission), "saved");
    const attempt = await db.taskSubmission.findFirstOrThrow({ where: { organizationId } });
    assert.deepEqual(await quizzes.submit(identity, quizAddress, { submissionId: crypto.randomUUID(), selections: [1] }),
      { kind: "scored", result: { score: 0, totalQuestions: 1, passed: false } });
    assert.equal(await db.courseAward.count({ where: { organizationId } }), 0);

    const results = await Promise.all([
      learners.completeLesson(identity, courseId, text.id),
      quizzes.submit(identity, quizAddress, passing),
      tasks.review(organizationId, reviewerId, taskAddress, attempt.id, approval),
    ]);
    assert.deepEqual(results, [true, { kind: "scored", result: { score: 1, totalQuestions: 1, passed: true } }, "saved"]);
    const award = await db.courseAward.findFirstOrThrow({ where: { organizationId } });
    assert.equal(award.kind, "CERTIFICATE");
    assert.equal(award.recipientName, "Award account");
    assert.equal((await learners.get(identity, courseId))?.award?.id, award.id);
    assert.equal(award.courseTitle, "Original title");
    await db.course.update({ where: { id: courseId }, data: { title: "New title" } });
    assert.equal(await learners.completeLesson(identity, courseId, text.id), true);
    await quizzes.submit(identity, quizAddress, passing);
    assert.equal(await tasks.review(organizationId, reviewerId, taskAddress, attempt.id, approval), "saved");
    assert.deepEqual(await db.courseAward.findMany({ where: { organizationId } }), [award]);

    await db.courseMemberAssignment.deleteMany({ where: { organizationId, courseId } });
    assert.equal(await learners.get(identity, courseId), null);
    assert.deepEqual(await db.courseAward.findMany({ where: { organizationId } }), [award]);
  } finally {
    try {
      if (seeded) {
        await db.organization.deleteMany({ where: { id: organizationId } });
        await db.user.deleteMany({ where: { id: { in: [userId, reviewerId] } } });
      }
    } finally {
      await db.$disconnect();
    }
  }
});
