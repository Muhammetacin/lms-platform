import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { databaseTimeouts } from "../src/lib/database-url.ts";
import { wipeOrganization } from "../src/lib/organization-wipe.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL only the platform administrator wipes an archived school, with the accounts that belong nowhere else", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for the school wipe test");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

  const previousAdmin = await db.user.findFirst({ where: { platformAdmin: true }, select: { id: true } });
  if (previousAdmin) await db.user.update({ where: { id: previousAdmin.id }, data: { platformAdmin: false } });
  const user = (platformAdmin = false) => db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, platformAdmin } });
  const school = (name: string) => db.organization.create({ data: { name, slug: `org-${crypto.randomUUID()}` } });
  const [admin, owner, learner, shared] = [await user(true), await user(), await user(), await user()];
  const [target, other] = [await school("Wisschool"), await school("Andere school")];
  const users = [admin, owner, learner, shared].map(({ id }) => id);
  try {
    await db.organizationMembership.createMany({ data: [
      { userId: owner.id, organizationId: target.id, role: "OWNER" },
      { userId: admin.id, organizationId: target.id, role: "MEMBER" },
      { userId: learner.id, organizationId: target.id, role: "MEMBER" },
      { userId: shared.id, organizationId: target.id, role: "MEMBER" },
      { userId: shared.id, organizationId: other.id, role: "MEMBER" },
    ] });
    const course = await db.course.create({ data: { organizationId: target.id, title: "Cursus", description: "Tekst" } });
    const wipe = (userId: string, name = "Wisschool") => wipeOrganization(db, userId, target.id, name);

    assert.equal(await wipe(admin.id), "forbidden", "a school that is not archived stays");
    await db.organization.update({ where: { id: target.id }, data: { archivedAt: new Date() } });
    assert.equal(await wipe(owner.id), "forbidden");
    assert.equal(await wipe(admin.id, "wisschool"), "invalid_confirmation");
    assert.equal(await db.organization.count({ where: { id: target.id } }), 1);

    assert.equal(await wipe(admin.id), "wiped");
    assert.equal(await db.organization.count({ where: { id: target.id } }), 0);
    assert.equal(await db.course.count({ where: { id: course.id } }), 0);
    const left = await db.user.findMany({ where: { id: { in: users } }, select: { id: true } });
    assert.deepEqual(left.map(({ id }) => id).sort(), [admin.id, shared.id].sort());
    assert.equal(await db.organizationMembership.count({ where: { organizationId: other.id } }), 1);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [target.id, other.id] } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    if (previousAdmin) await db.user.update({ where: { id: previousAdmin.id }, data: { platformAdmin: true } });
    await db.$disconnect();
  }
});

test("PostgreSQL stops a statement that takes too long and keeps working (v2.0.45)", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl, ...databaseTimeouts }) });
  try {
    assert.deepEqual(await db.$queryRaw`SHOW statement_timeout`, [{ statement_timeout: "20s" }]);
    await assert.rejects(db.$transaction(async (transaction) => {
      await transaction.$executeRaw`SET LOCAL statement_timeout = '50ms'`;
      await transaction.$queryRaw`SELECT 1 FROM (SELECT pg_sleep(2)) AS wait`;
    }));
    assert.deepEqual(await db.$queryRaw`SELECT 1 AS one`, [{ one: 1 }]);
  } finally {
    await db.$disconnect();
  }
});
