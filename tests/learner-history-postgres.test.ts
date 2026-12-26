import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { requireOrganizationPermission, type AuthorizationStore } from "../src/lib/authorization-core.ts";
import { isTrustedAuthRequest, readJsonBody, type AuthenticatedUser } from "../src/lib/auth-core.ts";
import { createCourseHandlers } from "../src/lib/course-core.ts";
import { createCourseModuleHandlers } from "../src/lib/course-module-core.ts";
import { createPrismaCourseModuleStore } from "../src/lib/course-module-prisma-store.ts";
import { createPrismaCourseStore } from "../src/lib/course-prisma-store.ts";
import { createLessonHandlers } from "../src/lib/lesson-core.ts";
import { createPrismaLessonStore } from "../src/lib/lesson-prisma-store.ts";
import { resolveTenantContext, type TenantMembershipStore } from "../src/lib/tenant-context-core.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("Issue #66: definitief verwijderen van inhoud met leerlinghistoriek", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for learner history tests");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  const org = crypto.randomUUID();
  const users = {
    owner: { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test` },
    admin: { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test` },
    coach: { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test` },
    learner: { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test` },
  };
  const priorAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://lms.example.test";

  const membershipStore: TenantMembershipStore & AuthorizationStore = {
    async findOrganizationRole(userId, organizationId) {
      const membership = await db.organizationMembership.findFirst({
        where: { userId, organizationId, active: true }, select: { role: true },
      });
      return membership?.role ?? null;
    },
    async findDefaultOrganizationMembership(userId) {
      return db.organizationMembership.findFirst({
        where: { userId, active: true },
        orderBy: [{ createdAt: "asc" }, { organizationId: "asc" }],
        select: { organizationId: true, role: true },
      });
    },
  };
  const asUser = (record: { id: string; email: string }): AuthenticatedUser => ({ id: record.id, email: record.email, name: null });
  const access = (record: { id: string; email: string }) => ({
    async requireTenantContext() { return resolveTenantContext(asUser(record), undefined, membershipStore); },
    async requirePermission(organizationId: string, permission: Parameters<typeof requireOrganizationPermission>[2]) {
      return requireOrganizationPermission(asUser(record), organizationId, permission, membershipStore);
    },
    isTrustedRequest: isTrustedAuthRequest,
    readBody: (request: Request) => readJsonBody(request, 20 * 1024),
    logError: () => {},
  });
  const lessons = (record: { id: string; email: string }) => createLessonHandlers({ ...access(record), store: createPrismaLessonStore(db) });
  const modules = (record: { id: string; email: string }) => createCourseModuleHandlers({ ...access(record), store: createPrismaCourseModuleStore(db) });
  const courses = (record: { id: string; email: string }) => createCourseHandlers({ ...access(record), store: createPrismaCourseStore(db) });
  const request = (body?: unknown) => new Request("https://lms.example.test/api/organizations/courses", {
    method: "DELETE",
    headers: { "content-type": "application/json", origin: "https://lms.example.test" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const body = async (response: Response) => await response.json() as { error?: string; impact?: Record<string, number> };

  try {
    await db.organization.create({ data: { id: org, name: "Leerhistoriek school", slug: `${org}-history` } });
    await db.user.createMany({ data: Object.values(users) });
    await db.organizationMembership.createMany({ data: [
      { userId: users.owner.id, organizationId: org, role: "OWNER", employeeName: "Directeur" },
      { userId: users.admin.id, organizationId: org, role: "ADMIN", employeeName: "Schoolbeheerder" },
      { userId: users.coach.id, organizationId: org, role: "COACH", employeeName: "Leraar" },
      { userId: users.learner.id, organizationId: org, role: "MEMBER", employeeName: "Leerling" },
    ] });
    const learner = await db.organizationMembership.findFirstOrThrow({ where: { userId: users.learner.id, organizationId: org } });

    const course = await db.course.create({ data: { organizationId: org, title: "Wiskunde 1" } });
    const firstModule = await db.courseModule.create({ data: { organizationId: org, courseId: course.id, title: "Hoofdstuk 1", position: 1 } });
    const [textLesson, quizLesson, emptyLesson] = await Promise.all([
      db.lesson.create({ data: { organizationId: org, moduleId: firstModule.id, title: "Tekst", type: "TEXT", position: 1 } }),
      db.lesson.create({ data: { organizationId: org, moduleId: firstModule.id, title: "Quiz", type: "QUIZ", position: 2 } }),
      db.lesson.create({ data: { organizationId: org, moduleId: firstModule.id, title: "Leeg", type: "TEXT", position: 3 } }),
    ]);
    await db.lessonCompletion.create({ data: { organizationId: org, lessonId: textLesson.id, membershipId: learner.id } });
    const quiz = await db.quiz.create({ data: { organizationId: org, lessonId: quizLesson.id } });
    await db.quizAttempt.create({ data: {
      organizationId: org, quizId: quiz.id, membershipId: learner.id, submissionId: crypto.randomUUID(),
      selections: [0], score: 1, totalQuestions: 1,
    } });

    // Zonder leerlinghistoriek mag een leraar gewoon verwijderen.
    assert.equal((await lessons(users.coach).DELETE(request(), course.id, firstModule.id, emptyLesson.id)).status, 200);

    // Ongeldige bevestiging.
    assert.equal((await lessons(users.admin).DELETE(request({ confirm: true }), course.id, firstModule.id, textLesson.id)).status, 400);

    // Leraar: geweigerd, ook met bevestiging; de les blijft bestaan.
    for (const confirmation of [undefined, { confirmLearnerHistory: true }]) {
      const refused = await lessons(users.coach).DELETE(request(confirmation), course.id, firstModule.id, textLesson.id);
      assert.equal(refused.status, 403);
      assert.equal(refused.headers.get("cache-control"), "no-store");
      const payload = await body(refused);
      assert.equal(payload.error, "learner_history_delete_forbidden");
      assert.deepEqual(payload.impact, {
        learners: 1, lessonCompletions: 1, taskSubmissions: 0, quizAttempts: 0, enrollments: 0, awards: 0,
      });
    }
    assert.ok(await db.lesson.findUnique({ where: { id: textLesson.id } }));

    // Schoolbeheerder: eerst waarschuwing, daarna echt gewist (besluit 1B).
    const warned = await lessons(users.admin).DELETE(request(), course.id, firstModule.id, textLesson.id);
    assert.equal(warned.status, 409);
    assert.equal((await body(warned)).error, "learner_history_confirmation_required");
    assert.equal((await lessons(users.admin).DELETE(request({ confirmLearnerHistory: true }), course.id, firstModule.id, textLesson.id)).status, 200);
    assert.equal(await db.lesson.findUnique({ where: { id: textLesson.id } }), null);
    assert.equal(await db.lessonCompletion.count({ where: { lessonId: textLesson.id } }), 0);

    // Een quizles met pogingen verandert niet van type, ook niet door de directeur; de titel wel.
    const patch = (value: unknown) => new Request("https://lms.example.test/api/organizations/courses", {
      method: "PATCH", headers: { "content-type": "application/json", origin: "https://lms.example.test" }, body: JSON.stringify(value),
    });
    const typeRefused = await lessons(users.owner).PATCH(patch({ type: "TEXT" }), course.id, firstModule.id, quizLesson.id);
    assert.equal(typeRefused.status, 409);
    assert.equal((await body(typeRefused)).error, "quiz_has_attempts");
    assert.equal(await db.quizAttempt.count({ where: { quizId: quiz.id } }), 1);
    assert.equal((await lessons(users.coach).PATCH(patch({ title: "Quiz 1", type: "QUIZ" }), course.id, firstModule.id, quizLesson.id)).status, 200);

    // Quizpogingen tellen mee.
    const quizWarned = await lessons(users.owner).DELETE(request(), course.id, firstModule.id, quizLesson.id);
    assert.equal(quizWarned.status, 409);
    assert.equal((await body(quizWarned)).impact?.quizAttempts, 1);

    // Module met een ingeleverde taak.
    const taskModule = await db.courseModule.create({ data: { organizationId: org, courseId: course.id, title: "Hoofdstuk 2", position: 2 } });
    const taskLesson = await db.lesson.create({ data: { organizationId: org, moduleId: taskModule.id, title: "Taak", type: "TASK", position: 1 } });
    await db.taskSubmission.create({ data: {
      organizationId: org, lessonId: taskLesson.id, membershipId: learner.id, requestId: crypto.randomUUID(), text: "Mijn antwoord",
    } });
    const moduleRefused = await modules(users.coach).DELETE(request({ confirmLearnerHistory: true }), course.id, taskModule.id);
    assert.equal(moduleRefused.status, 403);
    assert.equal((await body(moduleRefused)).impact?.taskSubmissions, 1);
    assert.equal((await modules(users.owner).DELETE(request(), course.id, taskModule.id)).status, 409);
    assert.equal((await modules(users.owner).DELETE(request({ confirmLearnerHistory: true }), course.id, taskModule.id)).status, 200);
    assert.equal(await db.taskSubmission.count({ where: { lessonId: taskLesson.id } }), 0);

    // Cursus met inschrijving en certificaat: dubbele bevestiging met de cursustitel (besluit 6C, 7A).
    await db.courseEnrollment.create({ data: { organizationId: org, courseId: course.id, membershipId: learner.id } });
    await db.courseAward.create({ data: {
      organizationId: org, courseId: course.id, membershipId: learner.id, kind: "CERTIFICATE",
      courseTitle: course.title, organizationName: "Leerhistoriek school", recipientName: "Leerling",
    } });
    const courseRefused = await courses(users.coach).DELETE(request({ confirmTitle: "Wiskunde 1" }), course.id);
    assert.equal(courseRefused.status, 403);
    const refusedImpact = (await body(courseRefused)).impact;
    assert.equal(refusedImpact?.enrollments, 1);
    assert.equal(refusedImpact?.awards, 1);
    assert.equal(refusedImpact?.quizAttempts, 1);
    assert.equal(refusedImpact?.learners, 1);
    const courseWarned = await courses(users.admin).DELETE(request(), course.id);
    assert.equal(courseWarned.status, 409);
    assert.equal((await body(courseWarned)).error, "learner_history_confirmation_required");
    const mismatch = await courses(users.admin).DELETE(request({ confirmTitle: "Wiskunde" }), course.id);
    assert.equal(mismatch.status, 409);
    assert.equal((await body(mismatch)).error, "course_title_mismatch");
    assert.ok(await db.course.findUnique({ where: { id: course.id } }));
    assert.equal((await courses(users.admin).DELETE(request({ confirmTitle: "  Wiskunde 1 " }), course.id)).status, 200);
    assert.equal(await db.course.findUnique({ where: { id: course.id } }), null);
    assert.equal(await db.courseAward.count({ where: { courseId: course.id } }), 0);
    assert.equal(await db.quizAttempt.count({ where: { quizId: quiz.id } }), 0);

    // Cursus zonder historiek: een leraar verwijdert hem zoals voorheen.
    const emptyCourse = await db.course.create({ data: { organizationId: org, title: "Leeg concept" } });
    assert.equal((await courses(users.coach).DELETE(request(), emptyCourse.id)).status, 200);

    // Alleen verwijderingen met leerlinghistoriek komen in het auditlog, met wie het deed.
    const audit = await db.auditEvent.findMany({
      where: { organizationId: org },
      orderBy: { createdAt: "asc" },
      select: { action: true, targetId: true, actorUserId: true },
    });
    assert.deepEqual(audit, [
      { action: "LESSON_DELETED_WITH_HISTORY", targetId: textLesson.id, actorUserId: users.admin.id },
      { action: "MODULE_DELETED_WITH_HISTORY", targetId: taskModule.id, actorUserId: users.owner.id },
      { action: "COURSE_DELETED_WITH_HISTORY", targetId: course.id, actorUserId: users.admin.id },
    ]);
  } finally {
    await db.organization.deleteMany({ where: { id: org } }).catch(() => {});
    await db.user.deleteMany({ where: { id: { in: Object.values(users).map(({ id }) => id) } } }).catch(() => {});
    if (priorAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = priorAppUrl;
    await db.$disconnect();
  }
});
