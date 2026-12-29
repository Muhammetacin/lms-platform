import "server-only";
import { requireOrganizationPermission } from "@/lib/authorization";
import { loadAuthorQuiz, type QuizAddress } from "@/lib/quiz-author-core";
import { createPrismaQuizAuthorStore } from "@/lib/quiz-author-prisma-store";
import { ownClassesUserId } from "@/lib/team-scope";
import type { TenantContext } from "@/lib/tenant-context-core";
import { requireTenantContext } from "@/lib/tenant-context";
import { isTrustedAuthRequest, readJsonBody } from "@/lib/auth-core";
import { createQuizReviewHandler } from "@/lib/quiz-review-core";

export const quizAuthorDependencies = {
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  async getStore() {
    const { db } = await import("@/lib/db");
    return createPrismaQuizAuthorStore(db);
  },
};

export function getAuthorQuiz(address: QuizAddress) {
  return loadAuthorQuiz(quizAuthorDependencies, address);
}

async function getQuizReviewStore(tenant: TenantContext) {
  const { db } = await import("@/lib/db");
  const { createPrismaQuizReviewStore } = await import("@/lib/quiz-review-prisma-store");
  return createPrismaQuizReviewStore(db, ownClassesUserId(tenant));
}

/** LMS-133: open answers waiting for a teacher; MANAGE_COURSES is checked here. */
export async function getQuizReview(address: QuizAddress) {
  const tenant = await requireTenantContext();
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_COURSES");
  return (await getQuizReviewStore(tenant)).list(tenant.organizationId, address);
}

export const quizReviewHandler = createQuizReviewHandler({
  requireTenantContext,
  requirePermission: requireOrganizationPermission,
  getStore: getQuizReviewStore,
  isTrustedRequest: isTrustedAuthRequest,
  readBody: readJsonBody,
});
