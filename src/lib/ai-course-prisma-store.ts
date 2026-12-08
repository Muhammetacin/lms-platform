import type { PrismaClient } from "../generated/prisma/client.ts";
import { storedAiCourse, type AiCourseStore } from "./ai-course-core.ts";

export function createPrismaAiCourseStore(db: PrismaClient): AiCourseStore {
  return {
    async createFromGeneration(organizationId, userId, generationId) {
      return db.$transaction(async (transaction) => {
        // Claiming the draft first makes a double click create only one course.
        const claimed = await transaction.aiGeneration.updateMany({
          where: { id: generationId, organizationId, userId, kind: "COURSE", status: "DRAFT" },
          data: { status: "APPLIED" },
        });
        if (claimed.count !== 1) return { kind: "not_found" as const };
        const generation = await transaction.aiGeneration.findUniqueOrThrow({
          where: { id: generationId },
          select: { output: true },
        });
        const outline = storedAiCourse(generation.output);
        if (!outline) throw new Error("Stored AI course outline is invalid.");

        const course = await transaction.course.create({
          data: { organizationId, title: outline.title, description: outline.description, status: "DRAFT", aiContent: true },
          select: { id: true },
        });
        for (const [moduleIndex, courseModule] of outline.modules.entries()) {
          const created = await transaction.courseModule.create({
            data: {
              organizationId,
              courseId: course.id,
              title: courseModule.title,
              description: courseModule.description,
              position: moduleIndex + 1,
            },
            select: { id: true },
          });
          await transaction.lesson.createMany({
            data: courseModule.lessons.map((lesson, lessonIndex) => ({
              organizationId,
              moduleId: created.id,
              title: lesson.title,
              type: "TEXT" as const,
              position: lessonIndex + 1,
              textContent: lesson.text,
            })),
          });
        }
        return { kind: "created" as const, courseId: course.id };
      });
    },
  };
}
