import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaClassbookStore } from "../src/lib/classbook-prisma-store.ts";
import { createPrismaTeamStore } from "../src/lib/team-prisma-store.ts";
import { collectPersonalData } from "../src/lib/personal-data-export.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL classbook store: lessons, attendance, learner week and audit", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the classbook store test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaClassbookStore(db);
  const orgId = crypto.randomUUID();
  const otherOrgId = crypto.randomUUID();
  const userIds: string[] = [];

  try {
    await db.organization.create({ data: { id: orgId, slug: orgId, name: "Weekendschool", classbookEnabled: false } });
    await db.organization.create({ data: { id: otherOrgId, slug: otherOrgId, name: "Andere school" } });
    const member = async (organizationId: string, role: "COACH" | "MEMBER", name: string) => {
      const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name } });
      userIds.push(user.id);
      return db.organizationMembership.create({ data: { userId: user.id, organizationId, role, employeeName: name } });
    };
    const teacher = await member(orgId, "COACH", "Leraar");
    const ayse = await member(orgId, "MEMBER", "Ayşe");
    const yusuf = await member(orgId, "MEMBER", "Yusuf");
    const outsider = await member(orgId, "MEMBER", "Zeynep");
    const team = await db.team.create({ data: { organizationId: orgId, name: "Klas 3A" } });
    const otherTeam = await db.team.create({ data: { organizationId: otherOrgId, name: "Klas 1" } });
    await db.teamMembership.createMany({ data: [ayse, yusuf].map((m) => ({ organizationId: orgId, teamId: team.id, membershipId: m.id })) });

    assert.equal(await store.isEnabled(orgId), false);
    await db.organization.update({ where: { id: orgId }, data: { classbookEnabled: true } });
    assert.equal(await store.isEnabled(orgId), true);
    assert.deepEqual(await store.listTeams(orgId), [{ id: team.id, name: "Klas 3A" }]);

    // A teacher plans this Saturday's lesson and next Saturday's lesson.
    const input = { date: "2026-12-19", startTime: "10:00", topic: "Sura Al-Fatiha", summary: "Samen gereciteerd.", homework: "Vers 1-3", homeworkModuleId: null };
    const created = await store.createSession(orgId, teacher.userId, team.id, input);
    assert.equal(created.kind, "saved");
    const lesson = created.kind === "saved" ? created.session : null;
    assert.ok(lesson);
    const next = await store.createSession(orgId, teacher.userId, team.id, { ...input, date: "2026-12-26", topic: "Sura An-Nas", summary: null });
    assert.equal(next.kind, "saved");
    assert.equal((await store.createSession(orgId, teacher.userId, otherTeam.id, input)).kind, "not_found", "no lessons in a class of another school");

    const week = await store.teamWeek(orgId, team.id, "2026-12-14", "2026-12-20");
    assert.deepEqual(week?.learners.map((l) => l.name), ["Ayşe", "Yusuf"]);
    assert.deepEqual(week?.sessions.map((s) => s.topic), ["Sura Al-Fatiha"]);
    assert.equal(await store.teamWeek(orgId, otherTeam.id, "2026-12-14", "2026-12-20"), null);

    // Attendance: only from the lesson day, only learners of the class.
    const nextId = next.kind === "saved" ? next.session.id : "";
    assert.equal((await store.recordAttendance(orgId, teacher.userId, nextId, [{ membershipId: ayse.id, status: "PRESENT", note: null }], "2026-12-19")).kind, "future_session");
    assert.equal((await store.recordAttendance(orgId, teacher.userId, lesson.id, [{ membershipId: outsider.id, status: "PRESENT", note: null }], "2026-12-19")).kind, "invalid_learners");
    const recorded = await store.recordAttendance(orgId, teacher.userId, lesson.id, [
      { membershipId: ayse.id, status: "PRESENT", note: null },
      { membershipId: yusuf.id, status: "EXCUSED", note: "Ziek gemeld" },
    ], "2026-12-19");
    assert.equal(recorded.kind, "saved");
    const takenAt = recorded.kind === "saved" ? recorded.session.attendanceTakenAt : null;
    assert.ok(takenAt);
    assert.deepEqual(await store.findSession(orgId, lesson.id), { recorded: true });

    // Yusuf leaves the class; his attendance can still be corrected, but not given for a new lesson.
    await db.teamMembership.deleteMany({ where: { teamId: team.id, membershipId: yusuf.id } });
    const corrected = await store.recordAttendance(orgId, teacher.userId, lesson.id, [{ membershipId: yusuf.id, status: "LATE", note: null }], "2026-12-20");
    assert.equal(corrected.kind, "saved");
    assert.equal(corrected.kind === "saved" ? corrected.session.attendanceTakenAt : null, takenAt, "first save time stays");
    assert.deepEqual(corrected.kind === "saved" ? corrected.session.attendance.map((a) => [a.name, a.status]) : [], [["Ayşe", "PRESENT"], ["Yusuf", "LATE"]]);

    // A lesson with attendance cannot move to the future.
    assert.equal((await store.updateSession(orgId, teacher.userId, lesson.id, { ...input, date: "2026-12-27" }, "2026-12-20")).kind, "future_attendance");
    const updated = await store.updateSession(orgId, teacher.userId, lesson.id, { ...input, summary: "Vers 1-7 gereciteerd." }, "2026-12-20");
    assert.equal(updated.kind === "saved" ? updated.session.summary : null, "Vers 1-7 gereciteerd.");

    // Learner week: own classes, own attendance only, and the planned lesson of next week.
    const ayseWeek = await store.learnerWeek(orgId, ayse.userId, "2026-12-14", "2026-12-20", "2026-12-20");
    assert.deepEqual(ayseWeek?.sessions.map((s) => [s.topic, s.attendance?.status]), [["Sura Al-Fatiha", "PRESENT"]]);
    assert.equal(ayseWeek?.schoolYear.from, "2026-09-01");
    assert.equal(ayseWeek?.schoolYear.counts.PRESENT, 1);
    const nextWeek = await store.learnerWeek(orgId, ayse.userId, "2026-12-21", "2026-12-27", "2026-12-20");
    assert.deepEqual(nextWeek?.sessions.map((s) => [s.topic, s.attendance]), [["Sura An-Nas", null]]);
    // Yusuf left the class but still sees the lesson he attended, not the planned one.
    const yusufWeek = await store.learnerWeek(orgId, yusuf.userId, "2026-12-14", "2026-12-27", "2026-12-20");
    assert.deepEqual(yusufWeek?.sessions.map((s) => [s.topic, s.attendance?.status, s.attendance?.note]), [["Sura Al-Fatiha", "LATE", null]]);
    assert.equal(await store.learnerWeek(orgId, teacher.userId, "2026-12-14", "2026-12-20", "2026-12-20"), null, "staff have no learner week");

    // Homework can point to a module of a course assigned to the klas; learners only see it once they can open the course.
    const course = async (organizationId: string, title: string) => {
      const { id } = await db.course.create({ data: { organizationId, title } });
      return { id, module: await db.courseModule.create({ data: { organizationId, courseId: id, title: "Week 3", position: 1 } }) };
    };
    const assigned = await course(orgId, "Koran lezen");
    const unassigned = await course(orgId, "Andere cursus");
    const foreign = await course(otherOrgId, "Cursus van een andere school");
    await db.courseTeamAssignment.create({ data: { organizationId: orgId, courseId: assigned.id, teamId: team.id } });
    const linked = { ...input, date: "2026-12-26", topic: "Sura An-Nas", homework: null, homeworkModuleId: assigned.module.id };
    assert.deepEqual((await store.teamWeek(orgId, team.id, "2026-12-21", "2026-12-27"))?.modules,
      [{ id: assigned.module.id, title: "Week 3", courseTitle: "Koran lezen", published: false }]);
    for (const { module } of [unassigned, foreign]) {
      assert.equal((await store.updateSession(orgId, teacher.userId, nextId, { ...linked, homeworkModuleId: module.id }, "2026-12-20")).kind, "invalid_module");
      assert.equal((await store.createSession(orgId, teacher.userId, team.id, { ...linked, homeworkModuleId: module.id })).kind, "invalid_module");
    }
    const withModule = await store.updateSession(orgId, teacher.userId, nextId, linked, "2026-12-20");
    assert.deepEqual(withModule.kind === "saved" ? withModule.session.homeworkModule : null, { id: assigned.module.id, title: "Week 3", courseTitle: "Koran lezen" });
    const learnerModule = async () => (await store.learnerWeek(orgId, ayse.userId, "2026-12-21", "2026-12-27", "2026-12-20"))?.sessions[0]?.homeworkModule;
    assert.equal(await learnerModule(), null, "a course in draft stays hidden");
    await db.course.update({ where: { id: assigned.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    assert.deepEqual(await learnerModule(), { id: assigned.module.id, title: "Week 3", courseId: assigned.id });
    await db.courseTeamAssignment.deleteMany({ where: { courseId: assigned.id } });
    assert.equal(await learnerModule(), null, "no link to a course the learner can no longer open");
    assert.equal((await store.updateSession(orgId, teacher.userId, nextId, { ...linked, topic: "An-Nas" }, "2026-12-20")).kind, "saved", "an unchanged module does not block other changes");
    await db.courseModule.delete({ where: { id: assigned.module.id } });
    assert.equal((await db.classSession.findUnique({ where: { id: nextId } }))?.homeworkModuleId, null, "the lesson survives a deleted module");

    // The personal data export holds the learner's attendance.
    const exported = await collectPersonalData(db, orgId, yusuf.id);
    assert.deepEqual(exported?.attendance, [{ date: "2026-12-19", class: "Klas 3A", lesson: "Sura Al-Fatiha", status: "LATE", note: null }]);

    assert.equal(await store.deleteSession(orgId, teacher.userId, lesson.id, { allowRecorded: false }), "recorded", "a teacher cannot delete a lesson with attendance");
    assert.equal(await store.deleteSession(orgId, teacher.userId, lesson.id, { allowRecorded: true }), "deleted");
    assert.equal(await store.deleteSession(orgId, teacher.userId, lesson.id, { allowRecorded: true }), "not_found");
    assert.equal(await db.classAttendance.count({ where: { sessionId: lesson.id } }), 0);

    // A teacher cannot wipe recorded attendance by deleting the klas; a school administrator can.
    const teams = createPrismaTeamStore(db);
    const kept = await store.createSession(orgId, teacher.userId, team.id, { ...input, date: "2026-12-12" });
    const keptId = kept.kind === "saved" ? kept.session.id : "";
    const planned = await db.team.create({ data: { organizationId: orgId, name: "Klas zonder aanwezigheid" } });
    await store.createSession(orgId, teacher.userId, planned.id, { ...input, date: "2026-12-26" });
    assert.equal(await teams.delete(orgId, planned.id, teacher.userId), true, "a klas with only planned lessons can go");
    await store.recordAttendance(orgId, teacher.userId, keptId, [{ membershipId: ayse.id, status: "PRESENT", note: null }], "2026-12-20");
    assert.equal(await teams.delete(orgId, team.id, teacher.userId), "recorded_attendance");
    assert.equal(await db.classAttendance.count({ where: { sessionId: keptId } }), 1);
    await db.auditEvent.deleteMany({ where: { organizationId: orgId, action: { in: ["TEAM_DELETED"] } } });
    await db.auditEvent.deleteMany({ where: { organizationId: orgId, relatedId: { in: [planned.id] } } });
    await db.auditEvent.deleteMany({ where: { organizationId: orgId, targetId: keptId } });

    // Races: saving attendance and deleting the klas (teacher) or the lesson (teacher) never both succeed.
    for (let round = 0; round < 5; round += 1) {
      const raceTeam = await db.team.create({ data: { organizationId: orgId, name: `Raceklas ${round}` } });
      await db.teamMembership.create({ data: { organizationId: orgId, teamId: raceTeam.id, membershipId: ayse.id } });
      const raceLesson = await store.createSession(orgId, teacher.userId, raceTeam.id, { ...input, date: "2026-12-19" });
      const raceId = raceLesson.kind === "saved" ? raceLesson.session.id : "";
      const entry = [{ membershipId: ayse.id, status: "PRESENT" as const, note: null }];
      const [saved, removed] = await Promise.all([
        store.recordAttendance(orgId, teacher.userId, raceId, entry, "2026-12-20"),
        round % 2 ? teams.delete(orgId, raceTeam.id, teacher.userId) : store.deleteSession(orgId, teacher.userId, raceId, { allowRecorded: false }),
      ]);
      const deleted = removed === true || removed === "deleted";
      assert.ok(!(saved.kind === "saved" && deleted), `round ${round}: attendance saved and then silently deleted`);
      await db.team.deleteMany({ where: { id: raceTeam.id } });
      await db.auditEvent.deleteMany({ where: { organizationId: orgId, OR: [{ relatedId: raceTeam.id }, { targetId: raceTeam.id }] } });
    }

    const actions = (await db.auditEvent.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "asc" }, select: { action: true, relatedId: true } }));
    assert.deepEqual(actions.map((a) => a.action), [
      "CLASS_SESSION_CREATED", "CLASS_SESSION_CREATED", "CLASS_ATTENDANCE_RECORDED", "CLASS_ATTENDANCE_RECORDED", "CLASS_SESSION_UPDATED", "CLASS_SESSION_UPDATED", "CLASS_SESSION_UPDATED", "CLASS_SESSION_DELETED",
    ]);
    assert.ok(actions.every((a) => a.relatedId === team.id), "audit events point at the class");
    assert.equal(await teams.delete(orgId, team.id, teacher.userId, { allowRecordedAttendance: true }), true);
    assert.equal(await db.classAttendance.count({ where: { organizationId: orgId } }), 0);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
