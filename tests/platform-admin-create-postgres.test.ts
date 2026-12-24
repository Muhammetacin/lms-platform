import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaPasswordResetStore } from "../src/lib/password-reset-prisma-store.ts";
import { createPlatformAdmin } from "../src/lib/platform-admin-create.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
const rollback = new Error("rollback");

test("PostgreSQL first platform administrator is created once and can request a password link", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for platform administrator tests");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    await db.$transaction(async (tx) => {
      // The function opens its own transaction; inside this rolled-back one it runs directly.
      const scoped = new Proxy(tx, {
        get: (target, key) => key === "$transaction" ? (work: (client: typeof tx) => unknown) => work(tx) : Reflect.get(target, key),
      }) as unknown as PrismaClient;
      await tx.user.updateMany({ where: { platformAdmin: true }, data: { platformAdmin: false } });
      const email = `${crypto.randomUUID()}@example.test`;
      const existing = await tx.user.create({ data: { email: `${crypto.randomUUID()}@example.test` } });

      assert.equal(await createPlatformAdmin(scoped, { name: "Beheer" }), "invalid_email");
      assert.equal(await createPlatformAdmin(scoped, { email, name: " " }), "invalid_name");
      assert.equal(await createPlatformAdmin(scoped, { email: existing.email.toUpperCase(), name: "Beheer" }), "account_exists");
      assert.equal(await createPlatformAdmin(scoped, { email: ` ${email.toUpperCase()} `, name: "Beheer" }), "created");

      const admin = await tx.user.findUniqueOrThrow({ where: { email }, include: { passwordCredential: true, memberships: true } });
      assert.equal(admin.platformAdmin, true);
      assert.ok(admin.passwordCredential);
      assert.equal(admin.memberships.length, 0);
      assert.deepEqual(await createPrismaPasswordResetStore(scoped).findTargetByEmail(email), { userId: admin.id, email });

      assert.equal(await createPlatformAdmin(scoped, { email, name: "Beheer" }), "already_configured");
      assert.equal(await createPlatformAdmin(scoped, { email: existing.email, name: "Beheer" }), "other_admin_exists");
      throw rollback;
    }).catch((error: unknown) => { if (error !== rollback) throw error; });
  } finally {
    await db.$disconnect();
  }
});
