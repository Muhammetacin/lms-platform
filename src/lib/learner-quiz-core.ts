import { isCourseId } from "./course-core.ts";
import type { CrosswordLayout } from "./crossword-core.ts";
import type { QuizAddress } from "./quiz-author-core.ts";
import {
  MAX_QUIZ_OPEN_ANSWER_LENGTH,
  MAX_QUIZ_OPTIONS,
  MAX_EXAM_QUESTIONS,
  gradeQuizAnswers,
  quizScore,
  type AuthorQuizQuestion,
  type QuizAnswer,
  type QuizKind,
  type QuizQuestion,
  type QuizResult,
} from "./quiz-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";

/** Older clients send selections (one option index per question); answers also hold multiple choices and texts. */
export type QuizSubmission =
  | { submissionId: string; answers: QuizAnswer[] }
  | { submissionId: string; selections: number[] };

export function submissionAnswers(submission: QuizSubmission): QuizAnswer[] {
  return "answers" in submission ? submission.answers : submission.selections;
}
export type LearnerQuiz = {
  title: string;
  questions: QuizQuestion[];
  minimumScore?: number;
  latestResult: QuizResult | null;
  /** LMS-134: left out for a plain quiz. */
  kind?: Exclude<QuizKind, "QUIZ">;
  /** Left out when attempts are unlimited. */
  attempts?: { used: number; max: number };
  /** LMS-135: the grid of a crossword; it holds positions and lengths, never the words. */
  crossword?: CrosswordLayout;
};
export type QuizSubmissionResult =
  | { kind: "scored"; result: QuizResult }
  | { kind: "missing" | "invalid" | "conflict" | "limit" };
type LearnerIdentity = Pick<TenantContext, "organizationId" | "userId">;

export interface LearnerQuizStore {
  get(identity: LearnerIdentity, address: QuizAddress): Promise<LearnerQuiz | null>;
  submit(identity: LearnerIdentity, address: QuizAddress, submission: QuizSubmission): Promise<QuizSubmissionResult>;
}

export function validQuizAddress({ courseId, lessonId }: QuizAddress) {
  return isCourseId(courseId) && isCourseId(lessonId);
}

const isOption = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < MAX_QUIZ_OPTIONS;

function isAnswer(value: unknown): value is QuizAnswer {
  if (typeof value === "string") return [...value].length <= MAX_QUIZ_OPEN_ANSWER_LENGTH;
  if (Array.isArray(value)) return value.length >= 1 && value.length <= MAX_QUIZ_OPTIONS && value.every(isOption);
  return isOption(value);
}

/** Accepts { submissionId, answers } and, from older clients, { submissionId, selections }. */
export function parseQuizSubmission(value: unknown): QuizSubmission | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  const field = keys.includes("answers") ? "answers" : "selections";
  if (keys.length !== 2 || !keys.includes("submissionId") || !keys.includes(field)) return null;
  const { submissionId } = value as { submissionId: unknown };
  const answers = (value as Record<string, unknown>)[field];
  if (!isCourseId(submissionId) || !Array.isArray(answers) || answers.length < 1 || answers.length > MAX_EXAM_QUESTIONS) return null;
  if (field === "selections" ? !answers.every(isOption) : !answers.every(isAnswer)) return null;
  return field === "selections"
    ? { submissionId, selections: answers as number[] }
    : { submissionId, answers: answers as QuizAnswer[] };
}

export function scoreQuiz(questions: AuthorQuizQuestion[], answers: QuizAnswer[]): QuizResult | null {
  const graded = gradeQuizAnswers(questions, answers);
  if (!graded) return null;
  return {
    score: quizScore(graded),
    totalQuestions: questions.length,
    ...(graded.some((item) => item.correct === null) ? { pendingReview: true } : {}),
  };
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function createLearnerQuizHandler(dependencies: {
  requireTenantContext(): Promise<TenantContext>;
  getStore(): Promise<LearnerQuizStore>;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
}) {
  return async function POST(request: Request, address: QuizAddress) {
    if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
    try {
      const tenant = await dependencies.requireTenantContext();
      if (tenant.role !== "MEMBER") return json({ error: "forbidden" }, 403);
      if (!validQuizAddress(address)) return json({ error: "quiz_not_found" }, 404);
      const submission = parseQuizSubmission(await dependencies.readBody(request));
      if (!submission) return json({ error: "invalid_quiz_submission" }, 400);
      const result = await (await dependencies.getStore()).submit(tenant, address, submission);
      if (result.kind === "scored") return json({ result: result.result });
      if (result.kind === "missing") return json({ error: "quiz_not_found" }, 404);
      if (result.kind === "conflict") return json({ error: "quiz_submission_conflict" }, 409);
      if (result.kind === "limit") return json({ error: "quiz_attempt_limit_reached" }, 409);
      return json({ error: "invalid_quiz_submission" }, 400);
    } catch (error) {
      if (error instanceof TenantContextError) return json({ error: error.code }, error.status);
      console.error("Learner quiz submission could not be completed.");
      return json({ error: "quiz_unavailable" }, 503);
    }
  };
}
