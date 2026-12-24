import assert from "node:assert/strict";
import test from "node:test";
import { classBadgeValidity } from "../src/lib/class-badge-core.ts";
import { layoutCrossword } from "../src/lib/crossword-core.ts";
import { DEMO_SCHOOL, yildizSchool } from "../src/lib/demo-seed-content.ts";
import { buildDemoPlan, demoDays, DemoSeedError, readDemoSeedConfig } from "../src/lib/demo-seed-core.ts";
import { demoSchools } from "../src/lib/demo-seed-schools.ts";
import { parseQuizDefinition, type AuthorQuizQuestion } from "../src/lib/quiz-core.ts";

const now = new Date("2026-12-09T12:00:00Z");
const confirm = { DEMO_SEED_CONFIRM: DEMO_SCHOOL.slug, DEMO_SEED_PASSWORD: "demo-password-123" };

test("the seed only runs when confirmed with the demo slug, with a strong password and never in production", () => {
  assert.deepEqual(readDemoSeedConfig({ ...confirm }), { school: yildizSchool, password: "demo-password-123" });
  // Staging runs with NODE_ENV=production; that alone does not block the demo.
  assert.deepEqual(readDemoSeedConfig({ ...confirm, NODE_ENV: "production" }), { school: yildizSchool, password: "demo-password-123" });
  assert.throws(() => readDemoSeedConfig({ DEMO_SEED_PASSWORD: confirm.DEMO_SEED_PASSWORD }), DemoSeedError);
  assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_CONFIRM: "yes" }), DemoSeedError);
  assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_PASSWORD: "short" }), DemoSeedError);
  assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_PASSWORD: "has a space in it" }), DemoSeedError);
  for (const school of demoSchools) {
    assert.equal(readDemoSeedConfig({ ...confirm, DEMO_SEED_CONFIRM: school.slug }).school, school);
    assert.throws(() => readDemoSeedConfig({ ...confirm, DEMO_SEED_CONFIRM: school.slug, RAILWAY_ENVIRONMENT_NAME: "production" }), DemoSeedError);
  }
  for (const key of ["APP_ENV", "DEPLOYMENT_ENV", "ENVIRONMENT", "VERCEL_ENV", "RAILWAY_ENVIRONMENT_NAME"]) {
    assert.throws(() => readDemoSeedConfig({ ...confirm, [key]: "production" }), DemoSeedError, key);
  }
});

