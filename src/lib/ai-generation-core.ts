import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/**
 * AI generation foundation (LMS-129).
 *
 * The AI only ever produces drafts from course content. A teacher reviews a draft
 * before it is applied. Learner data (names, answers, scores) is never sent.
 */

export const defaultAiModel = "claude-sonnet-5-5";

type ModelPrice = { input: number; output: number };

/** Price in micro-USD per token (= USD per million tokens). `long`: the price once the input passes 100,000 tokens. */
const modelPricing: Record<string, ModelPrice & { long?: ModelPrice }> = {
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, long: { input: 0.5, output: 2.5 } },
  "claude-opus-5-5": { input: 4, output: 20 },
};

export function isSupportedAiModel(model: string | undefined): model is string {
  return typeof model === "string" && Object.hasOwn(modelPricing, model);
}

export function resolveAiModel(configured: string | undefined | null) {
  return isSupportedAiModel(configured ?? undefined) ? configured as string : defaultAiModel;
}

/** v1.6.0: the platform administrator picks a model per school. The school never sees it. */
export const aiModelOptions = [
  { model: "claude-haiku-5-5", nl: "Snel en zuinig", tr: "Hızlı ve ekonomik" },
  { model: "claude-sonnet-5-5", nl: "Standaard", tr: "Standart" },
  { model: "claude-opus-5-5", nl: "Sterkst", tr: "En güçlü" },
] as const;

export function aiCostMicroUsd(model: string, inputTokens: number, outputTokens: number) {
  const pricing = modelPricing[model] ?? modelPricing["claude-opus-5-5"];
  const price = inputTokens > 100_000 && pricing.long ? pricing.long : pricing;
  return Math.ceil(Math.max(0, inputTokens) * price.input + Math.max(0, outputTokens) * price.output);
}

/**
 * v2.0.48: the most one request can cost. The provider calls its token count an estimate, so the input gets 5 % extra;
 * the output can never pass maxTokens.
 */
export function aiMaxCostMicroUsd(model: string, inputTokens: number, maxTokens: number) {
  return aiCostMicroUsd(model, Math.ceil(inputTokens * 1.05), maxTokens);
}

export const microUsdPerCent = 10_000;

export type AiSettings = {
  enabled: boolean;
  monthlyBudgetCents: number;
  dailyLimitPerMember: number;
  /** null: the server default (AI_MODEL). */
  model: string | null;
};

export const defaultAiSettings: AiSettings = {
  enabled: false,
  monthlyBudgetCents: 0,
  dailyLimitPerMember: 20,
  model: null,
};

export const aiSettingsLimits = {
  maxMonthlyBudgetCents: 1_000_000,
  maxDailyLimitPerMember: 500,
};

export type AiUsage = {
  /** Everything spent this month, also on failed attempts, plus the maximum of requests that still run. */
  monthCostMicroUsd: number;
  monthGenerations: number;
};

export type AiGenerationKind = "QUIZ" | "TASK" | "COURSE";

export type AiDocument = { title: string; mediaType: "application/pdf"; data: Uint8Array };

export type AiGenerationInput = {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  /** Teacher-provided course documents (PDF), sent before the prompt. */
  documents?: AiDocument[];
};

export type AiGeneratorResult = {
  model: string;
  output: unknown;
  inputTokens: number;
  outputTokens: number;
};

export type AiGeneratorErrorCode = "refused" | "invalid_output" | "unavailable";

type AiUsageTokens = { model: string; inputTokens: number; outputTokens: number };

export class AiGeneratorError extends Error {
  readonly code: AiGeneratorErrorCode;
  /** null: unknown, for example after a lost connection. The reserved maximum then stays. */
  readonly usage: AiUsageTokens | null;

  constructor(code: AiGeneratorErrorCode, usage: AiUsageTokens | null = null) {
    super(`AI generation failed: ${code}`);
    this.name = "AiGeneratorError";
    this.code = code;
    this.usage = usage;
  }
}

export interface AiGenerator {
  readonly model: string;
  /** Free at the provider; needed before the request may start. */
  countInputTokens(input: AiGenerationInput): Promise<number>;
  generate(input: AiGenerationInput): Promise<AiGeneratorResult>;
}

export type AiReservation = {
  userId: string;
  kind: AiGenerationKind;
  model: string;
  /** Counts for the month budget until the real cost is known. */
  maxCostMicroUsd: number;
  sourceLessonIds: string[];
  request: Record<string, unknown>;
  monthStart: Date;
  dayStart: Date;
};

export type AiCompletion =
  | { status: "DRAFT"; output: unknown; inputTokens: number; outputTokens: number; costMicroUsd: number }
  | { status: "FAILED"; error: string; inputTokens: number; outputTokens: number; /** null: unknown, the reserved maximum stays. */ costMicroUsd: number | null };

export type AiReserveResult =
  | { kind: "reserved"; id: string }
  | { kind: "disabled" | "budget_exhausted" | "over_budget" | "daily_limit" };

