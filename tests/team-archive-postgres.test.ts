import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaClassbookStore } from "../src/lib/classbook-prisma-store.ts";
import { createLearnerAwardProfileStore } from "../src/lib/learner-award-profile-prisma-store.ts";
import { readMemberSummary } from "../src/lib/member-summary-prisma-store.ts";
import { TeamMembershipTargetNotFoundError } from "../src/lib/team-membership-core.ts";
import { createPrismaTeamMembershipStore } from "../src/lib/team-membership-prisma-store.ts";
import { createPrismaTeamStore } from "../src/lib/team-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL v1.4.20: klas archiveren, scorebord per klas en samenvatting van een persoon", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the team archive test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const teams = createPrismaTeamStore(db);
  const orgId = crypto.randomUUID();
  const userIds: string[] = [];

  try {
    await db.organization.create({ data: { id: orgId, slug: orgId, name: "Weekendschool", classbookEnabled: true } });
    const member = async (role: "COACH" | "MEMBER", name: string) => {
      const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name } });
      userIds.push(user.id);
      return db.organizationMembership.create({ data: { userId: user.id, organizationId: orgId, role, employeeName: name } });
    };
    const teacher = await member("COACH", "Elif Kaya");
    const ayse = await member("MEMBER", "Ayşe");
    const yusuf = await member("MEMBER", "Yusuf");
    const groep = await teams.create(orgId, { name: "Groep 3-4", description: null }, teacher.userId);
    const tieners = await teams.create(orgId, { name: "Tieners", description: null }, teacher.userId);
    await db.teamMembership.createMany({
      data: [teacher, ayse, yusuf].map((m) => ({ organizationId: orgId, teamId: groep.id, membershipId: m.id })),
    });
    await db.teamMembership.create({ data: { organizationId: orgId, teamId: tieners.id, membershipId: yusuf.id } });

    // Overzicht: aantal leerlingen en namen van het personeel, standaard rustig en scorebord aan.
    const listed = await teams.list(orgId);
    assert.deepEqual(listed.map(({ name, learnerCount, teacherNames, playfulness, leaderboardEnabled, archivedAt }) =>
      ({ name, learnerCount, teacherNames, playfulness, leaderboardEnabled, archivedAt })), [
      { name: "Groep 3-4", learnerCount: 2, teacherNames: ["Elif Kaya"], playfulness: "CALM", leaderboardEnabled: true, archivedAt: null },
      { name: "Tieners", learnerCount: 1, teacherNames: [], playfulness: "CALM", leaderboardEnabled: true, archivedAt: null },
    ]);

    // Scorebord per klas: Ayşe zit alleen in Groep 3-4; staat dat uit, dan is haar scorebord uit.
    const awards = createLearnerAwardProfileStore(db);
    await teams.update(orgId, groep.id, { leaderboardEnabled: false, playfulness: "FESTIVE" }, teacher.userId);
    assert.equal((await awards.getLeaderboard({ organizationId: orgId, userId: ayse.userId }))?.enabled, false);
    const yusufBoard = await awards.getLeaderboard({ organizationId: orgId, userId: yusuf.userId });
    assert.equal(yusufBoard?.enabled, true);
    assert.deepEqual(yusufBoard?.classes.map(({ name }) => name), ["Tieners"]);

    // Archiveren: uit de lijst, in de lijst Gearchiveerd, met auditlog; geen nieuwe leerlingen of lessen meer.
    const archived = await teams.update(orgId, tieners.id, { archived: true }, teacher.userId);
    assert.ok(archived?.archivedAt instanceof Date);
    assert.deepEqual((await teams.list(orgId)).map(({ name }) => name), ["Groep 3-4"]);
    assert.deepEqual((await teams.list(orgId, { archived: true })).map(({ name }) => name), ["Tieners"]);
    await assert.rejects(createPrismaTeamMembershipStore(db).add(orgId, tieners.id, ayse.id, teacher.userId), TeamMembershipTargetNotFoundError);
    const classbook = createPrismaClassbookStore(db);
    assert.deepEqual((await classbook.listTeams(orgId)).map(({ name }) => name), ["Groep 3-4"]);
    const session = await classbook.createSession(orgId, teacher.userId, tieners.id, { date: "2026-12-19", startTime: null, topic: "Les", summary: null, homework: null, homeworkModuleId: null });
    assert.equal(session.kind, "not_found");
    assert.equal((await awards.getLeaderboard({ organizationId: orgId, userId: yusuf.userId }))?.enabled, false);
    // De indeling blijft bewaard; terugzetten maakt de klas weer gewoon bruikbaar.
    assert.equal(await db.teamMembership.count({ where: { teamId: tieners.id } }), 1);
    assert.equal(await teams.update(orgId, tieners.id, { archived: true }, teacher.userId).then((team) => team?.name), "Tieners");
    await teams.update(orgId, tieners.id, { archived: false }, teacher.userId);
    assert.equal((await teams.list(orgId)).length, 2);
    const actions = await db.auditEvent.findMany({ where: { organizationId: orgId, targetId: tieners.id }, orderBy: { createdAt: "asc" }, select: { action: true } });
    assert.deepEqual(actions.map(({ action }) => action), ["TEAM_CREATED", "TEAM_ARCHIVED", "TEAM_RESTORED"]);

    // Samenvatting van een persoon: klassen (zonder gearchiveerde), lid sinds, level en cursusvoortgang.
    const course = await db.course.create({ data: { organizationId: orgId, title: "Türkçe okuma", status: "PUBLISHED", publishedAt: new Date() } });
    const courseModule = await db.courseModule.create({ data: { organizationId: orgId, courseId: course.id, title: "Deel 1", position: 1 } });
    const lessons = await Promise.all([0, 1].map((position) => db.lesson.create({
      data: { organizationId: orgId, moduleId: courseModule.id, title: `Les ${position + 1}`, position: position + 1, type: "TEXT", textContent: "Tekst" },
    })));
    await db.courseTeamAssignment.create({ data: { organizationId: orgId, courseId: course.id, teamId: groep.id } });
    await db.lessonCompletion.create({ data: { organizationId: orgId, lessonId: lessons[0]!.id, membershipId: ayse.id } });
    await teams.update(orgId, groep.id, { archived: true }, teacher.userId);
    const summary = await readMemberSummary(db, orgId, ayse.id);
    assert.deepEqual(summary?.classes, []);
    assert.deepEqual(summary?.courses, [{ id: course.id, title: "Türkçe okuma", completed: 1, total: 2 }]);
    assert.ok(summary?.learner && summary.learner.xp > 0 && summary.learner.level >= 1);
    const staff = await readMemberSummary(db, orgId, teacher.id);
    assert.equal(staff?.learner, null);
    assert.deepEqual(staff?.courses, []);
    assert.equal(await readMemberSummary(db, crypto.randomUUID(), ayse.id), null);
  } finally {
    await db.organization.deleteMany({ where: { id: orgId } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
