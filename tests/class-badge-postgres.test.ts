import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaClassBadgeStore, readLearnerClassBadges } from "../src/lib/class-badge-prisma-store.ts";
import { readMemberStats } from "../src/lib/learner-xp-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL stores class badges per school and counts them for XP", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the class badge integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaClassBadgeStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "Weekendschool" },
      { id: orgB, slug: orgB, name: "Andere school" },
    ] });
    const person = async (organizationId: string, name: string, role: "MEMBER" | "COACH", active = true) => {
      const user = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, name } });
      const membership = await db.organizationMembership.create({ data: { userId: user.id, organizationId, role, active } });
      return { userId: user.id, membershipId: membership.id };
    };
    const teacher = await person(orgA, "Leraar Yusuf", "COACH");
    const ayse = await person(orgA, "Ayşe", "MEMBER");
    const emre = await person(orgA, "Emre", "MEMBER");
    const inactive = await person(orgA, "Oud", "MEMBER", false);
    const otherTeacher = await person(orgB, "Andere leraar", "COACH");
    const otherLearner = await person(orgB, "Ander", "MEMBER");
    const team = await db.team.create({ data: { organizationId: orgA, name: "Klas 3" } });
    await db.teamMembership.create({ data: { organizationId: orgA, teamId: team.id, membershipId: ayse.membershipId } });

    const input = { titleNl: "Surah Al-Fatiha", titleTr: "Fatiha suresi", descriptionNl: null, descriptionTr: null, icon: "BOOK", grade: "SILVER", validityMonths: null } as const;
    const created = await store.create(orgA, teacher.userId, input);
    assert.equal(created.kind, "saved");
    const badgeId = created.kind === "saved" ? created.badge.id : "";
    assert.deepEqual(await store.create(orgA, teacher.userId, input), { kind: "duplicate_title" });
    // The same name is free in another school.
    assert.equal((await store.create(orgB, otherTeacher.userId, input)).kind, "saved");
    assert.deepEqual(await store.update(orgB, otherTeacher.userId, badgeId, input), { kind: "not_found" });

    // Only active learners of the same school can receive it.
    assert.deepEqual(await store.award(orgA, teacher.userId, badgeId, [teacher.membershipId], null), { kind: "invalid_learners" });
    assert.deepEqual(await store.award(orgA, teacher.userId, badgeId, [inactive.membershipId], null), { kind: "invalid_learners" });
    assert.deepEqual(await store.award(orgA, teacher.userId, badgeId, [otherLearner.membershipId], null), { kind: "invalid_learners" });
    assert.deepEqual(await store.award(orgB, otherTeacher.userId, badgeId, [ayse.membershipId], null), { kind: "not_found" });

    assert.deepEqual(await store.award(orgA, teacher.userId, badgeId, [ayse.membershipId], "Uit het hoofd"), { kind: "awarded", awarded: 1, alreadyHeld: 0 });
    assert.deepEqual(await store.award(orgA, teacher.userId, badgeId, [ayse.membershipId, emre.membershipId], null), { kind: "awarded", awarded: 1, alreadyHeld: 1 });
    // The database itself refuses a second active grant.
    await assert.rejects(db.classBadgeAward.create({ data: {
      organizationId: orgA, badgeId, membershipId: ayse.membershipId, awardedById: teacher.userId,
    } }));

    const detail = await store.detail(orgA, badgeId);
    assert.equal(detail?.badge.activeAwards, 2);
    assert.deepEqual(detail?.holders.map(({ name }) => name).sort(), ["Ayşe", "Emre"]);
    assert.equal(detail?.holders.find(({ name }) => name === "Ayşe")?.awardedByName, "Leraar Yusuf");
    assert.deepEqual(detail?.learners.map(({ name }) => name), ["Ayşe", "Emre"]);
    assert.deepEqual(detail?.learners.find(({ name }) => name === "Ayşe")?.teamIds, [team.id]);
    assert.deepEqual(detail?.teams, [{ id: team.id, name: "Klas 3" }]);
    assert.equal(await store.detail(orgB, badgeId), null);

    // XP and profile.
    const xpOf = async (membershipId: string) => (await readMemberStats(db, orgA, { membershipId }))[0]?.baseXp ?? 0;
    assert.equal(await xpOf(ayse.membershipId), 40);
    const profile = await readLearnerClassBadges(db, orgA, ayse.membershipId);
    assert.equal(profile.length, 1);
    assert.equal(profile[0]?.titleTr, "Fatiha suresi");
    assert.equal(profile[0]?.note, "Uit het hoofd");
    assert.equal(profile[0]?.awardedByName, "Leraar Yusuf");

    // Revoke takes the badge and its XP away; it can be granted again later.
    const ayseAward = detail!.holders.find(({ name }) => name === "Ayşe")!.awardId;
    assert.equal(await store.revoke(orgB, otherTeacher.userId, badgeId, ayseAward), "not_found");
    assert.equal(await store.revoke(orgA, teacher.userId, badgeId, ayseAward), "revoked");
    assert.equal(await store.revoke(orgA, teacher.userId, badgeId, ayseAward), "not_found");
    assert.equal(await xpOf(ayse.membershipId), 0);
    assert.deepEqual(await readLearnerClassBadges(db, orgA, ayse.membershipId), []);
    assert.equal((await store.award(orgA, teacher.userId, badgeId, [ayse.membershipId], null)).kind, "awarded");

    // A badge that was handed out cannot be deleted; an unused one can.
    assert.equal(await store.delete(orgA, teacher.userId, badgeId), "has_awards");
    const unused = await store.create(orgA, teacher.userId, { ...input, titleNl: "Dua na het eten" });
    assert.equal(unused.kind, "saved");
    assert.equal(await store.delete(orgA, teacher.userId, unused.kind === "saved" ? unused.badge.id : ""), "deleted");
    assert.deepEqual((await store.list(orgA)).map(({ titleNl }) => titleNl), ["Surah Al-Fatiha"]);

    // Part 2: a badge with a validity of 12 months.
    const yearly = await store.create(orgA, teacher.userId, { ...input, titleNl: "Dua voor het slapen", validityMonths: 12 });
    assert.equal(yearly.kind, "saved");
    const yearlyId = yearly.kind === "saved" ? yearly.badge.id : "";
    assert.equal((await store.award(orgA, teacher.userId, yearlyId, [ayse.membershipId, emre.membershipId], null)).kind, "awarded");
    const yearlyAwards = await db.classBadgeAward.findMany({ where: { badgeId: yearlyId }, orderBy: { membershipId: "asc" } });
    for (const award of yearlyAwards) {
      const months = (award.expiresAt!.getUTCFullYear() - award.approvedAt.getUTCFullYear()) * 12 + award.expiresAt!.getUTCMonth() - award.approvedAt.getUTCMonth();
      assert.equal(months, 12);
    }
    const now = new Date();
    assert.deepEqual(await store.reviewQueue(orgA, now), []);

    // Ayşe's badge expires in 10 days, Emre's expired yesterday.
    const ayseYearly = yearlyAwards.find(({ membershipId }) => membershipId === ayse.membershipId)!;
    const emreYearly = yearlyAwards.find(({ membershipId }) => membershipId === emre.membershipId)!;
    const day = 86_400_000;
    await db.classBadgeAward.update({ where: { id: ayseYearly.id }, data: { approvedAt: new Date(now.getTime() - 355 * day), expiresAt: new Date(now.getTime() + 10 * day) } });
    await db.classBadgeAward.update({ where: { id: emreYearly.id }, data: { approvedAt: new Date(now.getTime() - 366 * day), expiresAt: new Date(now.getTime() - day) } });
    const queue = await store.reviewQueue(orgA, now);
    assert.deepEqual(queue.map(({ name }) => name), ["Emre", "Ayşe"]);
    assert.equal(queue[0]?.titleNl, "Dua voor het slapen");
    assert.deepEqual(await store.reviewQueue(orgB, now), []);

    // An expired badge stays on the profile and keeps its XP.
    const emreBadges = await readLearnerClassBadges(db, orgA, emre.membershipId);
    assert.ok(emreBadges.find(({ titleNl }) => titleNl === "Dua voor het slapen")!.expiresAt! < now);
    assert.equal(await xpOf(emre.membershipId), 80);

    // Renew Ayşe: valid for another year from today, and off the list.
    assert.equal(await store.renew(orgB, otherTeacher.userId, yearlyId, ayseYearly.id), "not_found");
    assert.equal(await store.renew(orgA, teacher.userId, yearlyId, ayseYearly.id), "renewed");
    const renewed = await db.classBadgeAward.findUniqueOrThrow({ where: { id: ayseYearly.id } });
    assert.ok(renewed.expiresAt! > new Date(now.getTime() + 360 * day));

    // Emre is not renewed: he leaves the list; handing the badge out again renews it.
    assert.equal(await store.decline(orgA, teacher.userId, yearlyId, emreYearly.id), "declined");
    assert.deepEqual(await store.reviewQueue(orgA, now), []);
    assert.equal(await store.decline(orgA, teacher.userId, badgeId, detail!.holders.find(({ name }) => name === "Emre")!.awardId), "no_expiry");
    assert.deepEqual(await store.award(orgA, teacher.userId, yearlyId, [emre.membershipId, ayse.membershipId], null), { kind: "awarded", awarded: 1, alreadyHeld: 1 });
    const emreAgain = await db.classBadgeAward.findUniqueOrThrow({ where: { id: emreYearly.id } });
    assert.equal(emreAgain.renewalDeclinedAt, null);
    assert.ok(emreAgain.expiresAt! > now);
    assert.equal(await db.classBadgeAward.count({ where: { badgeId: yearlyId } }), 2);

    const audit = await db.auditEvent.groupBy({ by: ["action"], where: { organizationId: orgA }, _count: true });
    assert.deepEqual(Object.fromEntries(audit.map((row) => [row.action, row._count])), {
      CLASS_BADGE_CREATED: 3, CLASS_BADGE_DELETED: 1, CLASS_BADGE_AWARDED: 5, CLASS_BADGE_REVOKED: 1,
      CLASS_BADGE_RENEWED: 2, CLASS_BADGE_RENEWAL_DECLINED: 1,
    });
  } finally {
    if (seeded) await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    await db.$disconnect();
  }
});
