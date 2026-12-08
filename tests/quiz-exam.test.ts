import assert from "node:assert/strict";
import test from "node:test";
import { parseQuizDefinition, parseQuizSettings, quizQuestionLimit, validQuizSettings } from "../src/lib/quiz-core.ts";

const question = { prompt: "Vraag?", options: ["Ja", "Nee"], correctIndex: 0 };

test("quiz settings name the kind and an optional attempt limit", () => {
  assert.equal(parseQuizSettings({ questions: [question] }), undefined);
  assert.deepEqual(parseQuizSettings({ kind: "EXAM", maxAttempts: 2 }), { kind: "EXAM", maxAttempts: 2 });
  assert.deepEqual(parseQuizSettings({ kind: "TEST" }), { kind: "TEST", maxAttempts: null });
  assert.deepEqual(parseQuizSettings({ maxAttempts: 3 }), { kind: "QUIZ", maxAttempts: 3 });
  assert.deepEqual(parseQuizSettings({ kind: "QUIZ", maxAttempts: null }), { kind: "QUIZ", maxAttempts: null });
  for (const input of [{ kind: "exam" }, { kind: 1 }, { maxAttempts: 0 }, { maxAttempts: 11 }, { maxAttempts: 1.5 }, { maxAttempts: "2" }]) {
    assert.equal(parseQuizSettings(input), null);
  }
});

test("a toets or examen needs a pass mark and an examen may hold 40 questions", () => {
  assert.equal(quizQuestionLimit("QUIZ"), 20);
  assert.equal(quizQuestionLimit("TEST"), 20);
  assert.equal(quizQuestionLimit("EXAM"), 40);
  assert.equal(validQuizSettings({ kind: "QUIZ", maxAttempts: null }, null, 20), true);
  assert.equal(validQuizSettings({ kind: "QUIZ", maxAttempts: null }, null, 21), false);
  assert.equal(validQuizSettings({ kind: "TEST", maxAttempts: 1 }, null, 5), false);
  assert.equal(validQuizSettings({ kind: "TEST", maxAttempts: 1 }, 60, 20), true);
  assert.equal(validQuizSettings({ kind: "EXAM", maxAttempts: null }, 50, 40), true);
  assert.equal(validQuizSettings({ kind: "EXAM", maxAttempts: null }, 50, 41), false);
  assert.equal(parseQuizDefinition({ questions: Array(40).fill(question), minimumScore: 50, kind: "EXAM" })?.length, 40);
  assert.equal(parseQuizDefinition({ questions: [question], kind: "EXAM", maxAttempts: 0 }), null);
});
