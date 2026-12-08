import type { PrismaClient } from "../generated/prisma/client.ts";
import type { AiTaskStore } from "./ai-task-core.ts";
import { listAiSources, loadAiSources } from "./ai-quiz-prisma-store.ts";
import { lockCourseStructure } from "./course-structure-lock.ts";
import { markCourseAiContent } from "./course-ai-approval-prisma-store.ts";

export function createPrismaAiTaskStore(db: PrismaClient): AiTaskStore {
  return {
    async getForAuthoring(organizationId, { courseId, lessonId }) {
      const lesson = await db.lesson.findFirst({
        where: { id: lessonId, organizationId, type: "TASK", module: { courseId, organizationId } },
        select: {
          title: true,
          textContent: true,
          taskCriteria: true,
          module: { select: { course: { select: { status: true } } } },
        },
      });
      if (!lesson) return null;
      return {
        title: lesson.title,
        instructions: lesson.textContent ?? "",
        criteria: lesson.taskCriteria,
        editable: lesson.module.course.status === "DRAFT",
      };
    },

    listSources: (organizationId, courseId) => listAiSources(db, organizationId, courseId),
    loadSources: (organizationId, courseId, lessonIds) => loadAiSources(db, organizationId, courseId, lessonIds),

    async save(organizationId, userId, { courseId, lessonId }, task, generationId) {
      return db.$transaction(async (transaction) => {
        const course = await lockCourseStructure(transaction, organizationId, courseId);
        if (!course) return "task_not_found";
        const lesson = await transaction.lesson.findFirst({
          where: { id: lessonId, organizationId, type: "TASK", module: { courseId, organizationId } },
          select: { id: true },
        });
        if (!lesson) return "task_not_found";
        if (course.status !== "DRAFT") return "published_course_structure_locked";
        if (generationId) {
          const applied = await transaction.aiGeneration.updateMany({
            where: { id: generationId, organizationId, userId, kind: "TASK", status: { in: ["DRAFT", "APPLIED"] } },
            data: { status: "APPLIED" },
          });
          if (applied.count !== 1) return "ai_generation_not_found";
          await markCourseAiContent(transaction, organizationId, courseId);
        }
        await transaction.lesson.update({
          where: { id: lesson.id },
          data: { textContent: task.instructions, contentUrl: null, taskCriteria: task.criteria },
        });
        return "saved";
      });
    },
  };
}
