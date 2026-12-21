import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { accessibleCourseWhere, activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";
import { answerReview, revealsCorrectAnswers, submissionAnswers, validQuizAddress, type LearnerQuizStore } from "./learner-quiz-core.ts";
import { authorQuizQuestion, gradeQuizAnswers, parseQuizQuestionSnapshot, quizQuestionSnapshot, quizScore } from "./quiz-core.ts";
import { layoutCrossword } from "./crossword-core.ts";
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
            kind: true,
            maxAttempts: true,
            lesson: { select: { title: true } },
            // modelAnswer holds a crossword word: only used for the grid, never sent to the learner.
            // correctIndex/correctIndexes only feed the answer review, and only once no attempt is left (REGELS 5.4).
            questions: { orderBy: { position: "asc" }, select: { type: true, prompt: true, options: true, modelAnswer: true, correctIndex: true, correctIndexes: true } },
            attempts: {
              where: { organizationId: identity.organizationId, membershipId: member.id },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 1,
              select: { score: true, totalQuestions: true, pendingReview: true, answers: true, questions: true },
            },
          },
        });
        if (!quiz) return null;
        const attempt = quiz.attempts[0] ?? null;
        const used = quiz.maxAttempts === null ? 0 : await transaction.quizAttempt.count({
          where: { organizationId: identity.organizationId, quizId: quiz.id, membershipId: member.id },
        });
        const review = attempt && quiz.kind !== "CROSSWORD"
          ? answerReview(parseQuizQuestionSnapshot(attempt.questions) ?? quizQuestionSnapshot(quiz.questions), attempt.answers, revealsCorrectAnswers(quiz.maxAttempts, used))
          : undefined;
        const latest = attempt && {
          score: attempt.score,
          totalQuestions: attempt.totalQuestions,
          ...(attempt.pendingReview ? { pendingReview: true } : {}),
        };
        return {
          title: quiz.lesson.title,
          questions: quiz.questions.map(({ type, prompt, options }) => type === "SINGLE" ? { prompt, options } : { type, prompt, options }),
          ...(quiz.kind === "CROSSWORD" ? { crossword: layoutCrossword(quiz.questions.map(({ modelAnswer }) => modelAnswer ?? "")) } : {}),
          ...(quiz.minimumScore === null ? {} : { minimumScore: quiz.minimumScore }),
          ...(quiz.kind === "QUIZ" ? {} : { kind: quiz.kind }),
          ...(quiz.maxAttempts === null ? {} : { attempts: { used, max: quiz.maxAttempts } }),
          ...(review ? { review } : {}),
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
            maxAttempts: true,
            questions: {
              orderBy: { position: "asc" },
              select: { type: true, prompt: true, options: true, correctIndex: true, correctIndexes: true, modelAnswer: true },
            },
          },
        });
        if (!quiz) return { kind: "missing" };
        const graded = gradeQuizAnswers(quiz.questions.map(authorQuizQuestion), submissionAnswers(submission));
        if (!graded) return { kind: "invalid" };
        const pendingReview = graded.some((item) => item.correct === null);
        const result = { score: quizScore(graded), totalQuestions: quiz.questions.length };

        const identityKey = { quizId: quiz.id, membershipId: member.id, submissionId: submission.submissionId };
        if (quiz.maxAttempts !== null) {
          // LMS-134: serialise this learner's submissions so two tabs cannot both use the last attempt.
          await transaction.$queryRaw`
            SELECT id FROM "OrganizationMembership" WHERE id = ${member.id}::uuid AND "organizationId" = ${identity.organizationId}::uuid
            FOR NO KEY UPDATE
          `;
          const repeat = await transaction.quizAttempt.findUnique({
            where: { quizId_membershipId_submissionId: identityKey, organizationId: identity.organizationId },
            select: { id: true },
          });
          const used = await transaction.quizAttempt.count({
            where: { organizationId: identity.organizationId, quizId: quiz.id, membershipId: member.id },
          });
          if (!repeat && used >= quiz.maxAttempts) return { kind: "limit" };
        }
        await transaction.quizAttempt.createMany({
          data: {
            ...identityKey,
            organizationId: identity.organizationId,
            // Kept for reports and older readers: the option index, or -1 for multiple-choice and open answers.
            selections: graded.map((item) => typeof item.answer === "number" ? item.answer : -1),
            answers: graded as unknown as Prisma.InputJsonValue,
            // Issue #66: de vragen zoals de leerling ze zag, zodat de poging blijft kloppen na een wijziging.
            questions: quizQuestionSnapshot(quiz.questions) as unknown as Prisma.InputJsonValue,
            pendingReview,
            ...result,
          },
          skipDuplicates: true,
        });
        // READ COMMITTED makes a concurrent submission with the same key visible after the insert settles.
        const saved = await transaction.quizAttempt.findUniqueOrThrow({
          where: { quizId_membershipId_submissionId: identityKey, organizationId: identity.organizationId },
          select: { score: true, totalQuestions: true, answers: true, pendingReview: true },
        });
        const sameAnswers = JSON.stringify(((saved.answers ?? []) as Array<{ answer: unknown }>).map((item) => item.answer)) ===
          JSON.stringify(graded.map((item) => item.answer));
        if (!sameAnswers) return { kind: "conflict" };
        await issueCourseAward(transaction, award);
        const usedAfter = quiz.maxAttempts === null ? 0 : await transaction.quizAttempt.count({
          where: { organizationId: identity.organizationId, quizId: quiz.id, membershipId: member.id },
        });
        const review = answerReview(quizQuestionSnapshot(quiz.questions), saved.answers, revealsCorrectAnswers(quiz.maxAttempts, usedAfter));
        return {
          kind: "scored",
          ...(review ? { review } : {}),
          result: {
            score: saved.score,
            totalQuestions: saved.totalQuestions,
            ...(saved.pendingReview ? { pendingReview: true } : {}),
            ...(quiz.minimumScore === null ? {} : {
              passed: await quizPassed(transaction, identity.organizationId, quiz.id, member.id),
            }),
          },
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    },
  };
}
