import assert from "node:assert/strict";
import test from "node:test";
import { parseQuizDraft, quizDraftKey, serializeQuizDraft } from "../src/lib/quiz-draft.ts";
import { AuthorizationError } from "../src/lib/authorization-core.ts";
import { createQuizAuthorHandlers, loadAuthorQuiz, type QuizAuthorStore } from "../src/lib/quiz-author-core.ts";
import { parseQuizDefinition } from "../src/lib/quiz-core.ts";
import { answerReview, createLearnerQuizHandler, parseQuizSubmission, revealsCorrectAnswers, scoreQuiz } from "../src/lib/learner-quiz-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "2b2dfe4b-2712-4f08-bb54-51c1f0df1d47";
const address = { courseId: userId, lessonId: "c4a89820-f389-4f67-8c64-20ba38639f74" };
const questions = [{ prompt: "Question", options: ["One", "Two"], correctIndex: 1 }];

test("quiz definitions normalize text and validate option and answer bounds", () => {
  assert.deepEqual(parseQuizDefinition({ questions: [{ ...questions[0], prompt: " Question ", options: ["One ", "Two"] }] }), questions);
  assert.deepEqual(parseQuizDefinition({ questions, minimumScore: 75 }), questions);
  assert.deepEqual(parseQuizDefinition({ questions, minimumScore: null }), questions);
  for (const input of [
    { questions, minimumScore: 101 },
    { questions, minimumScore: 0 },
    { questions, minimumScore: 50.5 },
    { questions, minimumScore: "75" },
    { questions: [] },
    { questions: Array(41).fill(questions[0]) },
    { questions, kind: "FINAL" },
    { questions, maxAttempts: 0 },
    { questions, maxAttempts: 11 },
    { questions: [{ ...questions[0], prompt: " " }] },
    { questions: [{ ...questions[0], prompt: "x".repeat(301) }] },
    { questions: [{ ...questions[0], options: ["One", "One "] }] },
    { questions: [{ ...questions[0], options: ["One"] }] },
    { questions: [{ ...questions[0], correctIndex: 2 }] },
    { questions: [{ ...questions[0], correctIndex: 1.5 }] },
    { questions, organizationId },
  ]) assert.equal(parseQuizDefinition(input), null);
});

test("author operations use trusted tenant and course permission before reading or writing", async () => {
  const calls: unknown[][] = [];
  let allowed = true;
  let result: "saved" | "missing" | "locked" | "invalid" = "saved";
  const store: QuizAuthorStore = {
    async get(...args) { calls.push(["get", ...args]); return { title: "Quiz", editable: true, questions }; },
    async replace(...args) { calls.push(["replace", ...args]); return result; },
  };
  const dependencies = {
    async requireTenantContext() { return { organizationId, userId, role: "ADMIN" as const }; },
    async requirePermission(...args: [string, string]) {
      calls.push(["permission", ...args]);
      if (!allowed) throw new AuthorizationError("forbidden");
    },
    async getStore() { return store; },
    isTrustedRequest: (request: Request) => request.headers.has("origin"),
    readBody: (request: Request) => request.json(),
  };
  const handlers = createQuizAuthorHandlers(dependencies);
  const request = (body: unknown, trusted = true) => new Request("https://example.test/quizzes", {
    method: "PUT",
    headers: trusted ? { origin: "https://example.test" } : undefined,
    body: JSON.stringify(body),
  });

  assert.deepEqual((await loadAuthorQuiz(dependencies, address))?.questions, questions);
  assert.deepEqual(calls, [["permission", organizationId, "MANAGE_COURSES"], ["get", organizationId, address]]);
  assert.equal((await handlers.PUT(request({ questions }, false), address)).status, 403);
  assert.equal((await handlers.PUT(request({ questions: [] }), address)).status, 400);
  const saved = await handlers.PUT(request({ questions }), address);
  assert.equal(saved.headers.get("cache-control"), "no-store");
  assert.deepEqual(await saved.json(), { success: true });
  assert.deepEqual(calls.at(-1), ["replace", organizationId, address, questions, undefined, undefined]);
  await handlers.PUT(request({ questions, minimumScore: 80, kind: "EXAM", maxAttempts: 2 }), address);
  assert.deepEqual(calls.at(-1), ["replace", organizationId, address, questions, 80, { kind: "EXAM", maxAttempts: 2 }]);
  result = "invalid";
  assert.equal((await handlers.PUT(request({ questions, kind: "TEST" }), address)).status, 400);
  result = "locked";
  assert.equal((await handlers.PUT(request({ questions }), address)).status, 409);
  result = "missing";
  assert.equal((await handlers.PUT(request({ questions }), address)).status, 404);
  allowed = false;
  assert.equal((await handlers.PUT(request({ questions }), address)).status, 403);
  assert.deepEqual(calls.at(-1), ["permission", organizationId, "MANAGE_COURSES"]);
});

test("learner submissions accept only the request key and bounded selections", () => {
  const valid = { submissionId: userId, selections: [1] };
  assert.deepEqual(parseQuizSubmission(valid), valid);
  for (const invalid of [
    { ...valid, selections: [] },
    { ...valid, selections: ["1"] },
    { ...valid, selections: [6] },
    { ...valid, selections: [0.5] },
    { ...valid, submissionId: "invalid" },
    { ...valid, userId },
    { ...valid, score: 1 },
  ]) assert.equal(parseQuizSubmission(invalid), null);
  assert.deepEqual(scoreQuiz(questions, [1]), { score: 1, totalQuestions: 1 });
  assert.deepEqual(scoreQuiz(questions, [0]), { score: 0, totalQuestions: 1 });
  assert.equal(scoreQuiz(questions, []), null);
  assert.equal(scoreQuiz(questions, [2]), null);
});

