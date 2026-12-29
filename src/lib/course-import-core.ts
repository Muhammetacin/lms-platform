import { AuthorizationError, type OrganizationPermission } from "./authorization-core.ts";
import { parseTaskDraft } from "./ai-task-core.ts";
import { parseCourseCreate, type CourseCreate } from "./course-core.ts";
import { parseCourseModuleCreate } from "./course-module-core.ts";
import { parseLessonCreate, parseLessonTextContent, parseLessonUrl } from "./lesson-core.ts";
import {
  parseQuizDefinition,
  parseQuizMinimumScore,
  parseQuizSettings,
  validQuizSettings,
  type AuthorQuizQuestion,
  type QuizSettings,
} from "./quiz-core.ts";
import { TenantContextError, type TenantContext } from "./tenant-context-core.ts";
import { logFailure } from "./log-failure.ts";

/** v2.0.13: a complete course (modules, lessons, quizzes and tasks) from one file, always as a draft. */

export const COURSE_FILE_FORMAT = "kademe-course";
export const COURSE_FILE_VERSION = 1;
export const COURSE_IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const COURSE_IMPORT_MAX_MODULES = 40;
export const COURSE_IMPORT_MAX_LESSONS_PER_MODULE = 60;

export type ImportedQuiz = { questions: AuthorQuizQuestion[]; minimumScore: number | null; settings: QuizSettings };
export type ImportedLesson =
  | { title: string; type: "TEXT"; text: string }
  | { title: string; type: "VIDEO" | "PDF" | "IMAGE" | "LINK"; url: string }
  | { title: string; type: "TASK"; text: string; criteria: string[] }
  | { title: string; type: "QUIZ"; quiz: ImportedQuiz };
export type ImportedModule = CourseCreate & { lessons: ImportedLesson[] };
export type ImportedCourse = CourseCreate & {
  award: "BADGE" | "CERTIFICATE" | null;
  /** Content written with AI: a school administrator approves it before publishing, as for the AI assistant. */
  aiContent: boolean;
  modules: ImportedModule[];
};

/** `path` names the first part of the file that is not valid, for example "modules[2].lessons[4].quiz". */
export type ParsedCourseFile = { ok: true; course: ImportedCourse } | { ok: false; path: string };

export interface CourseImportStore {
  create(organizationId: string, course: ImportedCourse): Promise<string>;
}

class InvalidCourseFile extends Error {
  readonly path: string;
  constructor(path: string) {
    super("Invalid course file.");
    this.path = path;
  }
}

function record(value: unknown, path: string, keys: string[]) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new InvalidCourseFile(path);
  const input = value as Record<string, unknown>;
  const unknownKey = Object.keys(input).find((key) => !keys.includes(key));
  if (unknownKey !== undefined) throw new InvalidCourseFile(path ? `${path}.${unknownKey}` : unknownKey);
  return input;
}

function list(value: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > max) throw new InvalidCourseFile(path);
  return value;
}

function parseQuiz(value: unknown, path: string): ImportedQuiz {
  const questions = parseQuizDefinition(value);
  if (!questions) {
    // Name the question itself when that is what is wrong.
    const input = value as { questions?: unknown } | null | undefined;
    const index = Array.isArray(input?.questions)
      ? input.questions.findIndex((question) => !parseQuizDefinition({ questions: [question] }))
      : -1;
    throw new InvalidCourseFile(index < 0 ? path : `${path}.questions[${index + 1}]`);
  }
  const minimumScore = parseQuizMinimumScore(value) ?? null;
  const settings = parseQuizSettings(value) ?? { kind: "QUIZ" as const, maxAttempts: null };
  if (!validQuizSettings(settings, minimumScore, questions)) throw new InvalidCourseFile(path);
  return { questions, minimumScore, settings };
}

