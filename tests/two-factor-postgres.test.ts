import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { totpCode, totpStep, twoFactorKey } from "../src/lib/two-factor-core.ts";
import { createTwoFactorStore, isTwoFactorSetupRequired, removeTwoFactor } from "../src/lib/two-factor-prisma-store.ts";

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

test("a remembered device counts for one user and 7 days, and is forgotten with the second step (v2.0.35)", { skip: !dbUrl && process.env.CI !== "true" }, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the two-factor integration test.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createTwoFactorStore(db, () => twoFactorKey({ production: false }));
  const [userId, otherId] = [crypto.randomUUID(), crypto.randomUUID()];
  const now = new Date("2026-12-29T12:00:10Z");
  const days = (count: number) => new Date(now.getTime() + count * 24 * 60 * 60 * 1000);
  try {
    await db.user.createMany({ data: [userId, otherId].map((id) => ({ id, email: `${id}@example.test` })) });
    const { token, expiresAt } = await store.trustDevice(userId, now);
    assert.deepEqual(expiresAt, days(7));
    assert.equal(JSON.stringify(await db.trustedDevice.findMany({ where: { userId } })).includes(token), false, "only the hash is stored");
    assert.equal(await store.isTrustedDevice(userId, token, days(6.9)), true);
    assert.equal(await store.isTrustedDevice(userId, token, days(7)), false);
    assert.equal(await store.isTrustedDevice(otherId, token, now), false);
    for (const value of [undefined, "", "x"]) assert.equal(await store.isTrustedDevice(userId, value, now), false);

    const secret = (await store.start(userId))!;
    assert.ok(await store.confirm(userId, totpCode(secret, totpStep(now)), "session", now));
    assert.equal(await store.isTrustedDevice(userId, token, now), false, "a new phone forgets the old devices");
    for (const forget of [() => store.disable(userId), () => db.$transaction((transaction) => removeTwoFactor(transaction, userId))]) {
      const device = await store.trustDevice(userId, now);
      await forget();
      assert.equal(await store.isTrustedDevice(userId, device.token, now), false);
    }
  } finally {
    await db.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
    await db.$disconnect();
  }
});

test("a school decides whether its directeur and schoolbeheerder must turn it on (v2.0.35)", { skip: !dbUrl && process.env.CI !== "true" }, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the two-factor integration test.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createTwoFactorStore(db, () => twoFactorKey({ production: false }));
  const organizationId = crypto.randomUUID();
  const roles = ["OWNER", "ADMIN", "COACH", "MEMBER"] as const;
  const users = roles.map((role) => ({ role, id: crypto.randomUUID() }));
  const required = async (production: boolean) => (await Promise.all(users.map(async ({ role, id }) =>
    await isTwoFactorSetupRequired(db, id, production) ? role : null))).filter(Boolean);
  const school = (data: { twoFactorRequired?: boolean | null; archivedAt?: Date | null }) => db.organization.update({ where: { id: organizationId }, data });
  try {
    await db.organization.create({ data: { id: organizationId, slug: organizationId, name: "Tweestaps" } });
    await db.user.createMany({ data: users.map(({ id }) => ({ id, email: `${id}@example.test` })) });
    await db.organizationMembership.createMany({ data: users.map(({ id, role }) => ({ userId: id, organizationId, role })) });
    assert.deepEqual(await required(true), ["OWNER", "ADMIN"], "no choice: on in production");
    assert.deepEqual(await required(false), [], "no choice: off on staging");
    await school({ twoFactorRequired: false });
    assert.deepEqual(await required(true), []);
    await school({ twoFactorRequired: true });
    assert.deepEqual(await required(false), ["OWNER", "ADMIN"]);
    await school({ archivedAt: new Date() });
    assert.deepEqual(await required(false), []);
    await school({ archivedAt: null });

    await db.user.update({ where: { id: users[0]!.id }, data: { platformAdmin: true } });
    assert.deepEqual(await required(false), ["ADMIN"], "the platform administrator is not forced");
    const now = new Date();
    const secret = (await store.start(users[1]!.id))!;
    assert.deepEqual(await required(false), ["ADMIN"], "an unconfirmed secret does not count");
    assert.ok(await store.confirm(users[1]!.id, totpCode(secret, totpStep(now)), "session", now));
    assert.deepEqual(await required(false), []);
  } finally {
    await db.organization.deleteMany({ where: { id: organizationId } });
    await db.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } });
    await db.$disconnect();
  }
});
