import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { defaultAiSettings, type AiReservation } from "../src/lib/ai-generation-core.ts";
import { createPrismaAiGenerationStore } from "../src/lib/ai-generation-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL keeps AI settings, budgets and the generation log per school", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the AI generation integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createPrismaAiGenerationStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const teacher = crypto.randomUUID();
  const otherTeacher = crypto.randomUUID();
  const monthStart = new Date(Date.UTC(2000, 0, 1));
  const dayStart = new Date(Date.UTC(2000, 0, 1));
  const reservation = (userId: string): AiReservation => ({
    userId,
    kind: "QUIZ",
    model: "claude-sonnet-5-5",
    sourceLessonIds: [crypto.randomUUID()],
    request: { questions: 5, language: "tr" },
    monthStart,
    dayStart,
  });
  let seeded = false;

  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [
      { id: orgA, slug: orgA, name: "AI school" },
      { id: orgB, slug: orgB, name: "Other school" },
    ] });

    assert.deepEqual(await store.getSettings(orgA), defaultAiSettings);
    assert.deepEqual(await store.reserve(orgA, reservation(teacher)), { kind: "disabled" });

    await store.saveSettings(orgA, { enabled: true, monthlyBudgetCents: 0, dailyLimitPerMember: 2, model: null });
    assert.deepEqual(await store.reserve(orgA, reservation(teacher)), { kind: "budget_exhausted" });

    const saved = await store.saveSettings(orgA, { enabled: true, monthlyBudgetCents: 8, dailyLimitPerMember: 2, model: null });
    assert.deepEqual(saved, { enabled: true, monthlyBudgetCents: 8, dailyLimitPerMember: 2, model: null });
    assert.deepEqual(await store.getSettings(orgB), defaultAiSettings);

    const first = await store.reserve(orgA, reservation(teacher));
    assert.equal(first.kind, "reserved");
    if (first.kind !== "reserved") return;
    await store.complete(orgA, first.id, {
      status: "DRAFT", output: { questions: [] }, inputTokens: 5_000, outputTokens: 3_000, costMicroUsd: 40_000,
    });
    // A foreign school cannot complete or overwrite this row, and a completed row stays final.
    await store.complete(orgB, first.id, { status: "FAILED", error: "x", inputTokens: 0, outputTokens: 0, costMicroUsd: 0 });
    await store.complete(orgA, first.id, { status: "FAILED", error: "x", inputTokens: 0, outputTokens: 0, costMicroUsd: 0 });
    const row = await db.aiGeneration.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "DRAFT");
    assert.equal(row.costMicroUsd, 40_000);
    assert.equal(row.userId, teacher);
    assert.deepEqual(row.request, { questions: 5, language: "tr" });

    // Parallel reservations are serialised; once their cost is recorded the budget of 8 cents is used up.
    const parallel = await Promise.all([store.reserve(orgA, reservation(teacher)), store.reserve(orgA, reservation(otherTeacher))]);
    assert.deepEqual(parallel.map((result) => result.kind).sort(), ["reserved", "reserved"]);
    for (const result of parallel) {
      if (result.kind === "reserved") {
        await store.complete(orgA, result.id, { status: "DRAFT", output: {}, inputTokens: 0, outputTokens: 0, costMicroUsd: 20_000 });
      }
    }
    assert.deepEqual(await store.reserve(orgA, reservation(otherTeacher)), { kind: "budget_exhausted" });

    await store.saveSettings(orgA, { enabled: true, monthlyBudgetCents: 10_000, dailyLimitPerMember: 2, model: null });
    assert.deepEqual(await store.reserve(orgA, reservation(teacher)), { kind: "daily_limit" });
    assert.equal((await store.reserve(orgA, reservation(otherTeacher))).kind, "reserved");

    assert.deepEqual(await store.usage(orgA, monthStart), { monthCostMicroUsd: 80_000, monthGenerations: 4, limitCostMicroUsd: 80_000 });
    assert.deepEqual(await store.usage(orgB, monthStart), { monthCostMicroUsd: 0, monthGenerations: 0, limitCostMicroUsd: 0 });
  } finally {
    if (seeded) await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
    await db.$disconnect();
  }
});
