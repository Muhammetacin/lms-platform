import type { PrismaClient, Prisma } from "../generated/prisma/client.ts";
import { lockCourseStructure } from "./course-structure-lock.ts";
import type { QuizAddress, QuizAuthorStore } from "./quiz-author-core.ts";
import { authorQuizQuestion, quizQuestionRow, validQuizSettings } from "./quiz-core.ts";

function lessonWhere(organizationId: string, { courseId, lessonId }: QuizAddress): Prisma.LessonWhereInput {
  return { id: lessonId, organizationId, type: "QUIZ", module: { courseId, organizationId } };
}

export function createPrismaQuizAuthorStore(db: PrismaClient): QuizAuthorStore {
  return {
    async get(organizationId, address) {
      const lesson = await db.lesson.findFirst({
        where: lessonWhere(organizationId, address),
        select: {
          title: true,
          module: { select: { course: { select: { status: true, title: true } } } },
          quiz: {
            select: {
              minimumScore: true,
              kind: true,
              maxAttempts: true,
              questions: {
                orderBy: { position: "asc" },
                select: { type: true, prompt: true, options: true, correctIndex: true, correctIndexes: true, modelAnswer: true },
              },
            },
          },
        },
      });
      return lesson ? {
        title: lesson.title,
        courseTitle: lesson.module.course.title,
        editable: lesson.module.course.status === "DRAFT",
        ...(lesson.quiz?.minimumScore != null ? { minimumScore: lesson.quiz.minimumScore } : {}),
        questions: (lesson.quiz?.questions ?? []).map(authorQuizQuestion),
        ...(lesson.quiz ? { settings: { kind: lesson.quiz.kind, maxAttempts: lesson.quiz.maxAttempts } } : {}),
      } : null;
    },
    replace(organizationId, address, questions, minimumScore, settings) {
      return db.$transaction(async (transaction) => {
        const course = await lockCourseStructure(transaction, organizationId, address.courseId);
        if (!course) return "missing";
        const lesson = await transaction.lesson.findFirst({
          where: lessonWhere(organizationId, address),
          select: { id: true },
        });
        if (!lesson) return "missing";
        if (course.status === "PUBLISHED") return "locked";
        const stored = await transaction.quiz.findUnique({
          where: { lessonId_organizationId: { lessonId: lesson.id, organizationId } },
          select: { minimumScore: true, kind: true, maxAttempts: true },
        });
        const finalSettings = settings ?? (stored ? { kind: stored.kind, maxAttempts: stored.maxAttempts } : { kind: "QUIZ" as const, maxAttempts: null });
        const finalMinimum = minimumScore === undefined ? stored?.minimumScore ?? null : minimumScore;
        if (!validQuizSettings(finalSettings, finalMinimum, questions)) return "invalid";
        const quiz = await transaction.quiz.upsert({
          where: { lessonId_organizationId: { lessonId: lesson.id, organizationId } },
          create: { organizationId, lessonId: lesson.id, minimumScore: finalMinimum, ...finalSettings },
          update: { minimumScore: finalMinimum, ...finalSettings },
          select: { id: true },
        });
        await transaction.quizQuestion.deleteMany({ where: { organizationId, quizId: quiz.id } });
        await transaction.quizQuestion.createMany({
          data: questions.map((question, index) => ({
            ...quizQuestionRow(question), position: index + 1, organizationId, quizId: quiz.id,
          })),
        });
        return "saved";
      });
    },
  };
}
