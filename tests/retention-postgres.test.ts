import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { runRetentionCleanup } from "../src/lib/retention-prisma-store.ts";
import { addUtcMonths } from "../src/lib/retention-core.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL retention cleanup: inactive members after 12 months, old tickets, AI log, expired links", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for retention tests");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  const now = new Date();
  const longAgo = addUtcMonths(now, -13);
  const recently = addUtcMonths(now, -11);
  const school = await db.organization.create({ data: { name: "Bewaarschool", slug: `org-${crypto.randomUUID()}` } });
  const other = await db.organization.create({ data: { name: "Andere school", slug: `org-${crypto.randomUUID()}` } });
  const userIds: string[] = [];
  const person = async (options: { active?: boolean; deactivatedAt?: Date | null; platformAdmin?: boolean } = {}) => {
    const user = await db.user.create({ data: { email: `retention-${crypto.randomUUID()}@example.test`, platformAdmin: options.platformAdmin ?? false } });
    userIds.push(user.id);
    const membership = await db.organizationMembership.create({
      data: { userId: user.id, organizationId: school.id, active: options.active ?? true, deactivatedAt: options.deactivatedAt ?? null },
    });
    return { user, membership };
  };
  try {
    const gone = await person({ active: false, deactivatedAt: longAgo });
    const elsewhere = await person({ active: false, deactivatedAt: longAgo });
    await db.organizationMembership.create({ data: { userId: elsewhere.user.id, organizationId: other.id } });
    const admin = await person({ active: false, deactivatedAt: longAgo, platformAdmin: true });
    const young = await person({ active: false, deactivatedAt: recently });
    const active = await person();
    const undated = await person({ active: false, deactivatedAt: null });

    // Expired helpers of the active person; one fresh of each stays.
    const hour = 60 * 60 * 1000;
    await db.session.create({ data: { userId: active.user.id, tokenHash: `old-${crypto.randomUUID()}`, expiresAt: new Date(now.getTime() - hour) } });
    const liveSession = await db.session.create({ data: { userId: active.user.id, tokenHash: `new-${crypto.randomUUID()}`, expiresAt: new Date(now.getTime() + hour) } });
    await db.employeeInvitation.create({ data: { userId: active.user.id, organizationId: school.id, membershipId: active.membership.id, tokenHash: `old-${crypto.randomUUID()}`, expiresAt: addUtcMonths(now, -2) } });
    const recentInvitation = await db.employeeInvitation.create({ data: { userId: active.user.id, organizationId: school.id, membershipId: active.membership.id, tokenHash: `new-${crypto.randomUUID()}`, expiresAt: new Date(now.getTime() - 24 * hour) } });
    await db.passwordResetToken.create({ data: { userId: active.user.id, tokenHash: `old-${crypto.randomUUID()}`, expiresAt: new Date(now.getTime() - 25 * hour) } });
    const recentReset = await db.passwordResetToken.create({ data: { userId: active.user.id, tokenHash: `new-${crypto.randomUUID()}`, expiresAt: new Date(now.getTime() - hour) } });
    const ai = (createdAt: Date) => db.aiGeneration.create({ data: { organizationId: school.id, userId: active.user.id, kind: "QUIZ", model: "test", request: {}, createdAt } });
    const oldAi = await ai(addUtcMonths(now, -13));
    const newAi = await ai(addUtcMonths(now, -11));
    const ticket = (closedAt: Date | null) => db.feedbackTicket.create({ data: { organizationId: school.id, category: "BUG", title: "Melding", description: "Tekst", status: closedAt ? "DELIVERED" : "NEW", closedAt } });
    const oldTicket = await ticket(addUtcMonths(now, -25));
    const recentTicket = await ticket(addUtcMonths(now, -23));
    const openTicket = await ticket(null);

    // A dry run changes nothing.
    const counted = await runRetentionCleanup(db, now, { dryRun: true });
    assert.ok(counted.inactiveMembers >= 3);
    assert.ok(counted.deletedAccounts >= 1);
    assert.ok(await db.organizationMembership.findUnique({ where: { id: gone.membership.id } }));

    const removed = await runRetentionCleanup(db, now, { dryRun: false });
    assert.ok(removed.inactiveMembers >= 3 && removed.sessions >= 1 && removed.invitations >= 1 && removed.resetLinks >= 1);

    // Memberships: deactivated more than 12 months ago are gone; the account only when no school remains.
    for (const expired of [gone, elsewhere, admin]) assert.equal(await db.organizationMembership.findUnique({ where: { id: expired.membership.id } }), null);
    assert.equal(await db.user.findUnique({ where: { id: gone.user.id } }), null);
    assert.ok(await db.user.findUnique({ where: { id: elsewhere.user.id } }));
    assert.ok(await db.user.findUnique({ where: { id: admin.user.id } }));
    for (const kept of [young, active, undated]) assert.ok(await db.organizationMembership.findUnique({ where: { id: kept.membership.id } }));
    assert.equal(await db.auditEvent.count({ where: { organizationId: school.id, action: "EMPLOYEE_RETENTION_DELETED" } }), 3);

    // Expired helpers are gone, recent ones stay.
    assert.deepEqual((await db.session.findMany({ where: { userId: active.user.id } })).map((row) => row.id), [liveSession.id]);
    assert.deepEqual((await db.employeeInvitation.findMany({ where: { membershipId: active.membership.id } })).map((row) => row.id), [recentInvitation.id]);
    assert.deepEqual((await db.passwordResetToken.findMany({ where: { userId: active.user.id } })).map((row) => row.id), [recentReset.id]);
    assert.equal(await db.aiGeneration.findUnique({ where: { id: oldAi.id } }), null);
    assert.ok(await db.aiGeneration.findUnique({ where: { id: newAi.id } }));
    assert.equal(await db.feedbackTicket.findUnique({ where: { id: oldTicket.id } }), null);
    assert.ok(await db.feedbackTicket.findUnique({ where: { id: recentTicket.id } }));
    assert.ok(await db.feedbackTicket.findUnique({ where: { id: openTicket.id } }));

    // Reactivation clears the clock: a second run removes nothing of this school.
    assert.equal((await runRetentionCleanup(db, now, { dryRun: true })).inactiveMembers, 0);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [school.id, other.id] } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
