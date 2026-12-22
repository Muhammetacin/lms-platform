import assert from "node:assert/strict";
import test from "node:test";
import {
  aiProposalEndpoint,
  aiProposalHref,
  aiTargetType,
  aiWorkplaceCoursesFor,
  aiWorkplaceHref,
  aiWorkplaceSourceLimit,
  parseAiWorkplacePreset,
  type AiWorkplaceCourse,
} from "../src/lib/ai-workplace-core.ts";

const courseId = "11111111-1111-4111-8111-111111111111";
const lessonId = "22222222-2222-4222-8222-222222222222";

const lesson = (id: string, type: "QUIZ" | "TASK" | "SOURCE", source: "text" | "pdf" | "unsupported" | null = null) =>
  ({ id, title: id, moduleTitle: "Module", type, source, filled: false }) as AiWorkplaceCourse["lessons"][number];

test("AI-werkplek: each kind goes into its own lesson type, a course outline makes a new course", () => {
  assert.equal(aiTargetType("QUIZ"), "QUIZ");
  assert.equal(aiTargetType("TEST"), "QUIZ");
  assert.equal(aiTargetType("CROSSWORD"), "QUIZ");
  assert.equal(aiTargetType("TASK"), "TASK");
  assert.equal(aiTargetType("COURSE"), null);
  assert.ok(aiWorkplaceSourceLimit("TEST") > aiWorkplaceSourceLimit("QUIZ"));
  assert.equal(aiProposalEndpoint("TASK", courseId, lessonId), `/api/organizations/courses/${courseId}/tasks/${lessonId}/ai`);
  assert.equal(aiProposalEndpoint("CROSSWORD", courseId, lessonId), `/api/organizations/courses/${courseId}/quizzes/${lessonId}/ai`);
});

test("AI-werkplek: only courses with a lesson to read and a lesson to fill can be chosen", () => {
  const courses: AiWorkplaceCourse[] = [
    { id: "a", title: "Quiz en tekst", lessons: [lesson("q", "QUIZ"), lesson("t", "SOURCE", "text")] },
    { id: "b", title: "Alleen een quiz", lessons: [lesson("q", "QUIZ")] },
    { id: "c", title: "Opdracht en pdf", lessons: [lesson("o", "TASK"), lesson("p", "SOURCE", "pdf")] },
    { id: "d", title: "Quiz met video", lessons: [lesson("q", "QUIZ"), lesson("v", "SOURCE", "unsupported")] },
  ];
  assert.deepEqual(aiWorkplaceCoursesFor("QUIZ", courses).map((course) => course.id), ["a"]);
  assert.deepEqual(aiWorkplaceCoursesFor("TASK", courses).map((course) => course.id), ["c"]);
  assert.deepEqual(aiWorkplaceCoursesFor("COURSE", courses), []);
});

test("AI-werkplek: a proposal is reviewed in the normal builder or on the new-course page", () => {
  assert.equal(aiProposalHref({ id: "g1", kind: "QUIZ", courseId, lessonId }), `/admin/courses/${courseId}/quizzes/${lessonId}?voorstel=g1`);
  assert.equal(aiProposalHref({ id: "g2", kind: "TASK", courseId, lessonId }), `/admin/courses/${courseId}/tasks/${lessonId}?voorstel=g2`);
  assert.equal(aiProposalHref({ id: "g3", kind: "COURSE", courseId: null, lessonId: null }), "/admin/courses/new?voorstel=g3#ai-course");
  // The lesson was removed: nothing to open.
  assert.equal(aiProposalHref({ id: "g4", kind: "QUIZ", courseId: null, lessonId: null }), null);
});

test("AI-werkplek: a lesson's button only passes well-formed choices", () => {
  assert.deepEqual(parseAiWorkplacePreset({ soort: "TASK", cursus: courseId, les: lessonId }), { kind: "TASK", courseId, lessonId });
  assert.deepEqual(parseAiWorkplacePreset({ soort: "EXAM" }), { kind: "EXAM", courseId: null, lessonId: null });
  assert.deepEqual(parseAiWorkplacePreset({ soort: "DROP TABLE", cursus: "../x", les: "1" }), { kind: null, courseId: null, lessonId: null });
});

test("AI-werkplek: a builder's button opens the workplace with its lesson chosen", () => {
  const href = aiWorkplaceHref("CROSSWORD", courseId, lessonId);
  assert.equal(href, `/admin/ai?soort=CROSSWORD&cursus=${courseId}&les=${lessonId}`);
  const params = Object.fromEntries(new URL(href, "http://x").searchParams);
  assert.deepEqual(parseAiWorkplacePreset(params), { kind: "CROSSWORD", courseId, lessonId });
});
