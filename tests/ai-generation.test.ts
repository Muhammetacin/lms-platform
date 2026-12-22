import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError, type OrganizationPermission } from "../src/lib/authorization-core.ts";
import {
  AiGeneratorError,
  aiBudgetExhausted,
  aiUsagePercent,
  aiCostMicroUsd,
  createAiSettingsHandlers,
  defaultAiModel,
  defaultAiSettings,
  parseAiSettingsUpdate,
  resolveAiModel,
  runAiGeneration,
  startOfUtcDay,
  startOfUtcMonth,
  type AiCompletion,
  type AiGenerationRequest,
  type AiGenerationStore,
  type AiGenerator,
  type AiReservation,
  type AiSettings,
} from "../src/lib/ai-generation-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef";
const now = new Date("2026-12-07T21:00:00Z");

type Row = AiReservation & { id: string; organizationId: string; status: string; costMicroUsd: number; output?: unknown; error?: string; createdAt: Date };

class MemoryAiStore implements AiGenerationStore {
  settings = new Map<string, AiSettings>();
  rows: Row[] = [];

  async getSettings(id: string) { return this.settings.get(id) ?? defaultAiSettings; }
  async saveSettings(id: string, settings: AiSettings) { this.settings.set(id, settings); return settings; }
  async usage(id: string, monthStart: Date) {
    const rows = this.rows.filter((row) => row.organizationId === id && row.createdAt >= monthStart);
    const cost = (list: Row[]) => list.reduce((sum, row) => sum + row.costMicroUsd, 0);
    return {
      monthCostMicroUsd: cost(rows),
      monthGenerations: rows.length,
      limitCostMicroUsd: cost(rows.filter((row) => row.status !== "FAILED")),
    };
  }
  async reserve(id: string, reservation: AiReservation) {
    const settings = await this.getSettings(id);
    if (!settings.enabled) return { kind: "disabled" as const };
    if (aiBudgetExhausted(settings, (await this.usage(id, reservation.monthStart)).limitCostMicroUsd)) {
      return { kind: "budget_exhausted" as const };
    }
    const today = this.rows.filter((row) => row.organizationId === id && row.userId === reservation.userId && row.createdAt >= reservation.dayStart && row.status !== "FAILED");
    if (today.length >= settings.dailyLimitPerMember) return { kind: "daily_limit" as const };
    const row = { ...reservation, id: crypto.randomUUID(), organizationId: id, status: "PENDING", costMicroUsd: 0, createdAt: now };
    this.rows.push(row);
    return { kind: "reserved" as const, id: row.id };
  }
  async complete(id: string, rowId: string, completion: AiCompletion) {
    const row = this.rows.find((candidate) => candidate.id === rowId && candidate.organizationId === id);
    assert.ok(row);
    Object.assign(row, completion);
  }
}

function fakeGenerator(behaviour: "ok" | "invalid" | "refused" | "crash" = "ok"): AiGenerator & { calls: number } {
  return {
    model: defaultAiModel,
    calls: 0,
    async generate() {
      this.calls += 1;
      if (behaviour === "refused") throw new AiGeneratorError("refused", { model: defaultAiModel, inputTokens: 100, outputTokens: 0 });
      if (behaviour === "crash") throw new Error("network");
      return {
        model: defaultAiModel,
        output: behaviour === "ok" ? { questions: ["Wat is 2 + 2?"] } : { nonsense: true },
        inputTokens: 5_000,
        outputTokens: 3_000,
      };
    },
  };
}

const tenant: TenantContext = { userId, organizationId, role: "COACH" };

function dependencies(store: MemoryAiStore, generator: AiGenerator | null, role: TenantContext["role"] = "COACH") {
  const rank = { MEMBER: 1, COACH: 2, ADMIN: 3, OWNER: 4 };
  const required: Partial<Record<OrganizationPermission, keyof typeof rank>> = {
    MANAGE_COURSES: "COACH",
  };
  return {
    requireTenantContext: async () => ({ ...tenant, role }),
    requirePermission: async (_organizationId: string, permission: OrganizationPermission) => {
      if (rank[role] < rank[required[permission] ?? "OWNER"]) throw new AuthorizationError("forbidden");
    },
    getStore: async () => store,
    getGenerator: () => generator,
    now: () => now,
  };
}

