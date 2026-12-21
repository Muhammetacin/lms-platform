import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaCoursePublishingStore } from "../src/lib/course-publishing-prisma-store.ts";
import { readMemberXp } from "../src/lib/learner-xp-prisma-store.ts";
import { createPrismaLearnerQuizStore } from "../src/lib/learner-quiz-prisma-store.ts";
import { withoutReview } from "./quiz-store-without-review.ts";
import { createPrismaQuizAuthorStore } from "../src/lib/quiz-author-prisma-store.ts";
import { createPrismaQuizReviewStore } from "../src/lib/quiz-review-prisma-store.ts";
import type { AuthorQuizQuestion } from "../src/lib/quiz-core.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL stores question types and lets teachers check open answers", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the quiz review integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const learnerId = crypto.randomUUID();
  const teacherId = crypto.randomUUID();
  const author = createPrismaQuizAuthorStore(db);
  const publishing = createPrismaCoursePublishingStore(db);
  const learner = withoutReview(createPrismaLearnerQuizStore(db));
  const review = createPrismaQuizReviewStore(db);
  const questions: AuthorQuizQuestion[] = [
    { prompt: "Hoofdstad?", options: ["Brussel", "Gent"], correctIndex: 0 },
    { type: "MULTIPLE", prompt: "Priemgetallen?", options: ["2", "3", "4"], correctIndexes: [0, 1] },
    { type: "TRUE_FALSE", prompt: "Water kookt bij 100 °C.", options: ["Waar", "Onwaar"], correctIndex: 0 },
    { type: "OPEN", prompt: "Leg uit.", modelAnswer: "Met licht." },
  ];
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "Quiz review school" },
      { id: orgB, slug: orgB, name: "Foreign school" },
    ] });
    await db.user.createMany({ data: [learnerId, teacherId].map((id) => ({ id, email: `${id}@example.test` })) });
    const member = await db.organizationMembership.create({ data: { organizationId: orgA, userId: learnerId, employeeName: "Ayşe" } });
    await db.organizationMembership.create({ data: { organizationId: orgA, userId: teacherId, role: "COACH" } });
    const course = await db.course.create({ data: { title: "Typed quiz course", organizationId: orgA, awardKind: "BADGE" } });
    const courseModule = await db.courseModule.create({ data: { title: "Module", organizationId: orgA, courseId: course.id, position: 1 } });
    const lesson = await db.lesson.create({
      data: { title: "Typed quiz", organizationId: orgA, moduleId: courseModule.id, position: 1, type: "QUIZ" },
    });
    const address = { courseId: course.id, lessonId: lesson.id };
    const identity = { organizationId: orgA, userId: learnerId };

    assert.equal(await author.replace(orgA, address, questions), "saved");
    assert.deepEqual((await author.get(orgA, address))?.questions, questions);
    assert.equal((await publishing.publish(orgA, course.id)).kind, "published");
    await db.courseMemberAssignment.create({ data: { organizationId: orgA, courseId: course.id, membershipId: member.id } });

    assert.deepEqual((await learner.get(identity, address))?.questions, [
      { prompt: "Hoofdstad?", options: ["Brussel", "Gent"] },
      { type: "MULTIPLE", prompt: "Priemgetallen?", options: ["2", "3", "4"] },
      { type: "TRUE_FALSE", prompt: "Water kookt bij 100 °C.", options: ["Waar", "Onwaar"] },
      { type: "OPEN", prompt: "Leg uit.", options: [] },
    ]);
    assert.deepEqual(await learner.submit(identity, address, { submissionId: crypto.randomUUID(), selections: [0, 0, 0, 0] }), { kind: "invalid" });
    const answers = [0, [1, 0], 0, "Planten gebruiken zonlicht."];
    assert.deepEqual(await learner.submit(identity, address, { submissionId: crypto.randomUUID(), answers }),
      { kind: "scored", result: { score: 3, totalQuestions: 4, pendingReview: true } });
    assert.deepEqual((await learner.get(identity, address))?.latestResult, { score: 3, totalQuestions: 4, pendingReview: true });

    // A quiz waiting for the teacher does not count yet: no badge, no quiz XP.
    assert.equal(await db.courseAward.count({ where: { courseId: course.id } }), 0);
    const xpBefore = (await readMemberXp(db, orgA, { membershipId: member.id }))[0]?.xp ?? 0;

    const view = await review.list(orgA, address);
    assert.equal(view?.attempts.length, 1);
    const [attempt] = view!.attempts;
    assert.equal(attempt!.learnerName, "Ayşe");
    assert.deepEqual(attempt!.openAnswers, [{ questionIndex: 3, prompt: "Leg uit.", modelAnswer: "Met licht.", answer: "Planten gebruiken zonlicht." }]);
    assert.equal(await review.list(orgB, address), null);

    // Issue #66: de poging bewaart een kopie van de vragen. Past de leraar de quiz daarna aan,
    // dan kijkt de leraar nog steeds na op de vraag die de leerling zag.
    const savedAttempt = await db.quizAttempt.findUniqueOrThrow({ where: { id: attempt!.id }, select: { questions: true } });
    assert.deepEqual((savedAttempt.questions as Array<{ prompt: string }>).map(({ prompt }) => prompt),
      ["Hoofdstad?", "Priemgetallen?", "Water kookt bij 100 °C.", "Leg uit."]);
    await db.quizQuestion.updateMany({
      where: { organizationId: orgA, prompt: "Leg uit." },
      data: { prompt: "Nieuwe vraag na de poging", modelAnswer: "Ander antwoord" },
    });
    assert.deepEqual((await review.list(orgA, address))?.attempts[0]?.openAnswers,
      [{ questionIndex: 3, prompt: "Leg uit.", modelAnswer: "Met licht.", answer: "Planten gebruiken zonlicht." }]);
    // Een oude poging zonder kopie valt terug op de huidige vragen.
    await db.quizAttempt.update({ where: { id: attempt!.id }, data: { questions: Prisma.DbNull } });
    assert.equal((await review.list(orgA, address))?.attempts[0]?.openAnswers[0]?.prompt, "Nieuwe vraag na de poging");

    assert.equal(await review.review(orgB, teacherId, address, attempt!.id, { 3: true }), "missing");
    assert.equal(await review.review(orgA, teacherId, address, attempt!.id, { 2: true }), "invalid");
    assert.equal(await review.review(orgA, teacherId, address, attempt!.id, { 3: true }), "saved");
    assert.equal(await review.review(orgA, teacherId, address, attempt!.id, { 3: false }), "conflict");

    const stored = await db.quizAttempt.findUniqueOrThrow({ where: { id: attempt!.id } });
    assert.equal(stored.pendingReview, false);
    assert.equal(stored.reviewedById, teacherId);
    assert.ok(stored.reviewedAt);
    assert.deepEqual((await learner.get(identity, address))?.latestResult?.pendingReview, undefined);
    assert.deepEqual((await review.list(orgA, address))?.attempts, []);
    assert.equal(stored.score, 4);
    assert.equal(await db.courseAward.count({ where: { courseId: course.id, membershipId: member.id } }), 1);
    assert.ok(((await readMemberXp(db, orgA, { membershipId: member.id }))[0]?.xp ?? 0) > xpBefore);
  } finally {
    try {
      if (seeded) {
        await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
        await db.user.deleteMany({ where: { id: { in: [learnerId, teacherId] } } });
      }
    } finally {
      await db.$disconnect();
    }
  }
});
