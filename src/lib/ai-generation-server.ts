import "server-only";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import {
  createAiSettingsHandlers,
  loadAiSettingsView,
  resolveAiModel,
  type AiGenerationDependencies,
} from "@/lib/ai-generation-core";
import { createPrismaAiGenerationStore } from "@/lib/ai-generation-prisma-store";
import { createAnthropicAiGenerator } from "@/lib/anthropic-ai-generator";
import { requireTenantContext } from "@/lib/tenant-context";

function apiKey() {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return key ? key : null;
}

const aiModel = () => resolveAiModel(process.env.AI_MODEL?.trim());

async function getStore() {
  const { db } = await import("@/lib/db");
  return createPrismaAiGenerationStore(db);
}

export const aiGenerationDependencies: AiGenerationDependencies = {
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore,
  getGenerator() {
    const key = apiKey();
    return key ? createAnthropicAiGenerator({ apiKey: key, model: aiModel() }) : null;
  },
};

const settingsDependencies = {
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore,
  isConfigured: () => apiKey() !== null,
  model: aiModel,
};

export const aiSettingsHandlers = createAiSettingsHandlers({
  ...settingsDependencies,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
});

export function getAiSettingsView() {
  return loadAiSettingsView(settingsDependencies);
}
