import assert from "node:assert/strict";
import test from "node:test";
import { parseAiQuizRequest, validateAiQuiz } from "../src/lib/ai-quiz-core.ts";
import { parseQuizSubmission, scoreQuiz } from "../src/lib/learner-quiz-core.ts";
import { authorQuizQuestion, gradeQuizAnswers, parseQuizDefinition, quizQuestionRow, quizScore } from "../src/lib/quiz-core.ts";
import { createQuizReviewHandler, parseQuizReview, type QuizReviewStore } from "../src/lib/quiz-review-core.ts";

const id = "6f1d2c49-6a8e-4b38-9f43-5ad0a7a0f0a1";

const definition = {
  questions: [
    { prompt: "Hoofdstad van België?", options: ["Brussel", "Gent"], correctIndex: 0 },
    { type: "MULTIPLE", prompt: "Welke zijn priemgetallen?", options: ["2", "3", "4"], correctIndexes: [1, 0] },
    { type: "TRUE_FALSE", prompt: "Water kookt bij 100 °C.", options: ["Waar", "Onwaar"], correctIndex: 0 },
    { type: "OPEN", prompt: "Leg fotosynthese uit.", modelAnswer: "  Planten maken suiker met licht.  " },
  ],
};

test("quiz definitions accept the four question types", () => {
  const questions = parseQuizDefinition(definition)!;
  assert.deepEqual(questions, [
    { prompt: "Hoofdstad van België?", options: ["Brussel", "Gent"], correctIndex: 0 },
    { type: "MULTIPLE", prompt: "Welke zijn priemgetallen?", options: ["2", "3", "4"], correctIndexes: [0, 1] },
    { type: "TRUE_FALSE", prompt: "Water kookt bij 100 °C.", options: ["Waar", "Onwaar"], correctIndex: 0 },
    { type: "OPEN", prompt: "Leg fotosynthese uit.", modelAnswer: "Planten maken suiker met licht." },
  ]);
  for (const question of questions) assert.deepEqual(authorQuizQuestion({ ...quizQuestionRow(question) }), question);
});

test("quiz definitions reject broken question types", () => {
  const one = (question: unknown) => parseQuizDefinition({ questions: [question] });
  assert.equal(one({ type: "ESSAY", prompt: "?", modelAnswer: null }), null);
  assert.equal(one({ type: "MULTIPLE", prompt: "?", options: ["a", "b"], correctIndexes: [] }), null);
  assert.equal(one({ type: "MULTIPLE", prompt: "?", options: ["a", "b"], correctIndexes: [0, 0] }), null);
  assert.equal(one({ type: "MULTIPLE", prompt: "?", options: ["a", "b"], correctIndexes: [2] }), null);
  assert.equal(one({ type: "TRUE_FALSE", prompt: "?", options: ["a", "b", "c"], correctIndex: 0 }), null);
  assert.equal(one({ type: "OPEN", prompt: "?", options: ["a"], modelAnswer: null }), null);
  assert.equal(one({ type: "OPEN", prompt: "?", modelAnswer: "x".repeat(1_001) }), null);
  assert.deepEqual(one({ type: "OPEN", prompt: "?", modelAnswer: "" }), [{ type: "OPEN", prompt: "?", modelAnswer: null }]);
});

test("answers are graded per type and open answers wait for the teacher", () => {
  const questions = parseQuizDefinition(definition)!;
  const graded = gradeQuizAnswers(questions, [0, [1, 0], 1, "  Met zonlicht.  "])!;
  assert.deepEqual(graded.map(({ correct }) => correct), [true, true, false, null]);
  assert.equal(graded[3]!.answer, "Met zonlicht.");
  assert.equal(quizScore(graded), 2);
  assert.equal(gradeQuizAnswers(questions, [0, [0], 0, "x"])![1]!.correct, false);
  assert.equal(gradeQuizAnswers(questions, [0, [0, 1, 2], 0, "x"])![1]!.correct, false);
  assert.equal(gradeQuizAnswers(questions, [0, 1, 0, "x"]), null);
  assert.equal(gradeQuizAnswers(questions, [0, [0], 0, "   "]), null);
  assert.equal(gradeQuizAnswers(questions, [0, [0], 0, 2]), null);
  assert.equal(gradeQuizAnswers(questions, [0, [0], 0]), null);
  assert.deepEqual(scoreQuiz(questions, [0, [0, 1], 0, "x"]), { score: 3, totalQuestions: 4, pendingReview: true });
  assert.deepEqual(scoreQuiz(questions.slice(0, 3), [0, [0, 1], 0]), { score: 3, totalQuestions: 3 });
});

