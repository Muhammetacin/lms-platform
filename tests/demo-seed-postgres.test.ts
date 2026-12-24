import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaClassBadgeStore } from "../src/lib/class-badge-prisma-store.ts";
import { buildDemoPlan, DemoSeedError } from "../src/lib/demo-seed-core.ts";
import { demoSchools } from "../src/lib/demo-seed-schools.ts";
import { writeDemoSchool } from "../src/lib/demo-seed-prisma-store.ts";
import { readLessonActivity } from "../src/lib/learning-progress-prisma-store.ts";
import { readMemberStats } from "../src/lib/learner-xp-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

for (const demoSchool of demoSchools) test(`${demoSchool.slug}: the demo seed builds a lively school, can run again and never touches another school's account`, {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the demo seed integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const now = new Date();
  const otherOrg = crypto.randomUUID();
  try {
    const first = await writeDemoSchool(db, buildDemoPlan(now, demoSchool), "hash-one");
    const second = await writeDemoSchool(db, buildDemoPlan(now, demoSchool), "hash-two");
    assert.equal(second.replaced, true);
    assert.equal(second.accounts, first.accounts);

    const school = await db.organization.findUniqueOrThrow({ where: { slug: demoSchool.slug }, select: { id: true } });
    const organizationId = school.id;
    assert.equal(await db.organization.count({ where: { slug: demoSchool.slug } }), 1);
    const members = await db.organizationMembership.findMany({ where: { organizationId }, select: { id: true, role: true, user: { select: { passwordCredential: { select: { passwordHash: true } } } } } });
    assert.equal(members.length, second.accounts);
    assert.ok(members.every(({ user }) => user.passwordCredential?.passwordHash === "hash-two"));
    assert.deepEqual([...new Set(members.map(({ role }) => role))].sort(), ["ADMIN", "COACH", "MEMBER", "OWNER"]);

    // Awards agree with the progress rules the app uses.
    const learners = members.filter(({ role }) => role === "MEMBER").map(({ id }) => id);
    const courses = await db.course.findMany({ where: { organizationId, status: "PUBLISHED" }, select: { id: true, awardKind: true } });
    const activity = await db.$transaction((transaction) => readLessonActivity(transaction, organizationId, courses.map(({ id }) => id), learners));
    const awards = await db.courseAward.findMany({ where: { organizationId }, select: { courseId: true, membershipId: true } });
    assert.ok(awards.length > 0);
    for (const course of courses.filter(({ awardKind }) => awardKind)) {
      const progress = activity.get(course.id)!;
      for (const learner of learners) {
        const complete = progress.completedByMember.get(learner)?.size === progress.lessons.length;
        const awarded = awards.some((award) => award.courseId === course.id && award.membershipId === learner);
        assert.equal(awarded, complete, `${course.id} ${learner}`);
      }
    }

    const stats = await db.$transaction((transaction) => readMemberStats(transaction, organizationId, { now }));
    assert.ok(stats.filter(({ xp }) => xp > 0).length >= learners.length - 2);
    assert.ok(stats.some(({ level }) => level >= 10));
    // The week starts on Monday (Brussels). Only once this weekend's Saturday lesson (09:00 UTC) has passed,
    // and before Monday starts in Brussels (Sunday 23:00 UTC), must this week have XP. On Monday it never does.
    const day = now.getUTCDay(), hour = now.getUTCHours();
    const weekendLessonPassed = (day === 6 && hour >= 10) || (day === 0 && hour < 22);
    assert.ok(stats.some(({ weekXp }) => weekXp > 0) || !weekendLessonPassed);
    assert.ok(stats.some(({ trophies }) => trophies.filter(({ earned }) => earned).length >= 5));

    // Class badges: stored with the stored teacher account and counted in the review list.
    const badgeAwards = await db.classBadgeAward.findMany({ where: { organizationId }, select: { awardedById: true } });
    assert.equal(badgeAwards.length, second.classBadgeAwards);
    const teacherIds = new Set((await db.organizationMembership.findMany({ where: { organizationId, role: "COACH" }, select: { userId: true } })).map(({ userId }) => userId));
    assert.ok(badgeAwards.every(({ awardedById }) => teacherIds.has(awardedById)));
    assert.ok((await createPrismaClassBadgeStore(db).reviewQueue(organizationId, now)).length > 0);

    // LMS-166: Klasboek lessons and attendance are stored, and attendance shows up as classbook trophies.
    assert.equal(await db.classSession.count({ where: { organizationId } }), second.classSessions);
    assert.ok(await db.classAttendance.count({ where: { organizationId } }) > 0);
    assert.ok(stats.some(({ trophies }) => trophies.some(({ id, earned }) => id === "trouwe-leerling" && earned)));

    // An account that also belongs to another school is never taken over.
    const demoUser = await db.user.findFirstOrThrow({ where: { email: demoSchool.staff.find(({ role }) => role === "COACH")!.email }, select: { id: true } });
    await db.organization.create({ data: { id: otherOrg, slug: otherOrg, name: "Other school" } });
    await db.organizationMembership.create({ data: { organizationId: otherOrg, userId: demoUser.id } });
    await assert.rejects(writeDemoSchool(db, buildDemoPlan(now, demoSchool), "hash-three"), DemoSeedError);
    assert.equal(await db.organization.count({ where: { slug: demoSchool.slug } }), 1);
  } finally {
    await db.organization.deleteMany({ where: { OR: [{ slug: demoSchool.slug }, { id: otherOrg }] } });
    await db.user.deleteMany({ where: { email: { endsWith: `@${demoSchool.emailDomain}` } } });
    await db.$disconnect();
  }
});
