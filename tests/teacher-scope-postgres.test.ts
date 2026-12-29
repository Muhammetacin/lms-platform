import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { requireOrganizationPermission, type AuthorizationStore } from "../src/lib/authorization-core.ts";
import { createPrismaClassBadgeStore } from "../src/lib/class-badge-prisma-store.ts";
import { createPrismaClassbookStore } from "../src/lib/classbook-prisma-store.ts";
import { createPrismaCourseAssignmentStore } from "../src/lib/course-assignment-prisma-store.ts";
import { createCourseTaskStore } from "../src/lib/course-task-prisma-store.ts";
import { createPrismaEmployeeInvitationStore } from "../src/lib/employee-invitation-prisma-store.ts";
import { createEmployeeInvitationHandler } from "../src/lib/employee-invitation-core.ts";
import { createEmployeeManagementHandlers } from "../src/lib/employee-management-core.ts";
import { createPrismaEmployeeManagementStore } from "../src/lib/employee-management-prisma-store.ts";
import { createEmployeeProfileHandlers } from "../src/lib/employee-profile-core.ts";
import { readAssignedCourseProgress } from "../src/lib/learning-progress-prisma-store.ts";
import { readMemberSummary } from "../src/lib/member-summary-prisma-store.ts";
import { createPrismaQuizReviewStore } from "../src/lib/quiz-review-prisma-store.ts";
import { createTeacherWorkStore } from "../src/lib/teacher-work-prisma-store.ts";
import { createTeamHandlers } from "../src/lib/team-core.ts";
import { createTeamMembershipHandlers } from "../src/lib/team-membership-core.ts";
import { createPrismaTeamMembershipStore } from "../src/lib/team-membership-prisma-store.ts";
import { createPrismaTeamStore } from "../src/lib/team-prisma-store.ts";
import { ownClassesUserId } from "../src/lib/team-scope.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

/**
 * Een leraar bereikt alleen zijn eigen klassen en de leerlingen daarin (docs/REGELS.md 1.2). Klas "Eigen" en klas
 * "Ander" zijn gelijk opgezet; alles wat de leraar opvraagt of wijzigt mag alleen klas "Eigen" raken.
 */
