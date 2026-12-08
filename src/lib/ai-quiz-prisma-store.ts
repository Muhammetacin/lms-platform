import type { PrismaClient } from "../generated/prisma/client.ts";
import { markCourseAiContent } from "./course-ai-approval-prisma-store.ts";
import type { AiQuizSourceContent, AiQuizSourceSummary, AiQuizStore } from "./ai-quiz-core.ts";

const sourceTypes = ["TEXT", "PDF"] as const;

export async function listAiSources(db: PrismaClient, organizationId: string, courseId: string): Promise<AiQuizSourceSummary[]> {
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
}

/** Only TEXT and PDF lessons of this course and school are returned, in the requested order. */
export async function loadAiSources(
  db: PrismaClient,
  organizationId: string,
  courseId: string,
  lessonIds: string[],
): Promise<AiQuizSourceContent[]> {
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
}

export function createPrismaAiQuizStore(db: PrismaClient): AiQuizStore {
  return {
    async target(organizationId, { courseId, lessonId }) {
      const lesson = await db.lesson.findFirst({
        where: { id: lessonId, organizationId, type: "QUIZ", module: { courseId, organizationId } },
        select: { module: { select: { course: { select: { status: true } } } } },
      });
      return lesson ? { editable: lesson.module.course.status === "DRAFT" } : null;
    },

    listSources: (organizationId, courseId) => listAiSources(db, organizationId, courseId),
    loadSources: (organizationId, courseId, lessonIds) => loadAiSources(db, organizationId, courseId, lessonIds),

    async markApplied(organizationId, generationId, userId) {
      return db.$transaction(async (transaction) => {
        const updated = await transaction.aiGeneration.updateMany({
          where: { id: generationId, organizationId, userId, kind: "QUIZ", status: { in: ["DRAFT", "APPLIED"] } },
          data: { status: "APPLIED" },
        });
        if (updated.count !== 1) return false;
        const generation = await transaction.aiGeneration.findUniqueOrThrow({ where: { id: generationId }, select: { request: true } });
        const request = generation.request as { quizLessonId?: unknown } | null;
        const lessonId = typeof request?.quizLessonId === "string" ? request.quizLessonId : null;
        const lesson = lessonId
          ? await transaction.lesson.findFirst({ where: { id: lessonId, organizationId }, select: { module: { select: { courseId: true } } } })
          : null;
        if (lesson) await markCourseAiContent(transaction, organizationId, lesson.module.courseId);
        return true;
      });
    },
  };
}
