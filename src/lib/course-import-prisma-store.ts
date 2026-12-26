import type { PrismaClient } from "../generated/prisma/client.ts";
import type { CourseImportStore } from "./course-import-core.ts";
import { quizQuestionRow } from "./quiz-core.ts";

export function createPrismaCourseImportStore(db: PrismaClient): CourseImportStore {
  return {
    async create(organizationId, input) {
      // Everything or nothing: a failure never leaves half a course behind.
      return db.$transaction(async (transaction) => {
        const course = await transaction.course.create({
          data: {
            organizationId,
            title: input.title,
            description: input.description,
            status: "DRAFT",
            awardKind: input.award,
            aiContent: input.aiContent,
          },
          select: { id: true },
        });
        const modules = input.modules.map((courseModule, index) => ({ id: crypto.randomUUID(), position: index + 1, courseModule }));
        await transaction.courseModule.createMany({
          data: modules.map(({ id, position, courseModule }) => ({
            id, organizationId, courseId: course.id, position, title: courseModule.title, description: courseModule.description,
          })),
        });
        const lessons = modules.flatMap(({ id: moduleId, courseModule }) =>
          courseModule.lessons.map((lesson, index) => ({ id: crypto.randomUUID(), moduleId, position: index + 1, lesson })));
        await transaction.lesson.createMany({
          data: lessons.map(({ id, moduleId, position, lesson }) => ({
            id, organizationId, moduleId, position, title: lesson.title, type: lesson.type,
            textContent: "text" in lesson ? lesson.text : null,
            contentUrl: "url" in lesson ? lesson.url : null,
            taskCriteria: lesson.type === "TASK" ? lesson.criteria : [],
          })),
        });
        const quizzes = lessons.flatMap(({ id: lessonId, lesson }) =>
          lesson.type === "QUIZ" ? [{ id: crypto.randomUUID(), lessonId, quiz: lesson.quiz }] : []);
        await transaction.quiz.createMany({
          data: quizzes.map(({ id, lessonId, quiz }) => ({
            id, organizationId, lessonId, minimumScore: quiz.minimumScore, kind: quiz.settings.kind, maxAttempts: quiz.settings.maxAttempts,
          })),
        });
        await transaction.quizQuestion.createMany({
          data: quizzes.flatMap(({ id: quizId, quiz }) =>
            quiz.questions.map((question, index) => ({ organizationId, quizId, position: index + 1, ...quizQuestionRow(question) }))),
        });
        return course.id;
      });
    },
  };
}
