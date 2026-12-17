import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { dateFromIso, isoDateOf } from "../src/lib/classbook-core.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

async function rejects(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error: unknown) => pattern.test(String((error as Error)?.message ?? error)));
}

test("PostgreSQL stores classbook lessons and attendance with guards and cascades", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the classbook integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const orgId = crypto.randomUUID();
  const otherOrgId = crypto.randomUUID();
  const userIds: string[] = [];

  try {
    const school = await db.organization.create({ data: { id: orgId, slug: orgId, name: "Weekendschool" } });
    await db.organization.create({ data: { id: otherOrgId, slug: otherOrgId, name: "Andere school" } });
    assert.equal(school.classbookEnabled, false, "the module is off until the platform administrator turns it on");

    const makeMember = async (organizationId: string, role: "COACH" | "MEMBER") => {
      const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test` } });
      userIds.push(user.id);
      return db.organizationMembership.create({ data: { userId: user.id, organizationId, role } });
    };
    const teacher = await makeMember(orgId, "COACH");
    const ayse = await makeMember(orgId, "MEMBER");
    const yusuf = await makeMember(orgId, "MEMBER");
    const stranger = await makeMember(otherOrgId, "MEMBER");
    const team = await db.team.create({ data: { organizationId: orgId, name: "Klas 3A" } });
    const otherTeam = await db.team.create({ data: { organizationId: otherOrgId, name: "Klas 1" } });

    const session = await db.classSession.create({ data: {
      organizationId: orgId, teamId: team.id, date: dateFromIso("2026-12-19"), startTime: "10:00",
      topic: "Sura Al-Fatiha", summary: "Samen gereciteerd.", homework: "Vers 1-3 herhalen", createdById: teacher.userId,
    } });
    assert.equal(isoDateOf(session.date), "2026-12-19", "the lesson day is stored as a calendar date");
    assert.equal(session.attendanceTakenAt, null);

    // Length and format checks.
    const base = { organizationId: orgId, teamId: team.id, date: dateFromIso("2026-12-20"), createdById: teacher.userId };
    await rejects(db.classSession.create({ data: { ...base, topic: "" } }), /ClassSession_topic_length/);
    await rejects(db.classSession.create({ data: { ...base, topic: "x".repeat(121) } }), /ClassSession_topic_length/);
    await rejects(db.classSession.create({ data: { ...base, topic: "Les", summary: "x".repeat(2001) } }), /ClassSession_summary_length/);
    await rejects(db.classSession.create({ data: { ...base, topic: "Les", homework: "x".repeat(1001) } }), /ClassSession_homework_length/);
    await rejects(db.classSession.create({ data: { ...base, topic: "Les", startTime: "9:00" } }), /ClassSession_start_time_format/);
    // A lesson cannot point at a class of another school.
    await rejects(db.classSession.create({ data: { ...base, teamId: otherTeam.id, topic: "Les" } }), /Foreign key|foreign key|ClassSession_teamId_organizationId_fkey/);

    await db.classAttendance.createMany({ data: [
      { sessionId: session.id, organizationId: orgId, membershipId: ayse.id, status: "PRESENT", recordedById: teacher.userId },
      { sessionId: session.id, organizationId: orgId, membershipId: yusuf.id, status: "EXCUSED", note: "Ziek gemeld", recordedById: teacher.userId },
    ] });
    // One row per learner per lesson; no learners from another school; short notes.
    await rejects(db.classAttendance.create({ data: { sessionId: session.id, organizationId: orgId, membershipId: ayse.id, status: "LATE", recordedById: teacher.userId } }), /Unique constraint|unique constraint|ClassAttendance_pkey/);
    await rejects(db.classAttendance.create({ data: { sessionId: session.id, organizationId: orgId, membershipId: stranger.id, status: "PRESENT", recordedById: teacher.userId } }), /Foreign key|foreign key|ClassAttendance_membershipId_organizationId_fkey/);
    await rejects(db.classAttendance.update({ where: { sessionId_membershipId: { sessionId: session.id, membershipId: yusuf.id } }, data: { note: "x".repeat(201) } }), /ClassAttendance_note_length/);

    // Deleting a learner removes only that learner's attendance.
    await db.organizationMembership.delete({ where: { id: yusuf.id } });
    assert.equal(await db.classAttendance.count({ where: { sessionId: session.id } }), 1);

    // Deleting the lesson removes its attendance; deleting the class removes its lessons.
    const second = await db.classSession.create({ data: { ...base, topic: "Les 2" } });
    await db.classAttendance.create({ data: { sessionId: second.id, organizationId: orgId, membershipId: ayse.id, status: "ABSENT", recordedById: teacher.userId } });
    await db.classSession.delete({ where: { id: second.id } });
    assert.equal(await db.classAttendance.count({ where: { sessionId: second.id } }), 0);
    await db.team.delete({ where: { id: team.id } });
    assert.equal(await db.classSession.count({ where: { organizationId: orgId } }), 0);
    assert.equal(await db.classAttendance.count({ where: { organizationId: orgId } }), 0);

    await db.organization.update({ where: { id: orgId }, data: { classbookEnabled: true } });
    assert.equal((await db.organization.findUniqueOrThrow({ where: { id: orgId } })).classbookEnabled, true);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [orgId, otherOrgId] } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
