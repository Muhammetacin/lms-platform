import type { LessonType } from "../generated/prisma/enums.ts";
import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

/**
 * Kademe 2.0 (v1.4.11, #210): de weg door een cursus. Elke les heeft een eigen adres: een quiz en een opdracht
 * hun bestaande scherm, elke andere les het lesscherm /learn/courses/[cursus]/lessons/[les].
 */
export type PathLesson = { id: string; title: string; type: LessonType };
export type PathModule = { id: string; title: string; lessons: PathLesson[] };
export type LessonState = "done" | "now" | "waiting" | "todo";

export function lessonHref(courseId: string, lesson: Pick<PathLesson, "id" | "type">) {
  const course = `/learn/courses/${encodeURIComponent(courseId)}`;
  if (lesson.type === "QUIZ") return `${course}/quizzes/${encodeURIComponent(lesson.id)}`;
  if (lesson.type === "TASK") return `${course}/tasks/${encodeURIComponent(lesson.id)}`;
  return `${course}/lessons/${encodeURIComponent(lesson.id)}`;
}

export function flattenLessons(modules: PathModule[]) {
  return modules.flatMap((module) => module.lessons.map((lesson) => ({ ...lesson, moduleId: module.id, moduleTitle: module.title })));
}

/** De eerste les die nog niet af is (de "volgende les"); null als alles af is. */
export function nextLessonId(modules: PathModule[], completed: ReadonlySet<string>) {
  return flattenLessons(modules).find(({ id }) => !completed.has(id))?.id ?? null;
}

/** Plaats van een les in de cursus ("Les 4 van 6") met de vorige en volgende les. */
export function lessonPosition(modules: PathModule[], lessonId: string) {
  const lessons = flattenLessons(modules);
  const index = lessons.findIndex(({ id }) => id === lessonId);
  if (index < 0) return null;
  return {
    lesson: lessons[index]!,
    number: index + 1,
    total: lessons.length,
    previous: lessons[index - 1] ?? null,
    next: lessons[index + 1] ?? null,
  };
}

export function lessonState(lessonId: string, progress: { completed: ReadonlySet<string>; waiting: ReadonlySet<string>; next: string | null }): LessonState {
  if (progress.completed.has(lessonId)) return "done";
  if (progress.waiting.has(lessonId)) return "waiting";
  return lessonId === progress.next ? "now" : "todo";
}

export const lessonIcons = {
  TEXT: "text", VIDEO: "video", PDF: "file", IMAGE: "image", LINK: "link", QUIZ: "quiz", TASK: "pencil",
} as const satisfies Record<LessonType, string>;

export function lessonTypeLabel(type: LessonType, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    TEXT: t("Tekst", "Metin"), VIDEO: t("Video", "Video"), PDF: t("Document", "Belge"), IMAGE: t("Afbeelding", "Görsel"),
    LINK: t("Link", "Bağlantı"), QUIZ: t("Quiz", "Test"), TASK: t("Opdracht", "Ödev"),
  }[type];
}

/** XP volgens docs/REGELS.md 6: les 10, opdracht 20; een quiz geeft 2 XP per goed antwoord (geen vast getal). */
export function lessonXp(type: LessonType) {
  if (type === "QUIZ") return undefined;
  return type === "TASK" ? 20 : 10;
}
