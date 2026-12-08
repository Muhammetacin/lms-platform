import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { recordAuditEvent } from "../src/lib/audit-event.ts";
import {
  findDefaultPlatformAdminOrganization,
  findEffectiveOrganizationRole,
  hasPlatformAdminAccess,
} from "../src/lib/platform-admin-access.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
const rollback = new Error("rollback");

test("PostgreSQL platform administrator has directeur access everywhere without a membership", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for platform administrator tests");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    // Everything runs in one transaction that is rolled back, so an existing
    // platform administrator in the test database is never touched.
    await db.$transaction(async (tx) => {
      await tx.user.updateMany({ where: { platformAdmin: true }, data: { platformAdmin: false } });
      const admin = await tx.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, platformAdmin: true } });
      const outsider = await tx.user.create({ data: { email: `${crypto.randomUUID()}@example.test` } });
      const learner = await tx.user.create({ data: { email: `${crypto.randomUUID()}@example.test` } });
      const school = (data: { inactiveAt?: Date; archivedAt?: Date } = {}) => tx.organization.create({
        data: { name: "Platform test", slug: `org-${crypto.randomUUID()}`, ...data }, select: { id: true },
      });
      const [active, inactive, archived] = await Promise.all([
        school(), school({ inactiveAt: new Date() }), school({ archivedAt: new Date() }),
      ]);
      await tx.organizationMembership.create({ data: { userId: learner.id, organizationId: active.id, role: "MEMBER" } });

      assert.equal(await findEffectiveOrganizationRole(tx, admin.id, active.id), "OWNER");
      assert.equal(await findEffectiveOrganizationRole(tx, admin.id, inactive.id), "OWNER");
      assert.equal(await findEffectiveOrganizationRole(tx, admin.id, archived.id), null);
      assert.equal(await findEffectiveOrganizationRole(tx, outsider.id, active.id), null);
      assert.equal(await findEffectiveOrganizationRole(tx, learner.id, active.id), "MEMBER");
      assert.equal(await hasPlatformAdminAccess(tx, learner.id, active.id), false);
      assert.equal((await findDefaultPlatformAdminOrganization(tx, admin.id))?.role, "OWNER");
      assert.equal(await findDefaultPlatformAdminOrganization(tx, outsider.id), null);

      // No membership is created, so the administrator never appears in school lists.
      assert.equal(await tx.organizationMembership.count({ where: { userId: admin.id } }), 0);

      await recordAuditEvent(tx, active.id, admin.id, "TEAM_CREATED", active.id);
      assert.equal(await tx.auditEvent.count({ where: { organizationId: active.id, actorUserId: admin.id } }), 1);
      await assert.rejects(recordAuditEvent(tx, active.id, outsider.id, "TEAM_CREATED", active.id), /does not belong/);
      throw rollback;
    }).catch((error: unknown) => { if (error !== rollback) throw error; });

    await db.$transaction(async (tx) => {
      await tx.user.updateMany({ where: { platformAdmin: true }, data: { platformAdmin: false } });
      await tx.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, platformAdmin: true } });
      await assert.rejects(tx.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, platformAdmin: true } }));
      throw rollback;
    }).catch((error: unknown) => { if (error !== rollback) throw error; });
  } finally {
    await db.$disconnect();
  }
});
