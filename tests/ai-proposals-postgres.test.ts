import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createPrismaAiGenerationStore } from "../src/lib/ai-generation-prisma-store.ts";
import { createPrismaAiProposalStore } from "../src/lib/ai-proposals-prisma-store.ts";
import { runRetentionCleanup } from "../src/lib/retention-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL lists AI proposals per school with author and lesson, and failed attempts do not count", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the AI proposal integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const generations = createPrismaAiGenerationStore(db);
  const proposals = createPrismaAiProposalStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const teacher = crypto.randomUUID();
  const colleague = crypto.randomUUID();
  const courseId = crypto.randomUUID();
  const moduleId = crypto.randomUUID();
  const lessonId = crypto.randomUUID();
  const now = new Date();
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "AI school" },
      { id: orgB, slug: orgB, name: "Other school" },
    ] });
    await db.user.createMany({ data: [
      { id: teacher, email: `${teacher}@example.test`, name: "Elif Kaya" },
      { id: colleague, email: `${colleague}@example.test` },
    ] });
    await db.organizationMembership.createMany({ data: [
      { userId: teacher, organizationId: orgA, role: "COACH" },
      { userId: colleague, organizationId: orgA, role: "COACH", employeeName: "Murat Şahin" },
    ] });
    await db.course.create({ data: { id: courseId, organizationId: orgA, title: "Geschiedenis en cultuur" } });
    await db.courseModule.create({ data: { id: moduleId, organizationId: orgA, courseId, title: "Module 1", position: 1 } });
    await db.lesson.create({ data: { id: lessonId, organizationId: orgA, moduleId, title: "De Zijderoute", type: "QUIZ", position: 1 } });

    const row = (data: { userId: string; status: "DRAFT" | "APPLIED" | "FAILED" | "DISCARDED"; createdAt: Date; costMicroUsd?: number; organizationId?: string; kind?: "QUIZ" | "COURSE" }) =>
      db.aiGeneration.create({
        data: {
          organizationId: data.organizationId ?? orgA,
          userId: data.userId,
          kind: data.kind ?? "QUIZ",
          status: data.status,
          model: "claude-sonnet-5-5",
          sourceLessonIds: [],
          request: data.kind === "COURSE" ? { topic: "Tarih ve kültür" } : { kind: "CROSSWORD", quizLessonId: lessonId },
          output: data.status === "FAILED" ? undefined : { questions: [] },
          costMicroUsd: data.costMicroUsd ?? 0,
          createdAt: data.createdAt,
        },
        select: { id: true },
      });
    const fresh = await row({ userId: teacher, status: "DRAFT", createdAt: daysAgo(1), costMicroUsd: 30_000 });
    const added = await row({ userId: colleague, status: "APPLIED", createdAt: daysAgo(60) });
    const old = await row({ userId: teacher, status: "DRAFT", createdAt: daysAgo(40) });
    const failed = await row({ userId: teacher, status: "FAILED", createdAt: now, costMicroUsd: 90_000 });
    await row({ userId: teacher, status: "DRAFT", createdAt: now, organizationId: orgB });
    const course = await row({ userId: colleague, status: "DRAFT", createdAt: daysAgo(2), kind: "COURSE" });

    // The directeur's view: everything of this school from the last 30 days plus what was added; never another school.
    const all = await proposals.list(orgA, { authorId: null, since: daysAgo(30), limit: 50 });
    assert.deepEqual(all.map(({ id }) => id), [failed.id, fresh.id, course.id, added.id]);
    const freshRecord = all.find(({ id }) => id === fresh.id);
    assert.equal(freshRecord?.authorName, "Elif Kaya");
    assert.deepEqual(freshRecord?.target, { courseId, courseTitle: "Geschiedenis en cultuur", lessonId, lessonTitle: "De Zijderoute" });
    assert.equal(all.find(({ id }) => id === added.id)?.authorName, "Murat Şahin");
    assert.equal(all.find(({ id }) => id === course.id)?.target, null);

    // A teacher's own view.
    const own = await proposals.list(orgA, { authorId: teacher, since: daysAgo(30), limit: 50 });
    assert.deepEqual(own.map(({ id }) => id), [failed.id, fresh.id]);
    assert.equal(await proposals.get(orgB, fresh.id), null);

    // Only a proposal still waiting for review can be thrown away, within its own school.
    assert.equal(await proposals.discard(orgB, fresh.id), false);
    assert.equal(await proposals.discard(orgA, added.id), false);
    assert.equal(await proposals.discard(orgA, fresh.id), true);
    const discarded = await db.aiGeneration.findUniqueOrThrow({ where: { id: fresh.id } });
    assert.equal(discarded.status, "DISCARDED");
    assert.equal(discarded.output, null);

    // The failed attempt (90.000) does not count for the school's limit; the platform total still shows it.
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const usage = await generations.usage(orgA, monthStart);
    assert.equal(usage.monthCostMicroUsd - usage.limitCostMicroUsd, 90_000);
    await generations.saveSettings(orgA, { enabled: true, monthlyBudgetCents: 4, dailyLimitPerMember: 1, model: "claude-haiku-5-5" });
    assert.equal((await generations.getSettings(orgA)).model, "claude-haiku-5-5");
    const reserved = await generations.reserve(orgA, {
      userId: teacher, kind: "QUIZ", model: "claude-haiku-5-5", sourceLessonIds: [], request: {}, monthStart, dayStart: daysAgo(0.5),
    });
    // The failed attempt today does not use up the daily limit of 1 either.
    assert.equal(reserved.kind, "reserved");

    // After 30 days a proposal that was not added loses its content; the log line and added proposals stay.
    await runRetentionCleanup(db, now, { dryRun: false });
    const expired = await db.aiGeneration.findUniqueOrThrow({ where: { id: old.id } });
    assert.equal(expired.status, "DISCARDED");
    assert.equal(expired.output, null);
    assert.notEqual((await db.aiGeneration.findUniqueOrThrow({ where: { id: added.id } })).output, null);
    assert.notEqual((await db.aiGeneration.findUniqueOrThrow({ where: { id: course.id } })).output, null);
  } finally {
    if (seeded) {
      await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
      await db.user.deleteMany({ where: { id: { in: [teacher, colleague] } } });
    }
    await db.$disconnect();
  }
});
