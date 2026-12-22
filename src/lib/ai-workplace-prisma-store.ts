import type { PrismaClient } from "../generated/prisma/client.ts";
import type { AiWorkplaceCourse } from "./ai-workplace-core.ts";

/** Draft courses of the school with the lessons the AI can read (text, pdf) and the lessons it can fill (quiz, task). */
export async function listAiWorkplaceCourses(db: PrismaClient, organizationId: string): Promise<AiWorkplaceCourse[]> {
  const courses = await db.course.findMany({
    where: { organizationId, status: "DRAFT" },
    orderBy: [{ title: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          title: true,
          lessons: {
            where: { type: { in: ["TEXT", "PDF", "QUIZ", "TASK"] } },
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              type: true,
              textContent: true,
              upload: { select: { mediaType: true } },
              quiz: { select: { _count: { select: { questions: true } } } },
            },
          },
        },
      },
    },
  });
  return courses.map((course) => ({
    id: course.id,
    title: course.title,
    lessons: course.modules.flatMap((courseModule) => courseModule.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      moduleTitle: courseModule.title,
      type: lesson.type === "QUIZ" || lesson.type === "TASK" ? lesson.type : "SOURCE" as const,
      source: lesson.type === "TEXT" ? (lesson.textContent?.trim() ? "text" as const : "unsupported" as const)
        : lesson.type === "PDF" ? (lesson.upload?.mediaType === "application/pdf" ? "pdf" as const : "unsupported" as const)
          : null,
      filled: lesson.type === "QUIZ" ? (lesson.quiz?._count.questions ?? 0) > 0
        : lesson.type === "TASK" ? Boolean(lesson.textContent?.trim()) : false,
    }))),
  }));
}
