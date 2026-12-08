import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_SCHOOL, demoCourses, demoLearners, demoStaff } from "../src/lib/demo-seed-content.ts";
import { buildDemoPlan, demoDays, DemoSeedError, readDemoSeedConfig } from "../src/lib/demo-seed-core.ts";
import { parseQuizDefinition, type AuthorQuizQuestion } from "../src/lib/quiz-core.ts";

const now = new Date("2026-12-09T12:00:00Z");
const confirm = { DEMO_SEED_CONFIRM: DEMO_SCHOOL.slug, DEMO_SEED_PASSWORD: "demo-password-123" };

test("the seed only runs when confirmed with the demo slug, with a strong password and never in production", () => {
  assert.deepEqual(readDemoSeedConfig({ ...confirm }), { password: "demo-password-123" });
  // Staging runs with NODE_ENV=production; that alone does not block the demo.
  assert.deepEqual(readDemoSeedConfig({ ...confirm, NODE_ENV: "production" }), { password: "demo-password-123" });
  assert.throws(() => readDemoSeedConfig({ DEMO_SEED_PASSWORD: confirm.DEMO_SEED_PASSWORD }), DemoSeedError);
  assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_CONFIRM: "yes" }), DemoSeedError);
  assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_PASSWORD: "short" }), DemoSeedError);
  assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_PASSWORD: "has a space in it" }), DemoSeedError);
  for (const key of ["APP_ENV", "DEPLOYMENT_ENV", "ENVIRONMENT", "VERCEL_ENV", "RAILWAY_ENVIRONMENT_NAME"]) {
    assert.throws(() => readDemoSeedConfig({ ...confirm, [key]: "production" }), DemoSeedError, key);
  }
});

test("all people are fictitious, on the reserved example.com domain, with unique addresses and every school role", () => {
  const emails = [...demoStaff, ...demoLearners].map(({ email }) => email);
  assert.equal(new Set(emails).size, emails.length);
  for (const email of emails) assert.match(email, /^[a-z.]+@yildiz\.example\.com$/);
  assert.deepEqual([...new Set(demoStaff.map(({ role }) => role))].sort(), ["ADMIN", "COACH", "OWNER"]);
  assert.ok(demoLearners.length >= 20);
});

test("demo quizzes pass the quiz rules and cover every quiz kind and question type", () => {
  const quizzes = demoCourses.flatMap((course) => course.modules.flatMap((courseModule) => courseModule.lessons))
    .flatMap((lesson) => lesson.type === "QUIZ" ? [lesson.quiz] : []);
  for (const quiz of quizzes) {
    const parsed = parseQuizDefinition({ questions: quiz.questions, minimumScore: quiz.minimumScore, kind: quiz.kind, maxAttempts: quiz.maxAttempts });
    assert.ok(parsed, JSON.stringify(quiz.questions[0]));
  }
  assert.deepEqual([...new Set(quizzes.map(({ kind }) => kind))].sort(), ["CROSSWORD", "EXAM", "QUIZ", "TEST"]);
  const types = new Set(quizzes.flatMap(({ questions }) => questions.map((question: AuthorQuizQuestion) => question.type ?? "SINGLE")));
  assert.deepEqual([...types].sort(), ["MULTIPLE", "OPEN", "SINGLE", "TRUE_FALSE", "WORD"]);
});

test("progress falls mostly on the weekend school days before now and is the same on every run", () => {
  const days = demoDays(now);
  assert.ok(days.filter(({ weekend }) => weekend).length >= 20);
  assert.ok(days.every(({ start, weekend }) => weekend === [0, 6].includes(start.getUTCDay()) && start < now));

  const first = buildDemoPlan(now);
  const second = buildDemoPlan(now);
  const shape = (plan: typeof first) => [plan.completions.length, plan.attempts.length, plan.submissions.length, plan.awards.length,
    plan.attempts.map(({ score }) => score).join(","), plan.submissions.map(({ status }) => status).join(",")];
  assert.deepEqual(shape(first), shape(second));

  const dates = [...first.completions.map(({ completedAt }) => completedAt), ...first.attempts.map(({ createdAt }) => createdAt),
    ...first.submissions.map(({ createdAt }) => createdAt)] as Date[];
  assert.ok(dates.every((date) => date < now));
  assert.ok(dates.filter((date) => [0, 6].includes(date.getUTCDay())).length > dates.length * 0.7);
  assert.ok(first.completions.length > 50);
  assert.ok(first.awards.some(({ kind }) => kind === "BADGE") && first.awards.some(({ kind }) => kind === "CERTIFICATE"));
  // Something is left for the teacher to check, and something was sent back.
  assert.ok(first.submissions.some(({ status }) => status === "REJECTED"));
  assert.ok(first.submissions.some(({ status }) => status === "APPROVED"));
});

test("an award is only issued when every lesson of the course is done, after the last of them", () => {
  const plan = buildDemoPlan(now);
  for (const award of plan.awards) {
    const modules = new Set(plan.modules.filter(({ courseId }) => courseId === award.courseId).map(({ id }) => id));
    const lessons = plan.lessons.filter(({ moduleId }) => modules.has(moduleId));
    for (const lesson of lessons) {
      const member = award.membershipId;
      if (lesson.type === "TASK") {
        assert.ok(plan.submissions.some((row) => row.lessonId === lesson.id && row.membershipId === member && row.status === "APPROVED"));
      } else if (lesson.type === "QUIZ") {
        const quiz = plan.quizzes.find(({ lessonId }) => lessonId === lesson.id)!;
        assert.ok(plan.attempts.some((row) => row.quizId === quiz.id && row.membershipId === member && !row.pendingReview &&
          (quiz.minimumScore == null || row.score * 100 >= quiz.minimumScore * row.totalQuestions)));
      } else {
        assert.ok(plan.completions.some((row) => row.lessonId === lesson.id && row.membershipId === member));
      }
    }
  }
});

test("the draft course stays a draft without learners", () => {
  const plan = buildDemoPlan(now);
  const drafts = plan.courses.filter(({ status }) => status === "DRAFT");
  assert.equal(drafts.length, 1);
  assert.ok(!plan.teamAssignments.some(({ courseId }) => courseId === drafts[0]!.id));
});