const request: AiGenerationRequest = {
  kind: "QUIZ",
  sourceLessonIds: ["2efc943b-32ac-4af9-8db7-8d5bfa9cc6aa"],
  request: { questions: 1, language: "nl" },
  input: { system: "Maak een quiz.", prompt: "Lesinhoud", schema: { type: "object" }, maxTokens: 4_000 },
  validate: (output) => (typeof output === "object" && output !== null && "questions" in output ? output : null),
};

test("AI settings accept only complete, bounded values", () => {
  assert.deepEqual(parseAiSettingsUpdate({ enabled: true, monthlyBudgetCents: 5_000, dailyLimitPerMember: 30, model: null }),
    { enabled: true, monthlyBudgetCents: 5_000, dailyLimitPerMember: 30, model: null });
  assert.equal(parseAiSettingsUpdate({ enabled: true, monthlyBudgetCents: -1, dailyLimitPerMember: 30, model: null }), null);
  assert.equal(parseAiSettingsUpdate({ enabled: true, monthlyBudgetCents: 1.5, dailyLimitPerMember: 30, model: null }), null);
  assert.equal(parseAiSettingsUpdate({ enabled: true, monthlyBudgetCents: 100, dailyLimitPerMember: 0, model: null }), null);
  assert.equal(parseAiSettingsUpdate({ enabled: "yes", monthlyBudgetCents: 100, dailyLimitPerMember: 1, model: null }), null);
  assert.equal(parseAiSettingsUpdate({ enabled: true, monthlyBudgetCents: 100, dailyLimitPerMember: 1, apiKey: "x" }), null);
  assert.equal(parseAiSettingsUpdate([]), null);
});

test("AI cost uses per-model prices and defaults to the cheaper Sonnet model", () => {
  assert.equal(defaultAiModel, "claude-sonnet-5-5");
  assert.equal(resolveAiModel(undefined), "claude-sonnet-5-5");
  assert.equal(resolveAiModel("unknown-model"), "claude-sonnet-5-5");
  assert.equal(resolveAiModel("claude-opus-5-5"), "claude-opus-5-5");
  // 5,000 input × $2/M + 3,000 output × $10/M = $0.04
  assert.equal(aiCostMicroUsd("claude-sonnet-5-5", 5_000, 3_000), 40_000);
  assert.equal(aiCostMicroUsd("claude-opus-5-5", 5_000, 3_000), 80_000);
  assert.equal(aiCostMicroUsd("claude-haiku-5-5", 3, 0), 1);
  assert.equal(aiCostMicroUsd("unknown", 1, 1), 24);
});

test("UTC period boundaries", () => {
  assert.equal(startOfUtcMonth(now).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(startOfUtcDay(now).toISOString(), "2026-12-07T00:00:00.000Z");
});

test("generation is refused when AI is not configured or disabled", async () => {
  const store = new MemoryAiStore();
  assert.deepEqual(await runAiGeneration(dependencies(store, null), request), { kind: "error", code: "ai_not_configured" });
  const generator = fakeGenerator();
  assert.deepEqual(await runAiGeneration(dependencies(store, generator), request), { kind: "error", code: "ai_disabled" });
  assert.equal(generator.calls, 0);
  assert.equal(store.rows.length, 0);
});

test("learners cannot generate", async () => {
  const store = new MemoryAiStore();
  store.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 1_000, dailyLimitPerMember: 5, model: null });
  await assert.rejects(runAiGeneration(dependencies(store, fakeGenerator(), "MEMBER"), request), AuthorizationError);
});

