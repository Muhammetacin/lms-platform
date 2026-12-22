import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { totpCode, totpStep, twoFactorKey } from "../src/lib/two-factor-core.ts";
import { createTwoFactorStore } from "../src/lib/two-factor-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("the second step turns on with a code, and every code works once (LMS-189)", { skip: !dbUrl && process.env.CI !== "true" }, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the two-factor integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createTwoFactorStore(db, () => twoFactorKey({ production: false }));
  const userId = crypto.randomUUID();
  const now = new Date("2026-12-22T12:00:10Z");
  const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
  try {
    await db.user.create({ data: { id: userId, email: `${userId}@example.test` } });
    for (const tokenHash of [`current-${userId}`, `other-${userId}`]) await db.session.create({ data: { userId, tokenHash, expiresAt: later(3600) } });
    assert.equal(await store.verify(userId, null, now), "not_required");
    await store.start(userId);
    const secret = (await store.start(userId))!; // starting again replaces the unconfirmed secret
    const code = (at: Date) => totpCode(secret, totpStep(at));
    assert.equal(await store.verify(userId, null, now), "not_required", "an unconfirmed secret never locks anyone out");
    assert.equal(await store.confirm(userId, "000000" === code(now) ? "111111" : "000000", `current-${userId}`, now), null);
    const recovery = (await store.confirm(userId, code(now), `current-${userId}`, now))!;
    assert.equal(recovery.length, 8);
    assert.deepEqual((await db.session.findMany({ where: { userId } })).map(({ tokenHash }) => tokenHash), [`current-${userId}`]);
    assert.equal(await store.start(userId), null, "an active secret cannot be replaced");

    assert.equal(await store.verify(userId, undefined, now), "required");
    assert.equal(await store.verify(userId, code(now), now), "invalid", "the setup code is used");
    const next = later(60);
    const results = await Promise.all([store.verify(userId, code(next), next), store.verify(userId, code(next), next)]);
    assert.deepEqual(results.sort(), ["invalid", "ok"]);
    const twice = await Promise.all([store.verify(userId, recovery[0], next), store.verify(userId, recovery[0], next)]);
    assert.deepEqual(twice.sort(), ["invalid", "ok"]);
    assert.equal((await store.status(userId)).recoveryCodesLeft, 7);
    const row = await db.twoFactorCredential.findUniqueOrThrow({ where: { userId } });
    assert.equal(JSON.stringify(row).includes(recovery[1]!.replace("-", "")), false);
    await store.disable(userId);
    assert.equal(await store.verify(userId, null, next), "not_required");
  } finally {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