export interface AiGenerationStore {
  getSettings(organizationId: string): Promise<AiSettings>;
  saveSettings(organizationId: string, settings: AiSettings): Promise<AiSettings>;
  usage(organizationId: string, monthStart: Date): Promise<AiUsage>;
  /** Checks settings, budget and the daily limit and reserves a PENDING row atomically. */
  reserve(organizationId: string, reservation: AiReservation): Promise<AiReserveResult>;
  complete(organizationId: string, id: string, completion: AiCompletion): Promise<void>;
}

export function startOfUtcMonth(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function startOfUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Nothing more can be made once the month's spend reaches the budget. */
export function aiBudgetExhausted(settings: Pick<AiSettings, "monthlyBudgetCents">, monthCostMicroUsd: number) {
  return monthCostMicroUsd >= settings.monthlyBudgetCents * microUsdPerCent;
}

/** v2.0.48: a request only starts when even its maximum cost still fits, so the budget is a hard limit. */
export function aiBudgetRefusal(settings: Pick<AiSettings, "monthlyBudgetCents">, monthCostMicroUsd: number, maxCostMicroUsd: number) {
  if (aiBudgetExhausted(settings, monthCostMicroUsd)) return "budget_exhausted" as const;
  return monthCostMicroUsd + maxCostMicroUsd > settings.monthlyBudgetCents * microUsdPerCent ? "over_budget" as const : null;
}

function isWholeNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function parseAiSettingsUpdate(value: unknown): AiSettings | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const keys = ["enabled", "monthlyBudgetCents", "dailyLimitPerMember", "model"];
  if (Object.keys(input).some((key) => !keys.includes(key))) return null;
  if (typeof input.enabled !== "boolean") return null;
  if (!isWholeNumber(input.monthlyBudgetCents, 0, aiSettingsLimits.maxMonthlyBudgetCents)) return null;
  if (!isWholeNumber(input.dailyLimitPerMember, 1, aiSettingsLimits.maxDailyLimitPerMember)) return null;
  const model = input.model ?? null;
  if (model !== null && (typeof model !== "string" || !isSupportedAiModel(model))) return null;
  return {
    enabled: input.enabled,
    monthlyBudgetCents: input.monthlyBudgetCents,
    dailyLimitPerMember: input.dailyLimitPerMember,
    model,
  };
}

type TenantDependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
};

export type AiGenerationDependencies = TenantDependencies & {
  getStore(): Promise<AiGenerationStore>;
  /** Returns null when no API key is configured on the server. A null model means the server default. */
  getGenerator(model?: string | null): AiGenerator | null;
  now?(): Date;
};

export type AiGenerationErrorCode =
  | "ai_not_configured"
  | "ai_disabled"
  /** The month budget is spent. The school never learns that this is about a budget (v1.4.34). */
  | "ai_paused"
  /** This request may cost more than what is left this month; a smaller one can still fit. */
  | "ai_too_large"
  | "ai_daily_limit"
  | "ai_refused"
  | "ai_invalid_output"
  | "ai_unavailable";

export const aiGenerationErrorStatus: Record<AiGenerationErrorCode, number> = {
  ai_not_configured: 503,
  ai_disabled: 403,
  ai_paused: 429,
  ai_too_large: 429,
  ai_daily_limit: 429,
  ai_refused: 422,
  ai_invalid_output: 502,
  ai_unavailable: 503,
};

export type AiGenerationResult =
  | { kind: "ok"; id: string; output: unknown }
  | { kind: "error"; code: AiGenerationErrorCode; id?: string };

export type AiGenerationRequest = {
  kind: AiGenerationKind;
  sourceLessonIds: string[];
  /** Teacher-chosen options, stored in the log. Never learner data. */
  request: Record<string, unknown>;
  input: AiGenerationInput;
  /** Validates the model output; return null to reject it. */
  validate(output: unknown): unknown | null;
};

const reserveErrors = {
  disabled: "ai_disabled",
  budget_exhausted: "ai_paused",
  over_budget: "ai_too_large",
  daily_limit: "ai_daily_limit",
} as const;

/**
 * Runs one generation for the current teacher: checks permission, settings,
 * budget and daily limit, calls the model and records the result as a draft.
 */