for (const school of demoSchools) {
  test(`${school.slug}: all people are fictitious, on the reserved example.com domain, with unique addresses and every school role`, () => {
    const emails = [...school.staff, ...school.learners].map(({ email }) => email);
    assert.equal(new Set(emails).size, emails.length);
    for (const email of emails) assert.match(email, /^[a-z.]+@[a-z]+\.example\.com$/);
    assert.ok(emails.every((email) => email.endsWith(`@${school.emailDomain}`)));
    assert.deepEqual([...new Set(school.staff.map(({ role }) => role))].sort(), ["ADMIN", "COACH", "OWNER"]);
    assert.ok(school.learners.length >= 20);
  });

  test(`${school.slug}: demo quizzes pass the quiz rules and cover every quiz kind and question type`, () => {
    const quizzes = school.courses.flatMap((course) => course.modules.flatMap((courseModule) => courseModule.lessons))
      .flatMap((lesson) => lesson.type === "QUIZ" ? [lesson.quiz] : []);
    for (const quiz of quizzes) {
      const parsed = parseQuizDefinition({ questions: quiz.questions, minimumScore: quiz.minimumScore, kind: quiz.kind, maxAttempts: quiz.maxAttempts });
      assert.ok(parsed, JSON.stringify(quiz.questions[0]));
      if (quiz.kind === "CROSSWORD") {
        const words = quiz.questions.flatMap((question) => question.type === "WORD" ? [question.word] : []);
        assert.equal(layoutCrossword(words).entries.length, words.length);
      }
    }
    assert.deepEqual([...new Set(quizzes.map(({ kind }) => kind))].sort(), ["CROSSWORD", "EXAM", "QUIZ", "TEST"]);
    const types = new Set(quizzes.flatMap(({ questions }) => questions.map((question: AuthorQuizQuestion) => question.type ?? "SINGLE")));
    assert.deepEqual([...types].sort(), ["MULTIPLE", "OPEN", "SINGLE", "TRUE_FALSE", "WORD"]);
  });

  test(`${school.slug}: progress falls mostly on the weekend school days before now and is the same on every run`, () => {
    const days = demoDays(now);
    assert.ok(days.filter(({ weekend }) => weekend).length >= 20);
    assert.ok(days.every(({ start, weekend }) => weekend === [0, 6].includes(start.getUTCDay()) && start < now));

    const first = buildDemoPlan(now, school);
    const second = buildDemoPlan(now, school);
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

  test(`${school.slug}: an award is only issued when every lesson of the course is done, after the last of them`, () => {
    const plan = buildDemoPlan(now, school);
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

  test(`${school.slug}: the draft course stays a draft without learners`, () => {
    const plan = buildDemoPlan(now, school);
    const drafts = plan.courses.filter(({ status }) => status === "DRAFT");
    assert.equal(drafts.length, 1);
    assert.ok(!plan.teamAssignments.some(({ courseId }) => courseId === drafts[0]!.id));
  });

  test(`${school.slug}: class badges are handed out by a teacher of the class and show every validity state`, () => {
    const plan = buildDemoPlan(now, school);
    assert.equal(plan.classBadges.length, school.classBadges.length);
    const teachers = new Map(school.staff.map(({ key }, index) => [key, plan.users[index]!.id]));
    const learnerClass = new Map(plan.memberships.filter(({ role }) => role === "MEMBER").map(({ id, department }) => [id, department]));
    for (const [index, badge] of school.classBadges.entries()) {
      const row = plan.classBadges[index]!;
      assert.equal(row.createdById, teachers.get(badge.teacher));
      assert.ok(school.classes.filter(({ key }) => badge.classes.includes(key)).every(({ teachers: classTeachers }) => classTeachers.includes(badge.teacher)), badge.titleNl);
      const awards = plan.classBadgeAwards.filter(({ badgeId }) => badgeId === row.id);
      assert.ok(awards.length > 0);
      const classNames = school.classes.filter(({ key }) => badge.classes.includes(key)).map(({ name }) => name);
      assert.ok(awards.every(({ membershipId }) => classNames.includes(learnerClass.get(membershipId)!)));
      assert.ok(awards.every(({ awardedAt, approvedAt }) => (awardedAt as Date) < now && (approvedAt as Date) < now && awardedAt! <= approvedAt!));
    }
    const states = new Set(plan.classBadgeAwards.map(({ expiresAt }) => classBadgeValidity((expiresAt as Date | null) ?? null, now)));
    assert.deepEqual([...states].sort(), ["expired", "permanent", "review", "valid"]);
    // An expired badge that was approved again.
    assert.ok(plan.classBadgeAwards.some(({ awardedAt, approvedAt, expiresAt }) => approvedAt! > awardedAt! && (expiresAt as Date) > now));
  });

  test(`${school.slug}: LMS-166: the demo school has the Klasboek on, weekly lessons per class, attendance only for past lessons`, () => {
    const plan = buildDemoPlan(now, school);
    assert.equal(plan.organization.classbookEnabled, true);
    const today = now.toISOString().slice(0, 10);
    const day = (date: unknown) => (date as Date).toISOString().slice(0, 10);
    for (const [index, demoClass] of school.classes.entries()) {
      const sessions = plan.classSessions.filter(({ teamId }) => teamId === plan.teams[index]!.id);
      assert.ok(sessions.length >= 10);
      assert.ok(sessions.every(({ date }) => (date as Date).getUTCDay() === demoClass.weekday));
      assert.ok(sessions.some(({ date }) => day(date) > today), "a planned lesson");
      assert.ok(sessions.every(({ topic }) => topic.length >= 1 && topic.length <= 120 && !/[\r\n]/.test(topic)));
    }
    const sessionDate = new Map(plan.classSessions.map(({ id, date }) => [id, day(date)]));
    assert.ok(plan.classAttendance.length > 0);
    assert.ok(plan.classAttendance.every(({ sessionId }) => sessionDate.get(sessionId)! < today));
    assert.deepEqual(new Set(plan.classAttendance.map(({ status }) => status)), new Set(["PRESENT", "LATE", "EXCUSED", "ABSENT"]));
    assert.ok(plan.classAttendance.every(({ note }) => !note || note.length <= 200));
  });
}

test("demo courses keep the same id on every seed, so their course cover stays the same (v1.4.7)", async () => {
  const { demoCourseId } = await import("../src/lib/demo-seed-core.ts");
  assert.equal(demoCourseId(0), demoCourseId(0));
  assert.notEqual(demoCourseId(0), demoCourseId(1));
  assert.match(demoCourseId(3), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("demo schools do not share a slug, an e-mail domain or a course id", async () => {
  const { demoCourseId } = await import("../src/lib/demo-seed-core.ts");
  assert.equal(new Set(demoSchools.map(({ slug }) => slug)).size, demoSchools.length);
  assert.equal(new Set(demoSchools.map(({ emailDomain }) => emailDomain)).size, demoSchools.length);
  const ids = demoSchools.flatMap((school) => school.courses.map((_, index) => demoCourseId(index, school.slug)));
  assert.equal(new Set(ids).size, ids.length);
});

/** Everything the seed stores for a school, as one text (without names of people, ids and web addresses). */
const storedTexts = (school: (typeof demoSchools)[number]) => {
  const plan = buildDemoPlan(now, school);
  return JSON.stringify([plan.organization.name, plan.teams, plan.courses, plan.modules, plan.lessons.map(({ title, textContent, taskCriteria }) => [title, textContent, taskCriteria]),
    plan.questions, plan.memberships.map(({ jobTitle, department }) => [jobTitle, department]), plan.attempts.map(({ answers }) => answers), plan.submissions.map(({ text, feedback }) => [text, feedback]),
    plan.classBadges, plan.classBadgeAwards.map(({ note }) => note), plan.classSessions, plan.classAttendance.map(({ note }) => note),
    plan.feedbackTickets.map(({ title, description, stepsToReproduce, expected, actual }) => [title, description, stepsToReproduce, expected, actual]), plan.feedbackComments.map(({ body }) => body)]);
};

test("the Turkish and the Dutch demo school each hold one language, and open answers fit their question", () => {
  const turkish = demoSchools.find(({ slug }) => slug === "demo-cinar-okulu")!;
  const dutch = demoSchools.find(({ slug }) => slug === "demo-school-de-zonnewijzer")!;
  // "de" and "en" are also Turkish words, so they do not count here.
  assert.doesNotMatch(storedTexts(turkish), /\b(het|een|van|niet|met|leerling|leraar|klas|groep|waar)\b/i);
  assert.doesNotMatch(storedTexts(dutch), /[ğışİ]|\b(ve|bir|için|öğrenci|sınıf|okul)\b/i);
  for (const school of [turkish, dutch]) {
    // One language: no second title, so the app shows this one whichever language someone uses.
    assert.ok(school.classBadges.every(({ titleTr, descriptionTr }) => titleTr === null && descriptionTr === null));
    const open = school.courses.flatMap(({ modules }) => modules.flatMap(({ lessons }) => lessons))
      .flatMap((lesson) => lesson.type === "QUIZ" ? lesson.quiz.questions.filter(({ type }) => type === "OPEN").map(({ prompt }) => prompt) : []);
    assert.deepEqual(Object.keys(school.openAnswersByPrompt!).sort(), open.sort());
  }
});
