import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError } from "../src/lib/authorization-core.ts";
import { courseFileCounts, createCourseImportHandlers, parseCourseFile, type ImportedCourse } from "../src/lib/course-import-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const question = { prompt: "Bu harfin adı nedir? ا", options: ["Be", "Elif"], correctIndex: 1 };
const lessons = [
  { title: "Elif", type: "TEXT", text: "Elif dimdik durur.\n\nا" },
  { title: "Dinle", type: "VIDEO", url: "https://example.com/elif" },
  { title: "Ödev", type: "TASK", text: "Besmeleyi oku.", criteria: ["Ezbere okudu"] },
  { title: "Sınav", type: "QUIZ", quiz: { kind: "TEST", minimumScore: 70, maxAttempts: null, questions: [question] } },
] as const;
const file = (changes: Record<string, unknown> = {}) => ({
  format: "kademe-course", version: 1, title: "Ünite 1", description: null, award: "BADGE", aiContent: true,
  modules: [{ title: "Gün 1", lessons }], ...changes,
});
const withLesson = (lesson: unknown) => file({ modules: [{ title: "Gün 1", lessons: [lesson] }] });
const pathOf = (value: unknown) => {
  const parsed = parseCourseFile(value);
  return parsed.ok ? "ok" : parsed.path;
};

test("a course file keeps every lesson type with its content", () => {
  const parsed = parseCourseFile(file());
  assert.ok(parsed.ok);
  assert.equal(parsed.course.award, "BADGE");
  assert.equal(parsed.course.aiContent, true);
  assert.deepEqual(parsed.course.modules[0]!.lessons.map(({ type }) => type), ["TEXT", "VIDEO", "TASK", "QUIZ"]);
  assert.deepEqual(parsed.course.modules[0]!.lessons[3], {
    title: "Sınav", type: "QUIZ",
    quiz: { questions: [question], minimumScore: 70, settings: { kind: "TEST", maxAttempts: null } },
  });
  assert.deepEqual(courseFileCounts(parsed.course), { modules: 1, lessons: 4, quizzes: 1, questions: 1, tasks: 1 });
  const plain = parseCourseFile({ format: "kademe-course", version: 1, title: "Kort", modules: [{ title: "Gün 1", lessons: [lessons[0]] }] });
  assert.ok(plain.ok && plain.course.award === null && !plain.course.aiContent && plain.course.description === null);
});

test("an invalid course file names the first part that is wrong", () => {
  assert.equal(pathOf(null), "");
  assert.equal(pathOf([]), "");
  assert.equal(pathOf(file({ format: "other" })), "format");
  assert.equal(pathOf(file({ version: 2 })), "version");
  assert.equal(pathOf(file({ title: "x" })), "title");
  assert.equal(pathOf(file({ award: "GOLD" })), "award");
  assert.equal(pathOf(file({ aiContent: "yes" })), "aiContent");
  assert.equal(pathOf(file({ organizationId })), "organizationId");
  assert.equal(pathOf(file({ modules: [] })), "modules");
  assert.equal(pathOf(file({ modules: [{ title: "Leeg", lessons: [] }] })), "modules[1].lessons");
  assert.equal(pathOf(withLesson({ title: "Leeg", type: "TEXT", text: " " })), "modules[1].lessons[1].text");
  assert.equal(pathOf(withLesson({ title: "Link", type: "LINK", url: "http://example.com" })), "modules[1].lessons[1].url");
  assert.equal(pathOf(withLesson({ title: "Mix", type: "TEXT", text: "a", url: "https://example.com" })), "modules[1].lessons[1].url");
  assert.equal(pathOf(withLesson({ title: "Taak", type: "TASK", text: "" })), "modules[1].lessons[1]");
  assert.equal(pathOf(withLesson({ title: "Quiz", type: "QUIZ" })), "modules[1].lessons[1].quiz");
  assert.equal(pathOf(withLesson({ title: "Quiz", type: "QUIZ", quiz: { questions: [question, { ...question, correctIndex: 2 }] } })), "modules[1].lessons[1].quiz.questions[2]");
  assert.equal(pathOf(withLesson({ title: "Toets", type: "QUIZ", quiz: { kind: "TEST", questions: [question] } })), "modules[1].lessons[1].quiz");
  assert.equal(pathOf(withLesson({ title: "Quiz", type: "QUIZ", quiz: { questions: Array(21).fill(question) } })), "modules[1].lessons[1].quiz");
});

test("only trusted course managers import, into their own school", async () => {
  const created: Array<[string, ImportedCourse]> = [];
  const handlers = (options: { trusted?: boolean; allowed?: boolean; body?: unknown } = {}) => createCourseImportHandlers({
    requireTenantContext: async () => ({ organizationId }) as TenantContext,
    async requirePermission(organization, permission) {
      assert.equal(organization, organizationId);
      assert.equal(permission, "MANAGE_COURSES");
      if (options.allowed === false) throw new AuthorizationError("forbidden");
    },
    getStore: async () => ({ async create(organization, course) { created.push([organization, course]); return "course-id"; } }),
    isTrustedRequest: () => options.trusted !== false,
    readBody: async () => options.body ?? file(),
  });
  const request = new Request("https://kademe.test/api/organizations/course-imports", { method: "POST" });

  assert.equal((await handlers({ trusted: false }).POST(request)).status, 403);
  assert.equal((await handlers({ allowed: false }).POST(request)).status, 403);
  const invalid = await handlers({ body: file({ version: 2 }) }).POST(request);
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: "invalid_course_file", path: "version" });
  assert.equal(created.length, 0);

  const response = await handlers().POST(request);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { courseId: "course-id" });
  assert.equal(created[0]![0], organizationId);
});
