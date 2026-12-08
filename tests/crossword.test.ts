import assert from "node:assert/strict";
import test from "node:test";
import { crosswordLetters, layoutCrossword, parseCrosswordWord, sameCrosswordWord } from "../src/lib/crossword-core.ts";
import { gradeQuizAnswers, parseQuizDefinition, validQuizSettings, type AuthorQuizQuestion } from "../src/lib/quiz-core.ts";

const words = ["fotosynthese", "chlorofyl", "zon", "water", "blad", "suiker", "zuurstof", "wortel", "cel", "licht"];

function solve(layout: ReturnType<typeof layoutCrossword>, list: string[]) {
  const grid = new Map<string, string>();
  for (const entry of layout.entries) {
    crosswordLetters(list[entry.index]!).forEach((letter, offset) => {
      const key = entry.direction === "across" ? `${entry.row},${entry.col + offset}` : `${entry.row + offset},${entry.col}`;
      assert.ok(!grid.has(key) || grid.get(key) === letter, `letters clash at ${key}`);
      grid.set(key, letter);
    });
  }
  return grid;
}

test("crossword words are letters only and compare without case or Turkish dot differences", () => {
  assert.equal(parseCrosswordWord("  Kalp "), "Kalp");
  assert.equal(parseCrosswordWord("İstanbul"), "İstanbul");
  for (const bad of ["a", "twee woorden", "abc1", "x".repeat(21), "", 7]) assert.equal(parseCrosswordWord(bad), null);
  assert.deepEqual(crosswordLetters("ışık"), ["I", "Ş", "I", "K"]);
  assert.equal(sameCrosswordWord("vis", "VIS"), true);
  assert.equal(sameCrosswordWord("İSİM", "isim"), true);
  assert.equal(sameCrosswordWord("vi", "vis"), false);
});

test("the grid places every word once, letters agree where words cross, and it is the same every time", () => {
  const layout = layoutCrossword(words);
  assert.equal(layout.entries.length, words.length);
  assert.deepEqual(new Set(layout.entries.map(({ index }) => index)).size, words.length);
  const grid = solve(layout, words);
  const lettersTotal = words.reduce((sum, word) => sum + word.length, 0);
  assert.ok(grid.size < lettersTotal, "some words cross");
  for (const entry of layout.entries) {
    assert.equal(entry.length, words[entry.index]!.length);
    assert.ok(entry.row >= 0 && entry.col >= 0);
    assert.ok(entry.direction === "across" ? entry.col + entry.length <= layout.width : entry.row + entry.length <= layout.height);
  }
  assert.deepEqual(layoutCrossword(words), layout);
  const numbers = layout.entries.map(({ number }) => number);
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  // Words without shared letters are still placed.
  const apart = layoutCrossword(["abc", "xyz", "def"]);
  assert.equal(apart.entries.length, 3);
  solve(apart, ["abc", "xyz", "def"]);
});

test("a crossword holds only words and a quiz holds none", () => {
  const definition = parseQuizDefinition({ questions: words.slice(0, 3).map((word) => ({ type: "WORD", prompt: `Omschrijving ${word}`, word })), kind: "CROSSWORD" })!;
  assert.deepEqual(definition[0], { type: "WORD", prompt: "Omschrijving fotosynthese", word: "fotosynthese" });
  const settings = { kind: "CROSSWORD" as const, maxAttempts: null };
  assert.equal(validQuizSettings(settings, null, definition), true);
  assert.equal(validQuizSettings(settings, null, definition.slice(0, 2)), false);
  const single: AuthorQuizQuestion = { prompt: "Vraag?", options: ["a", "b"], correctIndex: 0 };
  assert.equal(validQuizSettings(settings, null, [...definition, single]), false);
  assert.equal(validQuizSettings({ kind: "QUIZ", maxAttempts: null }, null, definition), false);
  assert.equal(parseQuizDefinition({ questions: [{ type: "WORD", prompt: "?", word: "twee woorden" }] }), null);
  assert.equal(parseQuizDefinition({ questions: [{ type: "WORD", prompt: "?", word: "kat", options: [] }] }), null);

  const graded = gradeQuizAnswers(definition, ["FOTOSYNTHESE", "chlorofil", ""])!;
  assert.deepEqual(graded.map(({ correct }) => correct), [true, false, false]);
  assert.equal(gradeQuizAnswers(definition, ["x", "y", 3]), null);
});
