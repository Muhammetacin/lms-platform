import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { accessibleCourseWhere, activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";
import { scoreQuiz, validQuizAddress, type LearnerQuizStore } from "./learner-quiz-core.ts";
import { sameQuizSelections } from "./quiz-core.ts";
import type { QuizAddress } from "./quiz-author-core.ts";

import { issueCourseAward, lockAwardProgress } from "./course-award-prisma-store.ts";
import { qualifyingQuizAttempt } from "./quiz-passing-sql.ts";

async function quizPassed(transaction: Prisma.TransactionClient, organizationId: string, quizId: string, membershipId: string) {
  const [row] = await transaction.$queryRaw<{ passed: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "QuizAttempt" attempt JOIN "Quiz" quiz ON quiz.id = attempt."quizId"
      WHERE attempt."organizationId" = ${organizationId}::uuid AND quiz.id = ${quizId}::uuid
        AND attempt."membershipId" = ${membershipId}::uuid AND ${qualifyingQuizAttempt}
    ) AS passed
  `;
  return row!.passed;
}

function availableQuiz(identity: LearnerIdentity, address: QuizAddress): Prisma.QuizWhereInput {
  return {
    organizationId: identity.organizationId,
    lessonId: address.lessonId,
    questions: { some: {} },
    lesson: {
      type: "QUIZ",
      module: { course: { id: address.courseId, AND: accessibleCourseWhere(identity) } },
    },
  };
}

export function createPrismaLearnerQuizStore(db: PrismaClient): LearnerQuizStore {
  return {
    async get(identity, address) {
      if (!validQuizAddress(address)) return null;
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const quiz = await transaction.quiz.findFirst({
          where: availableQuiz(identity, address),
          select: {
            id: true,
            minimumScore: true,
            lesson: { select: { title: true } },
            questions: { orderBy: { position: "asc" }, select: { prompt: true, options: true } },
            attempts: {
              where: { organizationId: identity.organizationId, membershipId: member.id },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 1,
              select: { score: true, totalQuestions: true },
            },
          },
        });
        if (!quiz) return null;
        const latest = quiz.attempts[0] ?? null;
        return {
          title: quiz.lesson.title,
          questions: quiz.questions,
          ...(quiz.minimumScore === null ? {} : { minimumScore: quiz.minimumScore }),
          latestResult: latest && quiz.minimumScore !== null
            ? { ...latest, passed: await quizPassed(transaction, identity.organizationId, quiz.id, member.id) }
            : latest,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },
    async submit(identity, address, submission) {
      if (!validQuizAddress(address)) return { kind: "missing" };
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return { kind: "missing" };
        const award = await lockAwardProgress(transaction, identity.organizationId, address.courseId, member.id);
        const quiz = await transaction.quiz.findFirst({
          where: availableQuiz(identity, address),
          select: {
            id: true,
            minimumScore: true,
            questions: {
              orderBy: { position: "asc" },
              select: { prompt: true, options: true, correctIndex: true },
            },
          },
        });
        if (!quiz) return { kind: "missing" };
        const result = scoreQuiz(quiz.questions, submission.selections);
        if (!result) return { kind: "invalid" };

        const identityKey = { quizId: quiz.id, membershipId: member.id, submissionId: submission.submissionId };
        await transaction.quizAttempt.createMany({
          data: { ...identityKey, organizationId: identity.organizationId, selections: submission.selections, ...result },
          skipDuplicates: true,
        });
        // READ COMMITTED makes a concurrent submission with the same key visible after the insert settles.
        const saved = await transaction.quizAttempt.findUniqueOrThrow({
          where: { quizId_membershipId_submissionId: identityKey, organizationId: identity.organizationId },
          select: { score: true, totalQuestions: true, selections: true },
        });
        if (!sameQuizSelections(saved.selections, submission.selections)) return { kind: "conflict" };
        await issueCourseAward(transaction, award);
        return {
          kind: "scored",
          result: {
            score: saved.score,
            totalQuestions: saved.totalQuestions,
            ...(quiz.minimumScore === null ? {} : {
              passed: await quizPassed(transaction, identity.organizationId, quiz.id, member.id),
            }),
          },
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    },
  };
}
