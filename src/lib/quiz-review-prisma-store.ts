import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { issueCourseAward, lockAwardProgress } from "./course-award-prisma-store.ts";
import type { QuizAddress } from "./quiz-author-core.ts";
import { parseQuizQuestionSnapshot, type GradedQuizAnswer } from "./quiz-core.ts";
import type { QuizReviewStore } from "./quiz-review-core.ts";
import { ownClassMemberWhere } from "./team-scope.ts";

function quizWhere(organizationId: string, { courseId, lessonId }: QuizAddress): Prisma.QuizWhereInput {
  return { organizationId, lessonId, lesson: { type: "QUIZ", module: { courseId, organizationId } } };
}

const gradedAnswers = (value: Prisma.JsonValue | null) => (Array.isArray(value) ? value : []) as unknown as GradedQuizAnswer[];

/** Met `ownUserId` alleen pogingen uit de klassen van die gebruiker (team-scope.ts). */
export function createPrismaQuizReviewStore(db: PrismaClient, ownUserId?: string): QuizReviewStore {
  return {
    async list(organizationId, address) {
      const quiz = await db.quiz.findFirst({
        where: quizWhere(organizationId, address),
        select: {
          lesson: { select: { title: true } },
          questions: { orderBy: { position: "asc" }, select: { type: true, prompt: true, modelAnswer: true } },
          attempts: {
            where: { organizationId, pendingReview: true, membership: ownClassMemberWhere(ownUserId) },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: {
              id: true, createdAt: true, score: true, totalQuestions: true, answers: true, questions: true,
              membership: { select: { employeeName: true, user: { select: { name: true, email: true } } } },
            },
          },
        },
      });
      if (!quiz) return null;
      return {
        title: quiz.lesson.title,
        attempts: quiz.attempts.map((attempt) => {
          const answers = gradedAnswers(attempt.answers);
          // Issue #66: nakijken gebeurt op de vragen zoals de leerling ze zag; oude pogingen zonder kopie gebruiken de huidige.
          const questions = parseQuizQuestionSnapshot(attempt.questions) ?? quiz.questions;
          return {
            id: attempt.id,
            learnerName: attempt.membership.employeeName || attempt.membership.user.name || attempt.membership.user.email,
            submittedAt: attempt.createdAt,
            score: attempt.score,
            totalQuestions: attempt.totalQuestions,
            openAnswers: questions.flatMap((question, questionIndex) => {
              const answer = answers[questionIndex];
              return question.type === "OPEN" && answer && typeof answer.answer === "string" && answer.correct === null
                ? [{ questionIndex, prompt: question.prompt, modelAnswer: question.modelAnswer, answer: answer.answer }]
                : [];
            }),
          };
        }),
      };
    },

    async review(organizationId, reviewerId, address, attemptId, decisions) {
      return db.$transaction(async (transaction) => {
        const quiz = await transaction.quiz.findFirst({ where: quizWhere(organizationId, address), select: { id: true } });
        if (!quiz) return "missing";
        const attempt = await transaction.quizAttempt.findFirst({
          where: { id: attemptId, organizationId, quizId: quiz.id, membership: ownClassMemberWhere(ownUserId) },
          select: { membershipId: true, pendingReview: true },
        });
        if (!attempt) return "missing";
        if (!attempt.pendingReview) return "conflict";
        const award = await lockAwardProgress(transaction, organizationId, address.courseId, attempt.membershipId);
        // Re-read under the award lock so two teachers cannot both grade the same attempt.
        const locked = await transaction.$queryRaw<Array<{ answers: Prisma.JsonValue; pendingReview: boolean }>>`
          SELECT "answers", "pendingReview" FROM "QuizAttempt" WHERE "id" = ${attemptId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE
        `;
        if (!locked[0]?.pendingReview) return "conflict";
        const answers = gradedAnswers(locked[0].answers);
        const open = answers.flatMap((answer, index) => answer.correct === null ? [index] : []);
        const decided = Object.keys(decisions).map(Number);
        if (open.length !== decided.length || !open.every((index) => index in decisions)) return "invalid";
        const graded = answers.map((answer, index) => answer.correct === null ? { ...answer, correct: decisions[index]! } : answer);
        await transaction.quizAttempt.update({
          where: { id: attemptId },
          data: {
            answers: graded as unknown as Prisma.InputJsonValue,
            score: graded.filter((answer) => answer.correct === true).length,
            pendingReview: false,
            reviewedAt: new Date(),
            reviewedById: reviewerId,
          },
        });
        // The checked attempt may complete the course.
        await issueCourseAward(transaction, award);
        return "saved";
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    },
  };
}