test("submissions take answers and still accept old selections", () => {
  assert.deepEqual(parseQuizSubmission({ submissionId: id, selections: [0, 1] }), { submissionId: id, selections: [0, 1] });
  assert.deepEqual(parseQuizSubmission({ submissionId: id, answers: [0, [1, 2], "tekst"] }), { submissionId: id, answers: [0, [1, 2], "tekst"] });
  assert.equal(parseQuizSubmission({ submissionId: id, selections: ["tekst"] }), null);
  assert.equal(parseQuizSubmission({ submissionId: id, answers: ["x".repeat(2_001)] }), null);
  assert.equal(parseQuizSubmission({ submissionId: id, answers: [[]] }), null);
  assert.equal(parseQuizSubmission({ submissionId: id, answers: [0], selections: [0] }), null);
});

test("the AI may only use the question types the teacher picked", () => {
  const base = { sourceLessonIds: [id], questionCount: 3, difficulty: "medium", language: "nl" };
  assert.deepEqual(parseAiQuizRequest({ ...base, questionTypes: ["OPEN", "SINGLE"] })?.questionTypes, ["SINGLE", "OPEN"]);
  assert.equal(parseAiQuizRequest({ ...base, questionTypes: ["SINGLE"] })?.questionTypes, undefined);
  assert.equal(parseAiQuizRequest({ ...base, questionTypes: [] }), null);
  assert.equal(parseAiQuizRequest({ ...base, questionTypes: ["ESSAY"] }), null);
  assert.equal(parseAiQuizRequest({ ...base, questionTypes: ["OPEN", "OPEN"] }), null);

  const output = { questions: [
    { type: "MULTIPLE", prompt: "Welke?", options: ["a", "b", "c", "d"], correctIndexes: [0, 1], modelAnswer: "" },
    { type: "TRUE_FALSE", prompt: "Klopt dit?", options: ["Waar", "Onwaar"], correctIndexes: [1], modelAnswer: "" },
    { type: "OPEN", prompt: "Leg uit.", options: [], correctIndexes: [], modelAnswer: "Zo." },
  ] };
  const all = ["SINGLE", "MULTIPLE", "TRUE_FALSE", "OPEN"] as const;
  const questions = validateAiQuiz(output, 3, () => 0, [...all])!;
  assert.equal(questions.length, 3);
  const [multiple, trueFalse, open] = questions;
  assert.ok(multiple?.type === "MULTIPLE");
  assert.deepEqual(multiple.correctIndexes.map((index) => multiple.options[index]).sort(), ["a", "b"]);
  assert.deepEqual(trueFalse, { type: "TRUE_FALSE", prompt: "Klopt dit?", options: ["Waar", "Onwaar"], correctIndex: 1 });
  assert.deepEqual(open, { type: "OPEN", prompt: "Leg uit.", modelAnswer: "Zo." });
  assert.equal(validateAiQuiz(output, 3, () => 0, ["SINGLE", "MULTIPLE"]), null);
});

test("teachers send one decision per open answer", async () => {
  assert.deepEqual(parseQuizReview({ decisions: [{ questionIndex: 3, correct: true }] }), { 3: true });
  assert.equal(parseQuizReview({ decisions: [] }), null);
  assert.equal(parseQuizReview({ decisions: [{ questionIndex: 3, correct: "ja" }] }), null);
  assert.equal(parseQuizReview({ decisions: [{ questionIndex: 3, correct: true }, { questionIndex: 3, correct: false }] }), null);
  assert.equal(parseQuizReview({ decisions: [{ questionIndex: 40, correct: true }] }), null);

  const calls: unknown[] = [];
  let result: Awaited<ReturnType<QuizReviewStore["review"]>> = "saved";
  const store: QuizReviewStore = {
    async list() { return null; },
    async review(...args) { calls.push(args); return result; },
  };
  let role = "COACH";
  const handler = createQuizReviewHandler({
    requireTenantContext: async () => ({ organizationId: id, userId: id, role: "COACH" }),
    requirePermission: async () => { if (role !== "COACH") throw new (await import("../src/lib/authorization-core.ts")).AuthorizationError("forbidden"); },
    getStore: async () => store,
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
  const post = (body: unknown) => new Request("https://lms.test/review", { method: "POST", body: JSON.stringify(body) });
  const address = { courseId: id, lessonId: id };
  const body = { decisions: [{ questionIndex: 3, correct: true }] };
  assert.equal((await handler(post(body), address, id)).status, 200);
  assert.equal(calls.length, 1);
  result = "conflict";
  assert.equal((await handler(post(body), address, id)).status, 409);
  result = "missing";
  assert.equal((await handler(post(body), address, id)).status, 404);
  assert.equal((await handler(post({ decisions: [] }), address, id)).status, 400);
  assert.equal((await handler(post(body), address, "nope")).status, 404);
  role = "MEMBER";
  assert.equal((await handler(post(body), address, id)).status, 403);
});
