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
import { createAiQuizHandlers, type AiQuizSourceSummary } from "@/lib/ai-quiz-core";
import { createPrismaAiQuizStore } from "@/lib/ai-quiz-prisma-store";
import { createAiTaskHandlers } from "@/lib/ai-task-core";
import { AI_COURSE_MAX_BODY_BYTES, createAiCourseHandlers } from "@/lib/ai-course-core";
import { createPrismaAiCourseStore } from "@/lib/ai-course-prisma-store";
import { createPrismaAiTaskStore } from "@/lib/ai-task-prisma-store";
import { createAiProposalHandlers, getAiProposal, listAiProposals } from "@/lib/ai-proposals-core";
import { createPrismaAiProposalStore } from "@/lib/ai-proposals-prisma-store";
import { listAiWorkplaceCourses } from "@/lib/ai-workplace-prisma-store";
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
  getGenerator(model) {
    const key = apiKey();
    return key ? createAnthropicAiGenerator({ apiKey: key, model: resolveAiModel(model ?? aiModel()) }) : null;
  },
};

const settingsDependencies = {
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  async isPlatformAdmin(userId: string, organizationId: string) {
    const [{ db }, { hasPlatformAdminAccess }] = await Promise.all([import("@/lib/db"), import("@/lib/platform-admin-access")]);
    return hasPlatformAdminAccess(db, userId, organizationId);
  },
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

async function getQuizStore() {
  const { db } = await import("@/lib/db");
  return createPrismaAiQuizStore(db);
}

export const aiQuizHandlers = createAiQuizHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getQuizStore,
  generation: aiGenerationDependencies,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
});

export type AiQuizPanelData = {
  available: boolean;
  reason: "ready" | "not_configured" | "disabled";
  sources: AiQuizSourceSummary[];
};

/** Data for the "… maken met AI" panels (quiz and task); the caller has already checked MANAGE_COURSES. */
export async function getAiQuizPanelData(courseId: string): Promise<AiQuizPanelData> {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
  const [settings, sources] = await Promise.all([
    getStore().then((store) => store.getSettings(tenant.organizationId)),
    getQuizStore().then((store) => store.listSources(tenant.organizationId, courseId)),
  ]);
  const reason = apiKey() === null ? "not_configured" : settings.enabled ? "ready" : "disabled";
  return { available: reason === "ready", reason, sources };
}

export async function getAiTaskStore() {
  const { db } = await import("@/lib/db");
  return createPrismaAiTaskStore(db);
}

export const aiTaskHandlers = createAiTaskHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getTaskStore: getAiTaskStore,
  generation: aiGenerationDependencies,
  isTrustedRequest: isTrustedAuthRequest,
  // Instructions may be as long as a text lesson (100.000 characters).
  readBody: (request) => readJsonBody(request, 512 * 1024),
});

async function getAiCourseStore() {
  const { db } = await import("@/lib/db");
  return createPrismaAiCourseStore(db);
}

export const aiCourseHandlers = createAiCourseHandlers({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getCourseStore: getAiCourseStore,
  generation: aiGenerationDependencies,
  isTrustedRequest: isTrustedAuthRequest,
  // An optional PDF travels as base64 inside the JSON body.
  readBody: (request) => readJsonBody(request, AI_COURSE_MAX_BODY_BYTES),
});

/** Whether the AI can be used by this school right now; the caller has already checked MANAGE_COURSES. */
export async function getAiAvailability(): Promise<Pick<AiQuizPanelData, "available" | "reason">> {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
  const settings = await getStore().then((store) => store.getSettings(tenant.organizationId));
  const reason = apiKey() === null ? "not_configured" : settings.enabled ? "ready" : "disabled";
  return { available: reason === "ready", reason };
}

async function getProposalStore() {
  const { db } = await import("@/lib/db");
  return createPrismaAiProposalStore(db);
}

const proposalDependencies = {
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore: getProposalStore,
};

/** v1.6.0 AI-werkplek: "Eerder gemaakt". */
export const aiProposalHandlers = createAiProposalHandlers({ ...proposalDependencies, isTrustedRequest: isTrustedAuthRequest });

export function getAiProposalList() {
  return listAiProposals(proposalDependencies);
}

export function getAiProposalDetail(id: string) {
  return getAiProposal(proposalDependencies, id);
}

/** v1.6.1: everything the AI-werkplek page needs; the caller handles access errors. */
export async function getAiWorkplace() {
  const view = await loadAiSettingsView(settingsDependencies);
  const tenant = await requireTenantContext();
  const { db } = await import("@/lib/db");
  const [courses, proposals] = await Promise.all([
    listAiWorkplaceCourses(db, tenant.organizationId),
    listAiProposals(proposalDependencies),
  ]);
  return { view, courses, proposals, role: tenant.role };
}

/**
 * v1.6.1: a proposal from "Eerder gemaakt" or the AI-werkplek, opened in the builder it was made for.
 * Only a proposal that still waits for review, of the right kind and for this lesson; otherwise null.
 */
export async function getAiProposalForBuilder(id: string | undefined, expected: { builder: "quiz" | "task" | "course"; lessonId?: string }) {
  if (!id) return null;
  const proposal = await getAiProposal(proposalDependencies, id).catch(() => null);
  if (!proposal || proposal.status !== "review" || proposal.output === null) return null;
  const builder = proposal.kind === "COURSE" ? "course" : proposal.kind === "TASK" ? "task" : "quiz";
  if (builder !== expected.builder || (expected.lessonId && proposal.lessonId !== expected.lessonId)) return null;
  return proposal;
}