export async function runAiGeneration(
  dependencies: AiGenerationDependencies,
  generation: AiGenerationRequest,
): Promise<AiGenerationResult> {
  const tenant = await dependencies.requireTenantContext();
  await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
  const store = await dependencies.getStore();
  const { enabled, model } = await store.getSettings(tenant.organizationId);
  const generator = dependencies.getGenerator(model);
  if (!generator) return { kind: "error", code: "ai_not_configured" };
  if (!enabled) return { kind: "error", code: "ai_disabled" };

  let inputTokens: number;
  try {
    inputTokens = await generator.countInputTokens(generation.input);
  } catch (error) {
    if (!(error instanceof AiGeneratorError)) logFailure("AI request could not be measured.", error);
    return { kind: "error", code: "ai_unavailable" };
  }

  const now = dependencies.now?.() ?? new Date();
  const reservation = await store.reserve(tenant.organizationId, {
    userId: tenant.userId,
    kind: generation.kind,
    model: generator.model,
    maxCostMicroUsd: aiMaxCostMicroUsd(generator.model, inputTokens, generation.input.maxTokens),
    sourceLessonIds: generation.sourceLessonIds,
    request: generation.request,
    monthStart: startOfUtcMonth(now),
    dayStart: startOfUtcDay(now),
  });
  if (reservation.kind !== "reserved") return { kind: "error", code: reserveErrors[reservation.kind] };

  const id = reservation.id;
  const fail = async (code: AiGenerationErrorCode, usage: AiGeneratorError["usage"]) => {
    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;
    await store.complete(tenant.organizationId, id, {
      status: "FAILED",
      error: code,
      inputTokens,
      outputTokens,
      costMicroUsd: usage ? aiCostMicroUsd(usage.model, inputTokens, outputTokens) : null,
    });
    return { kind: "error" as const, code, id };
  };

  let result: AiGeneratorResult;
  try {
    result = await generator.generate(generation.input);
  } catch (error) {
    if (error instanceof AiGeneratorError) {
      const code = error.code === "refused" ? "ai_refused"
        : error.code === "invalid_output" ? "ai_invalid_output" : "ai_unavailable";
      return fail(code, error.usage);
    }
    return fail("ai_unavailable", null);
  }

  const output = generation.validate(result.output);
  if (output === null) return fail("ai_invalid_output", result);

  await store.complete(tenant.organizationId, id, {
    status: "DRAFT",
    output,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    costMicroUsd: aiCostMicroUsd(result.model, result.inputTokens, result.outputTokens),
  });
  return { kind: "ok", id, output };
}

/**
 * What staff of a school may know: whether the AI can be used and how much of this month's limit is used,
 * as a whole percentage (v1.6.0, mockup AI-werkplek). Never a budget, amount, limit or model.
 */
export type AiSchoolView = { canManage: false; enabled: boolean; usagePercent: number };

/** Whole percentage of the month budget used, rounded down; 100 once nothing more can be generated. */
export function aiUsagePercent(settings: Pick<AiSettings, "monthlyBudgetCents">, monthCostMicroUsd: number) {
  if (aiBudgetExhausted(settings, monthCostMicroUsd)) return 100;
  return Math.min(99, Math.floor((monthCostMicroUsd / (settings.monthlyBudgetCents * microUsdPerCent)) * 100));
}

/** Full view, only for the platform administrator. */
export type AiPlatformView = {
  canManage: true;
  settings: AiSettings;
  usage: { monthCostCents: number; monthGenerations: number; usagePercent: number };
  configured: boolean;
  /** The model this school uses now: its own choice or the server default. */
  model: string;
  /** The server default (AI_MODEL), used when the school has no own choice. */
  defaultModel: string;
};

export type AiSettingsView = AiSchoolView | AiPlatformView;

export type AiSettingsDependencies = TenantDependencies & {
  /** The platform administrator works in a school with the OWNER role, so the role alone cannot tell them apart. */
  isPlatformAdmin(userId: string, organizationId: string): Promise<boolean>;
  getStore(): Promise<AiGenerationStore>;
  isConfigured(): boolean;
  model(): string;
  now?(): Date;
};

export async function loadAiSettingsView(dependencies: AiSettingsDependencies): Promise<AiSettingsView> {
  const tenant = await dependencies.requireTenantContext();
  await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
  const store = await dependencies.getStore();
  const now = dependencies.now?.() ?? new Date();
  const [settings, usage] = await Promise.all([
    store.getSettings(tenant.organizationId),
    store.usage(tenant.organizationId, startOfUtcMonth(now)),
  ]);
  const usagePercent = aiUsagePercent(settings, usage.monthCostMicroUsd);
  if (!await dependencies.isPlatformAdmin(tenant.userId, tenant.organizationId)) {
    const enabled = settings.enabled && dependencies.isConfigured();
    return { canManage: false, enabled, usagePercent: enabled ? usagePercent : 0 };
  }
  return {
    canManage: true,
    settings,
    usage: {
      monthCostCents: Math.ceil(usage.monthCostMicroUsd / microUsdPerCent),
      monthGenerations: usage.monthGenerations,
      usagePercent,
    },
    configured: dependencies.isConfigured(),
    model: resolveAiModel(settings.model ?? dependencies.model()),
    defaultModel: resolveAiModel(dependencies.model()),
  };
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError || error instanceof TenantContextError) {
    return json({ error: error.code }, error.status);
  }
  logFailure("AI settings request could not be completed.", error);
  return json({ error: "ai_settings_unavailable" }, 503);
}

export function createAiSettingsHandlers(dependencies: AiSettingsDependencies & {
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
}) {
  return {
    async GET() {
      try {
        return json(await loadAiSettingsView(dependencies));
      } catch (error) {
        return errorResponse(error);
      }
    },

    async PUT(request: Request) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
        if (!await dependencies.isPlatformAdmin(tenant.userId, tenant.organizationId)) throw new AuthorizationError("forbidden");
        const settings = parseAiSettingsUpdate(await dependencies.readBody(request));
        if (!settings) return json({ error: "invalid_ai_settings" }, 400);
        const store = await dependencies.getStore();
        return json({ settings: await store.saveSettings(tenant.organizationId, settings) });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