function parseLesson(value: unknown, path: string): ImportedLesson {
  const input = record(value, path, ["title", "type", "text", "url", "criteria", "quiz"]);
  const lesson = parseLessonCreate({ title: input.title, type: input.type });
  if (!lesson) throw new InvalidCourseFile(path);
  const { title, type } = lesson;
  if (type === "QUIZ") {
    record(value, path, ["title", "type", "quiz"]);
    return { title, type, quiz: parseQuiz(input.quiz, `${path}.quiz`) };
  }
  if (type === "TASK") {
    record(value, path, ["title", "type", "text", "criteria"]);
    const task = parseTaskDraft({ instructions: input.text, criteria: input.criteria ?? [] });
    if (!task) throw new InvalidCourseFile(path);
    return { title, type, text: task.instructions, criteria: task.criteria };
  }
  if (type === "TEXT") {
    record(value, path, ["title", "type", "text"]);
    const text = parseLessonTextContent(input.text);
    if (!text.valid || text.value === null) throw new InvalidCourseFile(`${path}.text`);
    return { title, type, text: text.value };
  }
  record(value, path, ["title", "type", "url"]);
  const url = parseLessonUrl(input.url);
  if (!url.valid || url.value === null) throw new InvalidCourseFile(`${path}.url`);
  return { title, type, url: url.value };
}

/** Applies the same limits as the course, lesson, task and quiz builders, so an imported draft can be published as it is. */
export function parseCourseFile(value: unknown): ParsedCourseFile {
  try {
    const input = record(value, "", ["format", "version", "title", "description", "award", "aiContent", "modules"]);
    if (input.format !== COURSE_FILE_FORMAT) throw new InvalidCourseFile("format");
    if (input.version !== COURSE_FILE_VERSION) throw new InvalidCourseFile("version");
    const course = parseCourseCreate({ title: input.title, description: input.description ?? null });
    if (!course) throw new InvalidCourseFile("title");
    const award = input.award ?? null;
    if (award !== null && award !== "BADGE" && award !== "CERTIFICATE") throw new InvalidCourseFile("award");
    const aiContent = input.aiContent ?? false;
    if (typeof aiContent !== "boolean") throw new InvalidCourseFile("aiContent");
    const modules = list(input.modules, "modules", COURSE_IMPORT_MAX_MODULES).map((item, moduleIndex) => {
      const path = `modules[${moduleIndex + 1}]`;
      const moduleInput = record(item, path, ["title", "description", "lessons"]);
      const courseModule = parseCourseModuleCreate({ title: moduleInput.title, description: moduleInput.description ?? null });
      if (!courseModule) throw new InvalidCourseFile(path);
      const lessons = list(moduleInput.lessons, `${path}.lessons`, COURSE_IMPORT_MAX_LESSONS_PER_MODULE)
        .map((lesson, lessonIndex) => parseLesson(lesson, `${path}.lessons[${lessonIndex + 1}]`));
      return { title: courseModule.title, description: courseModule.description ?? null, lessons };
    });
    return { ok: true, course: { title: course.title, description: course.description ?? null, award, aiContent, modules } };
  } catch (error) {
    if (error instanceof InvalidCourseFile) return { ok: false, path: error.path };
    throw error;
  }
}

export function courseFileCounts(course: ImportedCourse) {
  const lessons = course.modules.flatMap((courseModule) => courseModule.lessons);
  const quizzes = lessons.filter((lesson) => lesson.type === "QUIZ");
  return {
    modules: course.modules.length,
    lessons: lessons.length,
    quizzes: quizzes.length,
    questions: quizzes.reduce((total, lesson) => total + lesson.quiz.questions.length, 0),
    tasks: lessons.filter((lesson) => lesson.type === "TASK").length,
  };
}

type ImportDependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  getStore(): Promise<CourseImportStore>;
  isTrustedRequest(request: Request): boolean;
  readBody(request: Request): Promise<unknown>;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function createCourseImportHandlers(dependencies: ImportDependencies) {
  return {
    async POST(request: Request) {
      if (!dependencies.isTrustedRequest(request)) return json({ error: "invalid_request" }, 403);
      try {
        const tenant = await dependencies.requireTenantContext();
        await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
        const parsed = parseCourseFile(await dependencies.readBody(request));
        if (!parsed.ok) return json({ error: "invalid_course_file", path: parsed.path }, 400);
        const store = await dependencies.getStore();
        return json({ courseId: await store.create(tenant.organizationId, parsed.course) }, 201);
      } catch (error) {
        if (error instanceof AuthorizationError || error instanceof TenantContextError) {
          return json({ error: error.code }, error.status);
        }
        logFailure("Course import could not be completed.", error);
        return json({ error: "course_import_unavailable" }, 503);
      }
    },
  };
}
