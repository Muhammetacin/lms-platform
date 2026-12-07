import type { PrismaClient } from "../generated/prisma/client.ts";
import type { AiQuizSourceContent, AiQuizSourceSummary, AiQuizStore } from "./ai-quiz-core.ts";

const sourceTypes = ["TEXT", "PDF"] as const;

export function createPrismaAiQuizStore(db: PrismaClient): AiQuizStore {
  return {
    async target(organizationId, { courseId, lessonId }) {
      const lesson = await db.lesson.findFirst({
        where: { id: lessonId, organizationId, type: "QUIZ", module: { courseId, organizationId } },
        select: { module: { select: { course: { select: { status: true } } } } },
      });
      return lesson ? { editable: lesson.module.course.status === "DRAFT" } : null;
    },

    async listSources(organizationId, courseId) {
      const lessons = await db.lesson.findMany({
        where: { organizationId, type: { in: [...sourceTypes] }, module: { courseId, organizationId } },
        orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
        select: {
          id: true,
          title: true,
          type: true,
          textContent: true,
          module: { select: { title: true } },
          upload: { select: { mediaType: true } },
        },
      });
      return lessons.map((lesson): AiQuizSourceSummary => ({
        id: lesson.id,
        title: lesson.title,
        moduleTitle: lesson.module.title,
        kind: lesson.type === "TEXT" && lesson.textContent?.trim() ? "text"
          : lesson.type === "PDF" && lesson.upload?.mediaType === "application/pdf" ? "pdf"
            : "unsupported",
      }));
    },

    async loadSources(organizationId, courseId, lessonIds) {
      const lessons = await db.lesson.findMany({
        where: { id: { in: lessonIds }, organizationId, type: { in: [...sourceTypes] }, module: { courseId, organizationId } },
        select: {
          id: true,
          title: true,
          type: true,
          textContent: true,
          upload: { select: { mediaType: true, bytes: true } },
        },
      });
      const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
      return lessonIds.flatMap((id): AiQuizSourceContent[] => {
        const lesson = byId.get(id);
        if (!lesson) return [];
        const text = lesson.textContent?.trim();
        if (lesson.type === "TEXT" && text) return [{ id, title: lesson.title, kind: "text", text }];
        if (lesson.type === "PDF" && lesson.upload?.mediaType === "application/pdf") {
          return [{ id, title: lesson.title, kind: "pdf", bytes: lesson.upload.bytes }];
        }
        return [];
      });
    },

    async markApplied(organizationId, generationId, userId) {
      const updated = await db.aiGeneration.updateMany({
        where: { id: generationId, organizationId, userId, kind: "QUIZ", status: { in: ["DRAFT", "APPLIED"] } },
        data: { status: "APPLIED" },
      });
      return updated.count === 1;
    },
  };
}