test("a successful generation is stored as a draft with tokens and cost", async () => {
  const store = new MemoryAiStore();
  store.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 1_000, dailyLimitPerMember: 5, model: null });
  const result = await runAiGeneration(dependencies(store, fakeGenerator()), request);
  assert.equal(result.kind, "ok");
  const [row] = store.rows;
  assert.equal(row.status, "DRAFT");
  assert.equal(row.costMicroUsd, 40_000);
  assert.equal(row.userId, userId);
  assert.deepEqual(row.request, { questions: 1, language: "nl" });
  assert.deepEqual(row.output, { questions: ["Wat is 2 + 2?"] });
});

test("invalid output, refusals and outages are logged as failures", async () => {
  const store = new MemoryAiStore();
  store.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 1_000, dailyLimitPerMember: 10, model: null });
  const invalid = await runAiGeneration(dependencies(store, fakeGenerator("invalid")), request);
  assert.equal(invalid.kind === "error" && invalid.code, "ai_invalid_output");
  const refused = await runAiGeneration(dependencies(store, fakeGenerator("refused")), request);
  assert.equal(refused.kind === "error" && refused.code, "ai_refused");
  const crash = await runAiGeneration(dependencies(store, fakeGenerator("crash")), request);
  assert.equal(crash.kind === "error" && crash.code, "ai_unavailable");
  assert.deepEqual(store.rows.map((row) => [row.status, row.error, row.costMicroUsd]), [
    ["FAILED", "ai_invalid_output", 40_000],
    ["FAILED", "ai_refused", 200],
    ["FAILED", "ai_unavailable", 0],
  ]);
});

test("the daily limit per teacher and the monthly budget stop new generations", async () => {
  const store = new MemoryAiStore();
  store.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 1_000, dailyLimitPerMember: 2, model: null });
  const generator = fakeGenerator();
  await runAiGeneration(dependencies(store, generator), request);
  await runAiGeneration(dependencies(store, generator), request);
  assert.deepEqual(await runAiGeneration(dependencies(store, generator), request), { kind: "error", code: "ai_daily_limit" });

  const budgetStore = new MemoryAiStore();
  // Budget of 4 cents = exactly one Sonnet quiz.
  budgetStore.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 4, dailyLimitPerMember: 20, model: null });
  assert.equal((await runAiGeneration(dependencies(budgetStore, generator), request)).kind, "ok");
  assert.deepEqual(await runAiGeneration(dependencies(budgetStore, generator), request), { kind: "error", code: "ai_paused" });
  assert.equal(generator.calls, 3);
});

function usageRow(): Row {
  return {
    id: crypto.randomUUID(), organizationId, userId, kind: "QUIZ", model: defaultAiModel, sourceLessonIds: [], request: {},
    monthStart: now, dayStart: now, status: "DRAFT", costMicroUsd: 0, createdAt: now,
  };
}

test("the school's usage is a whole percentage, 100 once nothing more can be made", () => {
  assert.equal(aiUsagePercent({ monthlyBudgetCents: 1_000 }, 0), 0);
  assert.equal(aiUsagePercent({ monthlyBudgetCents: 1_000 }, 4_099_999), 40);
  assert.equal(aiUsagePercent({ monthlyBudgetCents: 1_000 }, 9_999_999), 99);
  assert.equal(aiUsagePercent({ monthlyBudgetCents: 1_000 }, 10_000_000), 100);
  assert.equal(aiUsagePercent({ monthlyBudgetCents: 0 }, 0), 100);
});

test("a failed attempt does not count for the daily limit or the school's limit", async () => {
  const store = new MemoryAiStore();
  store.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 4, dailyLimitPerMember: 1, model: null });
  assert.equal((await runAiGeneration(dependencies(store, fakeGenerator("invalid")), request)).kind, "error");
  assert.equal((await runAiGeneration(dependencies(store, fakeGenerator()), request)).kind, "ok");
});

