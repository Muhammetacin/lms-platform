import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";
import { isCourseId } from "./course-core.ts";
import { parseLessonTextContent } from "./lesson-core.ts";

export type TaskAddress = { courseId: string; lessonId: string };
export type TaskReview = { status: "APPROVED" | "REJECTED"; feedback: string | null };
export const TASK_TEXT_LIMIT = 10_000;
export const TASK_FEEDBACK_LIMIT = 2_000;
export function taskStatusLabel(status: "PENDING" | "REJECTED" | "APPROVED", language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    PENDING: t("Wacht op beoordeling", "Değerlendirme bekliyor"),
    REJECTED: t("Teruggestuurd", "İade edildi"),
    APPROVED: t("Goedgekeurd", "Onaylandı"),
  }[status];
}

export function validTaskAddress({ courseId, lessonId }: TaskAddress) {
  return isCourseId(courseId) && isCourseId(lessonId);
}

function bodyRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === "object" && body !== null && !Array.isArray(body) ? body as Record<string, unknown> : null;
}

function taskText(value: unknown, limit: number) {
  const parsed = parseLessonTextContent(value);
  return parsed.valid && parsed.value && [...parsed.value].length <= limit ? parsed.value : null;
}

export function parseTaskSubmission(body: unknown) {
  const input = bodyRecord(body);
  if (!input || Object.keys(input).length !== 2 || !isCourseId(input.requestId)) return null;
  const text = taskText(input.text, TASK_TEXT_LIMIT);
  return text ? { requestId: input.requestId, text } : null;
}

export function parseTaskReview(body: unknown): TaskReview | null {
  const input = bodyRecord(body);
  if (!input || Object.keys(input).length !== 2 || (input.status !== "APPROVED" && input.status !== "REJECTED")) return null;
  const feedback = input.feedback === "" || input.feedback === null ? null : taskText(input.feedback, TASK_FEEDBACK_LIMIT);
  if (feedback === null && (input.status === "REJECTED" || (input.feedback !== "" && input.feedback !== null))) return null;
  return { status: input.status, feedback };
}