test("een leraar bereikt alleen zijn eigen klassen en leerlingen", { skip: !dbUrl && process.env.CI !== "true" }, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the teacher scope test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const org = crypto.randomUUID();
  const userIds: string[] = [];
  try {
    await db.organization.create({ data: { id: org, slug: org, name: "Eigen klassen", classbookEnabled: true } });
    const person = async (name: string, role: "MEMBER" | "COACH" | "ADMIN") => {
      const userId = crypto.randomUUID();
      userIds.push(userId);
      await db.user.create({ data: { id: userId, email: `${userId}@example.test` } });
      return db.organizationMembership.create({ data: { organizationId: org, userId, role, employeeName: name }, select: { id: true, userId: true } });
    };
    const teacher = await person("Leraar", "COACH");
    const colleague = await person("Collega", "COACH");
    const admin = await person("Beheerder", "ADMIN");

    const now = new Date();
    const lastYear = new Date(now.getTime() - 365 * 24 * 3600 * 1000);
    const course = await db.course.create({ data: { organizationId: org, title: "Cursus", status: "PUBLISHED", publishedAt: now } });
    const courseModule = await db.courseModule.create({ data: { organizationId: org, courseId: course.id, position: 1, title: "Module" } });
    const lesson = (position: number, type: "TASK" | "QUIZ") => db.lesson.create({ data: { organizationId: org, moduleId: courseModule.id, position, title: type, type, textContent: type === "TASK" ? "Schrijf" : null } });
    const task = await lesson(1, "TASK");
    const quizLesson = await lesson(2, "QUIZ");
    const quiz = await db.quiz.create({ data: { organizationId: org, lessonId: quizLesson.id } });
    const badge = await db.classBadge.create({ data: { organizationId: org, titleNl: "Badge", icon: "STAR", grade: "GOLD", validityMonths: 12, createdById: admin.userId } });

    const makeClass = async (name: string, teacherId: string) => {
      const learner = await person(`Leerling ${name}`, "MEMBER");
      const team = await db.team.create({ data: { organizationId: org, name } });
      await db.teamMembership.createMany({ data: [teacherId, learner.id].map((membershipId) => ({ organizationId: org, teamId: team.id, membershipId })) });
      await db.courseTeamAssignment.create({ data: { organizationId: org, courseId: course.id, teamId: team.id } });
      const submission = await db.taskSubmission.create({ data: { organizationId: org, lessonId: task.id, membershipId: learner.id, requestId: crypto.randomUUID(), text: "Werk" } });
      const attempt = await db.quizAttempt.create({ data: { organizationId: org, quizId: quiz.id, membershipId: learner.id, submissionId: crypto.randomUUID(), selections: [-1], answers: [{ answer: "x", correct: null }], score: 0, totalQuestions: 1, pendingReview: true } });
      const award = await db.classBadgeAward.create({ data: { organizationId: org, badgeId: badge.id, membershipId: learner.id, awardedById: admin.userId, awardedAt: lastYear, approvedAt: lastYear, expiresAt: now } });
      const session = await db.classSession.create({ data: { organizationId: org, teamId: team.id, date: new Date("2026-12-19T00:00:00Z"), topic: `Les ${name}`, createdById: admin.userId } });
      return { team, learner, submission, attempt, award, session };
    };
    const own = await makeClass("Eigen", teacher.id);
    const other = await makeClass("Ander", colleague.id);
    // Een gearchiveerde klas geeft geen toegang meer, ook niet als de leraar er in zit.
    const archived = await makeClass("Oud", teacher.id);
    await db.team.update({ where: { id: archived.team.id }, data: { archivedAt: now } });

    const roles: AuthorizationStore = {
      findOrganizationRole: async (userId, organizationId) => (await db.organizationMembership.findFirst({ where: { userId, organizationId, active: true } }))?.role ?? null,
    };
    const as = (member: { userId: string }, role: "MEMBER" | "COACH" | "ADMIN") => {
      const user = { id: member.userId, email: `${member.userId}@example.test`, name: null };
      const base = {
        requireTenantContext: async () => ({ userId: member.userId, organizationId: org, role }),
        requirePermission: (organizationId: string, permission: Parameters<typeof requireOrganizationPermission>[2]) => requireOrganizationPermission(user, organizationId, permission, roles),
        isTrustedRequest: () => true,
        readBody: (request: Request) => request.json(),
      };
      const members = createPrismaEmployeeManagementStore(db);
      return {
        teams: createTeamHandlers({ ...base, store: createPrismaTeamStore(db) }),
        teamMembers: createTeamMembershipHandlers({ ...base, store: createPrismaTeamMembershipStore(db) }),
        members: createEmployeeManagementHandlers({ ...base, store: members }),
        profiles: createEmployeeProfileHandlers({ ...base, store: members }),
        invite: createEmployeeInvitationHandler({ ...base, store: createPrismaEmployeeInvitationStore(db), delivery: { available: true, send: async () => {} }, appUrl: "https://school.example.test" }),
      };
    };
    const send = (body: unknown, method = "PATCH") => new Request("https://school.example.test/", { method, body: JSON.stringify(body) });
    const api = as(teacher, "COACH");
    const names = async (response: Response, key: string) => ((await response.json())[key] as Array<{ name: string }>).map(({ name }) => name).sort();

    // Klassen en leden.
    assert.deepEqual(await names(await api.teams.GET(), "teams"), ["Eigen"]);
    assert.deepEqual(await names(await as(own.learner, "MEMBER").teams.GET(), "teams"), ["Eigen"], "een leerling ziet alleen de eigen klas");
    assert.deepEqual(await names(await as(admin, "ADMIN").teams.GET(), "teams"), ["Ander", "Eigen"]);
    assert.deepEqual(await names(await api.members.GET(), "employees"), ["Leerling Eigen", "Leraar"]);
    for (const [target, status] of [[own, 200], [other, 404], [archived, 404]] as const) {
      const label = target.team.name;
      assert.equal((await api.teams.GET_ONE(target.team.id)).status, status, label);
      assert.equal((await api.teams.PATCH(send({ leaderboardEnabled: false }), target.team.id)).status, status, label);
      assert.equal((await api.teamMembers.GET(target.team.id)).status, status, label);
      assert.equal((await api.teamMembers.GET_WITHOUT_ACCOUNT(target.team.id)).status, status, label);
      assert.equal((await api.members.GET_ONE(target.learner.id)).status, status, label);
      assert.equal((await api.profiles.GET(target.learner.id)).status, status, label);
      assert.equal((await api.invite(send({}, "POST"), target.learner.id)).status, status === 200 ? 201 : 404, label);
      assert.equal((await readMemberSummary(db, org, target.learner.id, teacher.userId)) !== null, status === 200, label);
      // Een leraar wijzigt ook bij zijn eigen leerling of klas niets.
      assert.equal((await api.profiles.PATCH(send({ phone: "0470" }), target.learner.id)).status, 404, label);
      assert.equal((await api.members.DEACTIVATE(send({}, "POST"), target.learner.id)).status, 403, label);
      assert.equal((await api.teams.PATCH(send({ archived: true }), target.team.id)).status, 403, label);
      assert.equal((await api.teamMembers.DELETE(send({}, "DELETE"), target.team.id, target.learner.id)).status, 403, label);
    }
    assert.equal((await api.profiles.PATCH(send({ phone: "0470" }), teacher.id)).status, 200, "eigen profiel");
    assert.equal((await db.team.findUniqueOrThrow({ where: { id: other.team.id } })).leaderboardEnabled, true);

    // Cursussen toewijzen en voortgang.
    const scope = ownClassesUserId({ role: "COACH", userId: teacher.userId });
    const assignments = createPrismaCourseAssignmentStore(db, scope);
    assert.deepEqual((await assignments.list(org, course.id)).map(({ name }) => name), ["Eigen"]);
    assert.deepEqual((await assignments.search(org, "team", "")).map(({ name }) => name), ["Eigen"]);
    assert.deepEqual((await assignments.search(org, "member", "")).map(({ name }) => name), ["Leerling Eigen"]);
    assert.equal(await assignments.grant(org, course.id, { type: "member", targetId: own.learner.id }), true);
    assert.equal(await assignments.grant(org, course.id, { type: "member", targetId: other.learner.id }), false);
    assert.equal(await assignments.grant(org, course.id, { type: "team", targetId: other.team.id }), false);
    await assignments.revoke(org, course.id, { type: "team", targetId: other.team.id });
    assert.equal(await db.courseTeamAssignment.count({ where: { teamId: other.team.id } }), 1);
    assert.deepEqual((await readAssignedCourseProgress(db, org, course.id, 1, scope))?.members.map(({ name }) => name), ["Leerling Eigen"]);

    // Nakijken en de startpagina.
    const work = createTeacherWorkStore(db, scope);
    assert.equal(await work.reviewCount(org), 2);
    assert.deepEqual(await work.toDo(org, now), { tasks: 1, quizzes: 1, badges: 1, drafts: 0 });
    assert.deepEqual((await work.today(org, "2026-12-19")).map(({ teamName }) => teamName), ["Eigen"]);
    assert.deepEqual([...new Set((await work.reviewList(org, "pending")).map(({ learner }) => learner))], ["Leerling Eigen"]);
    const tasks = createCourseTaskStore(db, scope);
    const taskAddress = { courseId: course.id, lessonId: task.id };
    assert.deepEqual((await tasks.getForReview(org, taskAddress))?.taskSubmissions.map(({ id }) => id), [own.submission.id]);
    const approve = { status: "APPROVED" as const, feedback: null };
    assert.equal(await tasks.review(org, teacher.userId, taskAddress, other.submission.id, approve), "missing");
    assert.equal(await tasks.review(org, teacher.userId, taskAddress, own.submission.id, approve), "saved");
    const quizzes = createPrismaQuizReviewStore(db, scope);
    const quizAddress = { courseId: course.id, lessonId: quizLesson.id };
    assert.deepEqual((await quizzes.list(org, quizAddress))?.attempts.map(({ id }) => id), [own.attempt.id]);
    assert.equal(await quizzes.review(org, teacher.userId, quizAddress, other.attempt.id, { 0: true }), "missing");
    assert.equal(await quizzes.review(org, teacher.userId, quizAddress, own.attempt.id, { 0: true }), "saved");

    // Klasbadges: de badge is van de school, de uitreikingen per klas.
    const badges = createPrismaClassBadgeStore(db, scope);
    const detail = await badges.detail(org, badge.id);
    assert.deepEqual([detail?.holders.map(({ name }) => name), detail?.learners.map(({ name }) => name), detail?.teams.map(({ name }) => name)], [["Leerling Eigen"], ["Leerling Eigen"], ["Eigen"]]);
    assert.deepEqual((await badges.reviewQueue(org, now)).map(({ name }) => name), ["Leerling Eigen"]);
    assert.equal((await badges.award(org, teacher.userId, badge.id, [own.learner.id, other.learner.id], null)).kind, "invalid_learners");
    for (const action of ["renew", "decline", "revoke"] as const) {
      assert.equal(await badges[action](org, teacher.userId, badge.id, other.award.id), "not_found", action);
      assert.notEqual(await badges[action](org, teacher.userId, badge.id, own.award.id), "not_found", action);
    }

    // Klasboek.
    const classbook = createPrismaClassbookStore(db, scope);
    const input = { date: "2026-12-19", startTime: null, topic: "Les", summary: null, homework: null, homeworkModuleId: null };
    assert.deepEqual((await classbook.listTeams(org)).map(({ name }) => name), ["Eigen"]);
    for (const [target, reachable] of [[own, true], [other, false], [archived, false]] as const) {
      const label = target.team.name;
      const expected = reachable ? "saved" : "not_found";
      assert.equal((await classbook.teamWeek(org, target.team.id, "2026-12-14", "2026-12-20")) !== null, reachable, label);
      assert.equal((await classbook.createSession(org, teacher.userId, target.team.id, input)).kind, expected, label);
      assert.equal((await classbook.updateSession(org, teacher.userId, target.session.id, input, "2026-12-29")).kind, expected, label);
      assert.equal((await classbook.findSession(org, target.session.id)) !== null, reachable, label);
      assert.equal((await classbook.recordAttendance(org, teacher.userId, target.session.id, [{ membershipId: target.learner.id, status: "PRESENT", note: null }], "2026-12-29")).kind, expected, label);
      assert.equal(await classbook.deleteSession(org, teacher.userId, target.session.id, { allowRecorded: false }), reachable ? "recorded" : "not_found", label);
    }
  } finally {
    await db.organization.deleteMany({ where: { id: org } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
