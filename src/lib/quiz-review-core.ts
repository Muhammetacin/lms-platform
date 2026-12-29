import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import { isCourseId } from "./course-core.ts";
import type { QuizAddress } from "./quiz-author-core.ts";
import { MAX_EXAM_QUESTIONS } from "./quiz-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/** LMS-133: teachers check the open answers of quiz attempts. */

export type OpenAnswerForReview = { questionIndex: number; prompt: string; modelAnswer: string | null; answer: string };
export type QuizAttemptForReview = {
  id: string;
  learnerName: string;
  submittedAt: Date;
  /** Points from automatically graded questions. */
  score: number;
  totalQuestions: number;
  openAnswers: OpenAnswerForReview[];
};
export type QuizReviewView = { title: string; attempts: QuizAttemptForReview[] };

/** One decision per open question of the attempt, keyed by its question index. */
export type QuizReviewDecisions = Record<number, boolean>;

export type QuizReviewResult = "saved" | "missing" | "conflict" | "invalid";

export interface QuizReviewStore {
  list(organizationId: string, address: QuizAddress): Promise<QuizReviewView | null>;
  review(organizationId: string, reviewerId: string, address: QuizAddress, attemptId: string, decisions: QuizReviewDecisions): Promise<QuizReviewResult>;
}

export function parseQuizReview(value: unknown): QuizReviewDecisions | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== "decisions") return null;
  const decisions = (value as { decisions: unknown }).decisions;
  if (!Array.isArray(decisions) || decisions.length < 1 || decisions.length > MAX_EXAM_QUESTIONS) return null;
  const result: QuizReviewDecisions = {};
  for (const decision of decisions) {
    if (typeof decision !== "object" || decision === null || Array.isArray(decision)) return null;
    const { questionIndex, correct } = decision as Record<string, unknown>;
    if (Object.keys(decision).length !== 2 || typeof correct !== "boolean") return null;
    if (typeof questionIndex !== "number" || !Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= MAX_EXAM_QUESTIONS) return null;
    if (questionIndex in result) return null;
    result[questionIndex] = correct;
  }
  return result;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const reviewStatus: Record<Exclude<QuizReviewResult, "saved">, number> = { missing: 404, conflict: 409, invalid: 400 };

export function createQuizReviewHandler(dependencies: {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  getStore(tenant: TenantContext): Promise<QuizReviewStore>;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
}) {
  return async function POST(request: Request, address: QuizAddress, attemptId: string) {
    if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
      if (!isCourseId(address.courseId) || !isCourseId(address.lessonId) || !isCourseId(attemptId)) {
        return json({ error: "quiz_attempt_not_found" }, 404);
      }
      const decisions = parseQuizReview(await dependencies.readBody(request));
      if (!decisions) return json({ error: "invalid_quiz_review" }, 400);
      const result = await (await dependencies.getStore(tenant)).review(tenant.organizationId, tenant.userId, address, attemptId, decisions);
      if (result === "saved") return json({ success: true });
      return json({ error: result === "missing" ? "quiz_attempt_not_found" : result === "conflict" ? "quiz_attempt_already_reviewed" : "invalid_quiz_review" }, reviewStatus[result]);
    } catch (error) {
      if (error instanceof AuthorizationError || error instanceof TenantContextError) return json({ error: error.code }, error.status);
      logFailure("Quiz review could not be saved.", error);
      return json({ error: "quiz_unavailable" }, 503);
    }
  };
}