test("learner submission routes scope writes to the active member", async () => {
  let role: "ADMIN" | "MEMBER" = "ADMIN";
  let saved = false;
  const submission = { submissionId: userId, selections: [1] };
  const post = createLearnerQuizHandler({
    async requireTenantContext() { return { organizationId, userId, role }; },
    async getStore() {
      return {
        async get() { return null; },
        async submit(identity, quizAddress, input) {
          assert.equal(identity.organizationId, organizationId);
          assert.equal(identity.userId, userId);
          assert.deepEqual(quizAddress, address);
          assert.deepEqual(input, submission);
          saved = true;
          return { kind: "scored", result: { score: 1, totalQuestions: 1 } };
        },
      };
    },
    isTrustedRequest: () => true,
    readBody: (request) => request.json(),
  });
  const request = () => new Request("https://example.test/attempts", { method: "POST", body: JSON.stringify(submission) });
  assert.equal((await post(request(), address)).status, 403);
  assert.equal(saved, false);
  role = "MEMBER";
  const response = await post(request(), address);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { result: { score: 1, totalQuestions: 1 } });
  assert.equal(saved, true);
});

test("issue #66: kopie van quizvragen per poging", async () => {
  const { parseQuizQuestionSnapshot, quizQuestionSnapshot } = await import("../src/lib/quiz-core.ts");
  const rows = [
    { type: "SINGLE" as const, prompt: "Hoofdstad?", options: ["Brussel", "Gent"], correctIndex: 0, correctIndexes: [], modelAnswer: null },
    { type: "OPEN" as const, prompt: "Leg uit.", options: [], correctIndex: 0, correctIndexes: [], modelAnswer: "Met licht." },
  ];
  const snapshot = quizQuestionSnapshot(rows);
  assert.deepEqual(snapshot, rows);
  assert.notEqual(snapshot[0]!.options, rows[0]!.options, "de kopie deelt geen lijsten met de quiz");
  assert.deepEqual(parseQuizQuestionSnapshot(JSON.parse(JSON.stringify(snapshot))), rows);
  for (const broken of [null, {}, [{ ...rows[0], type: "ESSAY" }], [{ ...rows[0], options: [1] }], [{ ...rows[1], modelAnswer: 3 }]]) {
    assert.equal(parseQuizQuestionSnapshot(broken), null);
  }
});

test("v1.4.14 (REGELS 5.4): the answer overview shows right or wrong, and the right answer only without attempts left", () => {
  const questions = [
    { type: "SINGLE" as const, prompt: "2 + 2?", options: ["3", "4"], correctIndex: 1, correctIndexes: [], modelAnswer: null },
    { type: "MULTIPLE" as const, prompt: "Even?", options: ["1", "2", "4"], correctIndex: 0, correctIndexes: [1, 2], modelAnswer: null },
    { type: "OPEN" as const, prompt: "Waarom?", options: [], correctIndex: 0, correctIndexes: [], modelAnswer: "Omdat." },
  ];
  const answers = [{ answer: 0, correct: false }, { answer: [1, 2], correct: true }, { answer: "Zo.", correct: null }];
  assert.equal(revealsCorrectAnswers(null, 5), false);
  assert.equal(revealsCorrectAnswers(2, 1), false);
  assert.equal(revealsCorrectAnswers(2, 2), true);

  const hidden = answerReview(questions, answers, false)!;
  assert.deepEqual(hidden.map(({ correct }) => correct), [false, true, null]);
  assert.equal(hidden.some((item) => "correctAnswer" in item), false);
  const shown = answerReview(questions, answers, true)!;
  assert.deepEqual(shown.map(({ correctAnswer }) => correctAnswer), [1, [1, 2], "Omdat."]);

  // Broken or mismatched stored answers and crosswords give no overview.
  assert.equal(answerReview(questions, [{ answer: 0, correct: false }], false), undefined);
  assert.equal(answerReview(questions, "kapot", false), undefined);
  assert.equal(answerReview([{ type: "WORD", prompt: "Gas", options: [], correctIndex: 0, correctIndexes: [], modelAnswer: "zuurstof" }],
    [{ answer: "zuurstof", correct: true }], true), undefined);
});

test("a quiz draft comes back only for the same questions and an attempt that did not count yet (LMS-188)", () => {
  const quiz = {
    title: "Quiz", latestResult: null, attempts: { used: 0, max: 2 },
    questions: [{ prompt: "Een", options: ["A", "B"] }, { prompt: "Twee", options: ["A", "B", "C"], type: "MULTIPLE" as const }, { prompt: "Drie", options: [], type: "OPEN" as const }],
  } as unknown as Parameters<typeof parseQuizDraft>[1];
  const draft = { current: 1, answers: [1, [0, 2], "Omdat"], cells: {}, submission: null };
  const raw = serializeQuizDraft(quiz, draft, 0);
  assert.deepEqual(parseQuizDraft(raw, quiz), draft);
  assert.equal(parseQuizDraft(null, quiz), null);
  assert.equal(parseQuizDraft("{", quiz), null);
  assert.equal(parseQuizDraft(raw, { ...quiz, attempts: { used: 1, max: 2 } }), null, "the attempt reached the server");
  assert.equal(parseQuizDraft(raw, { ...quiz, questions: quiz.questions.slice(0, 2) }), null, "the teacher changed the questions");
  assert.equal(parseQuizDraft(serializeQuizDraft(quiz, { ...draft, answers: [5, [0], ""] }, 0), quiz), null);
  assert.equal(parseQuizDraft(serializeQuizDraft(quiz, { ...draft, current: 3 }, 0), quiz), null);
  assert.notEqual(quizDraftKey("a", "les"), quizDraftKey("b", "les"), "another learner has another key");
});
