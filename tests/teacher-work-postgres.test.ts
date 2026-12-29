import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createTeacherWorkStore, parseReviewTab, parseReviewLimit } from "../src/lib/teacher-work-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("review tabs come from the address, unknown values mean the pending tab", () => {
  assert.equal(parseReviewTab(undefined), "pending");
  assert.equal(parseReviewTab("goedgekeurd"), "approved");
  assert.equal(parseReviewTab("teruggestuurd"), "rejected");
  assert.equal(parseReviewTab(["goedgekeurd"]), "pending");
  assert.equal(parseReviewTab("iets"), "pending");
});

test("v1.4.13: teacher work counts and lists only active learners of the own school", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the teacher work integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createTeacherWorkStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userIds = Array.from({ length: 4 }, () => crypto.randomUUID());
  const [learnerUser, inactiveUser, coachUser, outsiderUser] = userIds as [string, string, string, string];
  const now = new Date("2026-12-19T09:00:00Z");
  let seeded = false;
  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "Teacher work A", classbookEnabled: true },
      { id: orgB, slug: orgB, name: "Teacher work B", classbookEnabled: true },
    ] });
    await db.user.createMany({ data: userIds.map((id, index) => ({ id, email: `${id}@example.test`, name: `Leerling ${index}` })) });
    const learner = await db.organizationMembership.create({ data: { organizationId: orgA, userId: learnerUser, employeeName: "Emre Aydın" } });
    const inactive = await db.organizationMembership.create({ data: { organizationId: orgA, userId: inactiveUser, active: false } });
    await db.organizationMembership.create({ data: { organizationId: orgA, userId: coachUser, role: "COACH" } });
    const outsider = await db.organizationMembership.create({ data: { organizationId: orgB, userId: outsiderUser } });

    const makeCourse = async (organizationId: string, title: string) => {
      const course = await db.course.create({ data: { organizationId, title, status: "PUBLISHED", publishedAt: now } });
      const courseModule = await db.courseModule.create({ data: { organizationId, courseId: course.id, position: 1, title: "Module" } });
      const task = await db.lesson.create({ data: { organizationId, moduleId: courseModule.id, position: 1, title: "Kaartje", type: "TASK", textContent: "Schrijf" } });
      const quizLesson = await db.lesson.create({ data: { organizationId, moduleId: courseModule.id, position: 2, title: "Open vragen", type: "QUIZ" } });
      const quiz = await db.quiz.create({ data: { organizationId, lessonId: quizLesson.id } });
      return { course, task, quizLesson, quiz };
    };
    const a = await makeCourse(orgA, "Nederlands");
    const b = await makeCourse(orgB, "Buiten");
    await db.course.create({ data: { organizationId: orgA, title: "Concept" } });

    const submission = (organizationId: string, lessonId: string, membershipId: string, status: "PENDING" | "APPROVED" | "REJECTED", createdAt: Date) => ({
      organizationId, lessonId, membershipId, requestId: crypto.randomUUID(), text: "Lieve opa", status, createdAt,
      reviewedAt: status === "PENDING" ? null : now, reviewerId: status === "PENDING" ? null : coachUser, feedback: status === "REJECTED" ? "Schrijf nog wat meer." : null,
    });
    await db.taskSubmission.createMany({ data: [
      submission(orgA, a.task.id, learner.id, "PENDING", new Date("2026-12-18T10:00:00Z")),
      submission(orgA, a.task.id, learner.id, "REJECTED", new Date("2026-12-17T10:00:00Z")),
      submission(orgA, a.task.id, inactive.id, "PENDING", new Date("2026-12-18T09:00:00Z")),
      submission(orgB, b.task.id, outsider.id, "PENDING", new Date("2026-12-18T08:00:00Z")),
    ] });
    const attempt = (organizationId: string, quizId: string, membershipId: string, createdAt: Date) => ({
      organizationId, quizId, membershipId, submissionId: crypto.randomUUID(), selections: [-1], answers: [{ answer: "Antwoord", correct: null }], score: 0, totalQuestions: 1, pendingReview: true, createdAt,
    });
    await db.quizAttempt.createMany({ data: [
      attempt(orgA, a.quiz.id, learner.id, new Date("2026-12-16T10:00:00Z")),
      attempt(orgB, b.quiz.id, outsider.id, new Date("2026-12-16T10:00:00Z")),
    ] });

    const team = await db.team.create({ data: { organizationId: orgA, name: "Groep 3-4" } });
    await db.classSession.create({ data: { organizationId: orgA, teamId: team.id, date: new Date("2026-12-19T00:00:00Z"), startTime: "10:00", topic: "Soera An-Nas", createdById: coachUser } });
    await db.classSession.create({ data: { organizationId: orgA, teamId: team.id, date: new Date("2026-12-12T00:00:00Z"), topic: "Vorige week", createdById: coachUser } });

    assert.equal(await store.reviewCount(orgA), 2);
    assert.deepEqual(await store.toDo(orgA, now), { tasks: 1, quizzes: 1, badges: 0, drafts: 1 });

    const pending = await store.reviewList(orgA, "pending");
    // Oldest first: the quiz (16 December), then the task (18 December); the inactive learner and school B never appear.
    assert.deepEqual(pending.map(({ kind, learner, courseTitle, lessonTitle }) => [kind, learner, courseTitle, lessonTitle]), [
      ["quiz", "Emre Aydın", "Nederlands", "Open vragen"],
      ["task", "Emre Aydın", "Nederlands", "Kaartje"],
    ]);
    assert.deepEqual((await store.reviewList(orgA, "pending", 1)).map(({ kind }) => kind), ["quiz"], "the longest waiting stays when the list is cut");
    assert.deepEqual([undefined, "x", "-5", "1", "51", "99999", ["100"]].map((value) => parseReviewLimit(value)), [50, 50, 50, 50, 100, 500, 100]);
    const rejected = await store.reviewList(orgA, "rejected");
    assert.deepEqual(rejected.map(({ feedback }) => feedback), ["Schrijf nog wat meer."]);
    assert.deepEqual(await store.reviewList(orgA, "approved"), []);

    const today = await store.today(orgA, "2026-12-19");
    assert.deepEqual(today.map(({ topic, teamName, startTime, attendanceTaken }) => [topic, teamName, startTime, attendanceTaken]),
      [["Soera An-Nas", "Groep 3-4", "10:00", false]]);
    await db.organization.update({ where: { id: orgA }, data: { classbookEnabled: false } });
    assert.deepEqual(await store.today(orgA, "2026-12-19"), []);
  } finally {
    if (seeded) {
      await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await db.$disconnect();
  }
});
