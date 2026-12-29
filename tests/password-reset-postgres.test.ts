import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { hashResetToken, PASSWORD_RESET_TTL_MS } from "../src/lib/password-reset-core.ts";
import { createPrismaPasswordResetStore } from "../src/lib/password-reset-prisma-store.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL password reset: who may reset, one use, sessions end, audit per school", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for password reset tests");
  assert.equal(new URL(databaseUrl).pathname.slice(1), "lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  const store = createPrismaPasswordResetStore(db);
  const email = () => `reset-${crypto.randomUUID()}@example.test`;
  const school = await db.organization.create({ data: { name: "Herstelschool", slug: `org-${crypto.randomUUID()}` } });
  const closed = await db.organization.create({ data: { name: "Gesloten school", slug: `org-${crypto.randomUUID()}`, inactiveAt: new Date() } });
  const userIds: string[] = [];
  const person = async (role: "OWNER" | "ADMIN" | "COACH" | "MEMBER", options: { password?: boolean; active?: boolean; organizationId?: string } = {}) => {
    const user = await db.user.create({ data: { email: email() } });
    userIds.push(user.id);
    if (options.password !== false) await db.passwordCredential.create({ data: { userId: user.id, passwordHash: "scrypt-v1$old" } });
    const membership = await db.organizationMembership.create({
      data: { userId: user.id, organizationId: options.organizationId ?? school.id, role, active: options.active ?? true },
    });
    return { user, membership };
  };
  try {
    const learner = await person("MEMBER");
    const teacher = await person("COACH");
    const admin = await person("ADMIN");
    const director = await person("OWNER");
    const noPassword = await person("MEMBER", { password: false });
    const inactive = await person("MEMBER", { active: false });
    const closedSchool = await person("MEMBER", { organizationId: closed.id });

    // Self-service: only people with a password in an active school.
    assert.deepEqual(await store.findTargetByEmail(learner.user.email), { userId: learner.user.id, email: learner.user.email });
    for (const nobody of [noPassword, inactive, closedSchool]) assert.equal(await store.findTargetByEmail(nobody.user.email), null);
    for (const other of ["unknown@example.test", learner.user.email.replace("reset", "_eset"), "reset%@example.test"]) assert.equal(await store.findTargetByEmail(other), null);

    // Sent by the school: schoolbeheerder for learners and teachers, directeur also for schoolbeheerders, never for a directeur.
    assert.equal(typeof await store.findTargetByMembership(school.id, learner.membership.id, "ADMIN"), "object");
    assert.equal(typeof await store.findTargetByMembership(school.id, teacher.membership.id, "ADMIN"), "object");
    assert.equal(await store.findTargetByMembership(school.id, admin.membership.id, "ADMIN"), "forbidden");
    assert.equal(typeof await store.findTargetByMembership(school.id, admin.membership.id, "OWNER"), "object");
    assert.equal(await store.findTargetByMembership(school.id, director.membership.id, "OWNER"), "forbidden");
    assert.equal(await store.findTargetByMembership(school.id, learner.membership.id, "COACH"), "forbidden");
    assert.equal(await store.findTargetByMembership(school.id, noPassword.membership.id, "OWNER"), "unavailable");
    assert.equal(await store.findTargetByMembership(school.id, inactive.membership.id, "OWNER"), "unavailable");
    assert.equal(await store.findTargetByMembership(closed.id, learner.membership.id, "OWNER"), "not_found");

    // One use; a newer link invalidates the older; finishing ends every session.
    const now = new Date();
    const first = hashResetToken("A".repeat(43));
    const second = hashResetToken("B".repeat(43));
    await store.createToken(learner.user.id, first, new Date(now.getTime() + PASSWORD_RESET_TTL_MS), now);
    await store.createToken(learner.user.id, second, new Date(now.getTime() + PASSWORD_RESET_TTL_MS), now);
    assert.ok((await store.findToken(first))?.consumedAt);
    await db.session.create({ data: { userId: learner.user.id, tokenHash: crypto.randomUUID(), expiresAt: new Date(now.getTime() + 60_000) } });
    assert.equal(await store.complete(first, "scrypt-v1$new", now), "used");
    const [a, b] = await Promise.all([store.complete(second, "scrypt-v1$new", now), store.complete(second, "scrypt-v1$other", now)]);
    assert.deepEqual([a, b].sort(), ["used", "valid"]);
    assert.ok(["scrypt-v1$new", "scrypt-v1$other"].includes((await db.passwordCredential.findUniqueOrThrow({ where: { userId: learner.user.id } })).passwordHash));
    assert.equal(await db.session.count({ where: { userId: learner.user.id } }), 0);
    assert.equal(await db.auditEvent.count({ where: { organizationId: school.id, action: "PASSWORD_RESET_COMPLETED", targetId: learner.membership.id } }), 1);

    const expired = hashResetToken("C".repeat(43));
    await store.createToken(teacher.user.id, expired, new Date(now.getTime() - 1), now);
    assert.equal(await store.complete(expired, "scrypt-v1$late", now), "expired");

    await store.recordSent(school.id, admin.user.id, teacher.membership.id);
    assert.equal(await db.auditEvent.count({ where: { organizationId: school.id, action: "PASSWORD_RESET_SENT", targetId: teacher.membership.id } }), 1);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: [school.id, closed.id] } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});

test("the migration lowercases addresses and leaves two accounts that differ only in capitals alone (v2.0.40)", {
  skip: !databaseUrl && process.env.CI !== "true",
}, async () => {
  if (!databaseUrl) throw new Error("CI requires TEST_DATABASE_URL for password reset tests");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  const run = crypto.randomUUID();
  const before = [`Alone-${run}@Example.test`, `Twice-${run}@example.test`, `twice-${run}@example.test`];
  try {
    await db.user.createMany({ data: before.map((email) => ({ email })) });
    await db.$executeRawUnsafe(await readFile(new URL("../prisma/migrations/20261229190000_lowercase_email/migration.sql", import.meta.url), "utf8"));
    const after = await db.user.findMany({ where: { email: { contains: run } }, select: { email: true } });
    assert.deepEqual(after.map(({ email }) => email).sort(), [`alone-${run}@example.test`, before[1], before[2]].sort());
  } finally {
    await db.user.deleteMany({ where: { email: { contains: run } } });
    await db.$disconnect();
  }
});
