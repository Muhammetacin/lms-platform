import type { AiProposalKind, AiProposalSummary } from "./ai-proposals-core.ts";
import { aiQuizSourceLimit, type AiQuizSourceSummary } from "./ai-quiz-core.ts";

/**
 * v1.6.1 AI-werkplek: one place to make every AI proposal. The workplace only collects choices; the proposal is
 * made by the existing quiz, task and course endpoints and reviewed in the normal builder ("dezelfde onderdelen als
 * de handmatige bouwers", mockup 22-12-2026).
 */

export type AiWorkplaceKind = AiProposalKind;

export const aiWorkplaceKinds: AiWorkplaceKind[] = ["QUIZ", "TASK", "TEST", "CROSSWORD", "COURSE"];

export type AiWorkplaceLesson = {
  id: string;
  title: string;
  moduleTitle: string;
  type: "QUIZ" | "TASK" | "SOURCE";
  /** For a source lesson: whether the AI can read it. */
  source: AiQuizSourceSummary["kind"] | null;
  /** A quiz or task lesson that already has questions or instructions. */
  filled: boolean;
};

export type AiWorkplaceCourse = { id: string; title: string; lessons: AiWorkplaceLesson[] };

/** Which lesson type receives the proposal. A course outline makes a new course instead. */
export function aiTargetType(kind: AiWorkplaceKind): "QUIZ" | "TASK" | null {
  if (kind === "COURSE") return null;
  return kind === "TASK" ? "TASK" : "QUIZ";
}

export function aiWorkplaceSourceLimit(kind: AiWorkplaceKind) {
  if (kind === "TEST" || kind === "EXAM") return aiQuizSourceLimit("TEST");
  return aiQuizSourceLimit("QUIZ");
}

/** Only draft courses can take new content; they need a lesson to read and a lesson to fill. */
export function aiWorkplaceCoursesFor(kind: AiWorkplaceKind, courses: AiWorkplaceCourse[]) {
  const target = aiTargetType(kind);
  if (!target) return [];
  return courses.filter((course) => course.lessons.some((lesson) => lesson.type === target)
    && course.lessons.some((lesson) => lesson.type === "SOURCE" && lesson.source !== "unsupported"));
}

export function aiProposalEndpoint(kind: AiWorkplaceKind, courseId: string, lessonId: string) {
  return kind === "TASK"
    ? `/api/organizations/courses/${courseId}/tasks/${lessonId}/ai`
    : `/api/organizations/courses/${courseId}/quizzes/${lessonId}/ai`;
}

/** Where a proposal is reviewed: the normal builder of its lesson, or the new-course page for an outline. */
export function aiProposalHref(proposal: Pick<AiProposalSummary, "id" | "kind" | "courseId" | "lessonId">) {
  const query = `?voorstel=${encodeURIComponent(proposal.id)}`;
  if (proposal.kind === "COURSE") return `/admin/courses/new${query}#ai-course`;
  if (!proposal.courseId || !proposal.lessonId) return null;
  const builder = proposal.kind === "TASK" ? "tasks" : "quizzes";
  return `/admin/courses/${proposal.courseId}/${builder}/${proposal.lessonId}${query}`;
}

/** Back from a builder after adding the proposal: the lesson's builder without the proposal. */
export function aiBuilderHref(kind: AiWorkplaceKind, courseId: string, lessonId: string) {
  return `/admin/courses/${courseId}/${kind === "TASK" ? "tasks" : "quizzes"}/${lessonId}`;
}

/** Choices passed from a lesson's "Met de AI-assistent" button: only well-formed values are kept. */
export function parseAiWorkplacePreset(params: { soort?: string; cursus?: string; les?: string }) {
  // An exam is made with the "Toets of examen" tile, with Examen chosen.
  const kind = aiWorkplaceKinds.includes(params.soort as AiWorkplaceKind) || params.soort === "EXAM" ? params.soort as AiWorkplaceKind : null;
  const id = /^[0-9a-f-]{36}$/i;
  return {
    kind,
    courseId: params.cursus && id.test(params.cursus) ? params.cursus : null,
    lessonId: params.les && id.test(params.les) ? params.les : null,
  };
}

/** v1.6.5: the "Met de AI-assistent" button of a builder opens the workplace with this lesson already chosen. */
export function aiWorkplaceHref(kind: AiWorkplaceKind, courseId: string, lessonId: string) {
  const query = new URLSearchParams({ soort: kind, cursus: courseId, les: lessonId });
  return `/admin/ai?${query.toString()}`;
}