test("the generator uses the model the platform administrator chose for the school", async () => {
  const store = new MemoryAiStore();
  store.settings.set(organizationId, { enabled: true, monthlyBudgetCents: 1_000, dailyLimitPerMember: 5, model: "claude-haiku-5-5" });
  const asked: Array<string | null | undefined> = [];
  const generator = fakeGenerator();
  await runAiGeneration({ ...dependencies(store, generator), getGenerator: (model) => { asked.push(model); return generator; } }, request);
  assert.deepEqual(asked, ["claude-haiku-5-5"]);
});

function jsonRequest(body: unknown) {
  return new Request("https://lms.test/api/organizations/ai-settings", { method: "PUT", body: JSON.stringify(body) });
}

function settingsHandlers(store: MemoryAiStore, role: TenantContext["role"], { configured = true, platformAdmin = false } = {}) {
  const base = dependencies(store, null, role);
  return createAiSettingsHandlers({
    ...base,
    isPlatformAdmin: async (id, school) => platformAdmin && id === userId && school === organizationId,
    isConfigured: () => configured,
    model: () => defaultAiModel,
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
}

test("only the platform administrator manages AI settings and sees budget, usage and model", async () => {
  const store = new MemoryAiStore();
  const platform = settingsHandlers(store, "OWNER", { platformAdmin: true });
  const update = { enabled: true, monthlyBudgetCents: 5_000, dailyLimitPerMember: 25, model: "claude-haiku-5-5" };
  const saved = await platform.PUT(jsonRequest(update));
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { settings: update });
  assert.equal((await platform.PUT(jsonRequest({ enabled: true }))).status, 400);
  assert.deepEqual(await (await platform.GET()).json(), {
    canManage: true,
    settings: update,
    usage: { monthCostCents: 0, monthGenerations: 0, usagePercent: 0 },
    configured: true,
    // The school's own choice wins over the server default.
    model: "claude-haiku-5-5",
    defaultModel: defaultAiModel,
  });
});

test("nobody of the school changes AI settings or sees more than on or off and the usage percentage", async () => {
  const store = new MemoryAiStore();
  const settings = { enabled: true, monthlyBudgetCents: 5_000, dailyLimitPerMember: 25, model: "claude-opus-5-5" };
  // $20.48 of $50 = 40.96 % → 40 %; a failed attempt does not count.
  store.rows.push(
    { ...usageRow(), costMicroUsd: 20_480_000, status: "DRAFT" },
    { ...usageRow(), costMicroUsd: 9_000_000, status: "FAILED" },
  );
  store.settings.set(organizationId, settings);
  for (const role of ["COACH", "ADMIN", "OWNER"] as const) {
    const handlers = settingsHandlers(store, role);
    assert.equal((await handlers.PUT(jsonRequest({ ...settings, enabled: false }))).status, 403, role);
    assert.deepEqual(await (await handlers.GET()).json(), { canManage: false, enabled: true, usagePercent: 40 }, role);
    assert.deepEqual(await (await settingsHandlers(store, role, { configured: false }).GET()).json(),
      { canManage: false, enabled: false, usagePercent: 0 }, role);
  }
  assert.equal((await settingsHandlers(store, "MEMBER").GET()).status, 403);
  assert.equal((await settingsHandlers(store, "MEMBER").PUT(jsonRequest(settings))).status, 403);
  assert.deepEqual(store.settings.get(organizationId), settings);
});

test("untrusted settings requests are rejected", async () => {
  const store = new MemoryAiStore();
  const handlers = createAiSettingsHandlers({
    ...dependencies(store, null, "OWNER"),
    isPlatformAdmin: async () => true,
    isConfigured: () => true,
    model: () => defaultAiModel,
    isTrustedRequest: () => false,
    readBody: (request) => request.json(),
  });
  assert.equal((await handlers.PUT(jsonRequest({ enabled: true, monthlyBudgetCents: 1, dailyLimitPerMember: 1, model: null }))).status, 403);
  assert.equal(store.settings.size, 0);
});
