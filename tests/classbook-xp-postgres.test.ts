import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createLearnerAwardProfileStore } from "../src/lib/learner-award-profile-prisma-store.ts";
import { readMemberStats } from "../src/lib/learner-xp-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("LMS-166: Klasboek attendance gives XP and classbook trophies, per school and also after the module is switched off", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the classbook XP integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userIds = Array.from({ length: 4 }, () => crypto.randomUUID());
  const [learnerUser, peerUser, teacherUser, outsiderUser] = userIds as [string, string, string, string];
  const now = new Date("2026-12-09T12:00:00Z");
  let seeded = false;
  const stats = async (organizationId: string) => new Map(
    (await db.$transaction((transaction) => readMemberStats(transaction, organizationId, { now }))).map((row) => [row.membershipId, row]),
  );
  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "Klasboek XP", classbookEnabled: true },
      { id: orgB, slug: orgB, name: "Zonder klasboek", classbookEnabled: false },
    ] });
    await db.user.createMany({ data: userIds.map((id, index) => ({ id, email: `${id}@example.test`, name: `Klasboek ${index}` })) });
    const learner = await db.organizationMembership.create({ data: { organizationId: orgA, userId: learnerUser } });
    const peer = await db.organizationMembership.create({ data: { organizationId: orgA, userId: peerUser } });
    await db.organizationMembership.create({ data: { organizationId: orgA, userId: teacherUser, role: "COACH" } });
    const outsider = await db.organizationMembership.create({ data: { organizationId: orgB, userId: outsiderUser } });
    const team = await db.team.create({ data: { organizationId: orgA, name: "Klas XP" } });

    // Ten weekly lessons up to Monday 7 December; the learner is late once, the peer misses one without excuse.
    for (let week = 0; week < 10; week += 1) {
      const date = new Date(Date.UTC(2026, 9, 5) + week * 7 * 86_400_000);
      const session = await db.classSession.create({ data: {
        organizationId: orgA, teamId: team.id, date, startTime: "10:00", topic: `Les ${week + 1}`, createdById: teacherUser, attendanceTakenAt: date,
      } });
      await db.classAttendance.createMany({ data: [
        { sessionId: session.id, organizationId: orgA, membershipId: learner.id, status: week === 9 ? "LATE" : "PRESENT", recordedById: teacherUser },
        { sessionId: session.id, organizationId: orgA, membershipId: peer.id, status: week === 4 ? "ABSENT" : "PRESENT", recordedById: teacherUser },
      ] });
    }

    const withModule = await stats(orgA);
    const own = withModule.get(learner.id)!;
    // 9 × 5 + 3 = 48 XP for attendance, plus Present (brons 15) and Trouwe leerling (zilver 40).
    assert.equal(own.baseXp, 48);
    assert.equal(own.xp, 48 + 15 + 40);
    // The late lesson on Monday 7 December falls in this week.
    assert.equal(own.weekXp, 3 + 15 + 40);
    // LMS-181 (#260): attendance and its trophies never count on the leaderboard.
    assert.deepEqual(own.board, { xp: 0, weekXp: 0, monthXp: 0 });
    await db.teamMembership.createMany({ data: [learner, peer].map(({ id }) => ({ organizationId: orgA, teamId: team.id, membershipId: id })) });
    const leaderboard = await createLearnerAwardProfileStore(db).getLeaderboard({ organizationId: orgA, userId: learnerUser }, now);
    assert.ok(leaderboard?.enabled);
    assert.equal(leaderboard.classbookEnabled, true);
    assert.deepEqual([leaderboard.viewerWeek?.xp, leaderboard.viewerWeek?.boardXp], [3 + 15 + 40, 0]);
    const viewer = leaderboard.classes[0]!.members.find(({ id }) => id === learner.id)!;
    assert.equal(viewer.xp, 48 + 15 + 40);
    assert.equal(viewer.board.xp, 0);
    const earned = (row: typeof own) => row.trophies.filter((trophy) => trophy.earned).map(({ id }) => id);
    assert.deepEqual(earned(own), ["present", "trouwe-leerling"]);
    assert.ok(own.trophies.some(({ id }) => id === "een-jaar-lang-present"));
    const peerStats = withModule.get(peer.id)!;
    assert.equal(peerStats.baseXp, 45);
    // Nine attended lessons: not yet Present.
    assert.deepEqual(earned(peerStats), []);

    // A school without the module shows no classbook trophies.
    const outside = (await stats(orgB)).get(outsider.id)!;
    assert.equal(outside.trophies.some(({ id }) => id === "present"), false);

    // Switched off: the stored attendance keeps its XP and trophies.
    await db.organization.update({ where: { id: orgA }, data: { classbookEnabled: false } });
    assert.equal((await stats(orgA)).get(learner.id)!.xp, 48 + 15 + 40);
  } finally {
    if (seeded) {
      await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await db.$disconnect();
  }
});
