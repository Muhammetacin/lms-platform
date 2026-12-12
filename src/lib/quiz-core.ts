import { MAX_CROSSWORD_WORDS, MAX_CROSSWORD_WORD_LENGTH, MIN_CROSSWORD_WORDS, crosswordLetters, parseCrosswordWord, sameCrosswordWord } from "./crossword-core.ts";

/** Most questions in a quiz or toets; an examen may hold up to MAX_EXAM_QUESTIONS. */
export const MAX_QUIZ_QUESTIONS = 20;
export const MAX_EXAM_QUESTIONS = 40;
export const MAX_QUIZ_ATTEMPTS = 10;
export const MAX_QUIZ_OPTIONS = 6;
export const MAX_QUIZ_PROMPT_LENGTH = 300;
export const MAX_QUIZ_OPTION_LENGTH = 180;

export const MAX_QUIZ_OPEN_ANSWER_LENGTH = 2_000;
export const MAX_QUIZ_MODEL_ANSWER_LENGTH = 1_000;

/** LMS-133: SINGLE (one correct option), MULTIPLE (all correct options), TRUE_FALSE and OPEN (checked by a teacher). */
/** LMS-135: WORD is a crossword word with its clue; it only appears in a crossword. */
export type QuizQuestionType = "SINGLE" | "MULTIPLE" | "TRUE_FALSE" | "OPEN" | "WORD";
/** Question types for a quiz, toets or examen. */
export const quizQuestionTypes: QuizQuestionType[] = ["SINGLE", "MULTIPLE", "TRUE_FALSE", "OPEN"];

/** LMS-134: a quiz practises one lesson; a toets (TEST) or examen (EXAM) covers several lessons or the course and needs a pass mark. */
export type QuizKind = "QUIZ" | "TEST" | "EXAM" | "CROSSWORD";
export const quizKinds: QuizKind[] = ["QUIZ", "TEST", "EXAM", "CROSSWORD"];
export type QuizSettings = { kind: QuizKind; maxAttempts: number | null };

export function quizQuestionLimit(kind: QuizKind) {
  return kind === "EXAM" ? MAX_EXAM_QUESTIONS : kind === "CROSSWORD" ? MAX_CROSSWORD_WORDS : MAX_QUIZ_QUESTIONS;
}

/** Undefined when the body leaves the settings out (older clients); null when they are invalid. */
export function parseQuizSettings(input: unknown): QuizSettings | null | undefined {
  if (!isRecord(input) || (!("kind" in input) && !("maxAttempts" in input))) return undefined;
  const kind = input.kind ?? "QUIZ";
  const maxAttempts = input.maxAttempts ?? null;
  if (typeof kind !== "string" || !quizKinds.includes(kind as QuizKind)) return null;
  if (maxAttempts !== null && (typeof maxAttempts !== "number" || !Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > MAX_QUIZ_ATTEMPTS)) return null;
  return { kind: kind as QuizKind, maxAttempts };
}

/** A toets or examen needs a pass mark; a crossword holds only words, other kinds none; the number of questions depends on the kind. */
export function validQuizSettings(settings: QuizSettings, minimumScore: number | null, questions: AuthorQuizQuestion[]) {
  if ((settings.kind === "TEST" || settings.kind === "EXAM") && minimumScore === null) return false;
  if (questions.length > quizQuestionLimit(settings.kind)) return false;
  const words = questions.filter((question) => question.type === "WORD").length;
  return settings.kind === "CROSSWORD" ? words === questions.length && words >= MIN_CROSSWORD_WORDS : words === 0;
}

/** What a learner sees: never the correct answers. */
export type QuizQuestion = { type?: QuizQuestionType; prompt: string; options: string[] };
/** Without a type a question is SINGLE, as before LMS-133. */
export type AuthorQuizQuestion =
  | { type?: "SINGLE"; prompt: string; options: string[]; correctIndex: number }
  | { type: "TRUE_FALSE"; prompt: string; options: string[]; correctIndex: number }
  | { type: "MULTIPLE"; prompt: string; options: string[]; correctIndexes: number[] }
  | { type: "OPEN"; prompt: string; modelAnswer: string | null }
  | { type: "WORD"; prompt: string; word: string };
export type QuizResult = { score: number; totalQuestions: number; passed?: boolean; pendingReview?: boolean };

/** One answer per question: an option index, a list of option indexes or a text. */
export type QuizAnswer = number | number[] | string;
export type GradedQuizAnswer = { answer: QuizAnswer; correct: boolean | null };

export function quizQuestionType(question: { type?: QuizQuestionType }): QuizQuestionType {
  return question.type ?? "SINGLE";
}

/** Stored row shape (QuizQuestion table) for an author question. */
export function quizQuestionRow(question: AuthorQuizQuestion) {
  const type = quizQuestionType(question);
  if (question.type === "OPEN") {
    return { type, prompt: question.prompt, options: [], correctIndex: 0, correctIndexes: [], modelAnswer: question.modelAnswer };
  }
  if (question.type === "WORD") {
    return { type, prompt: question.prompt, options: [], correctIndex: 0, correctIndexes: [], modelAnswer: question.word };
  }
  if (question.type === "MULTIPLE") {
    return { type, prompt: question.prompt, options: question.options, correctIndex: question.correctIndexes[0] ?? 0, correctIndexes: question.correctIndexes, modelAnswer: null };
  }
  return { type, prompt: question.prompt, options: question.options, correctIndex: question.correctIndex, correctIndexes: [], modelAnswer: null };
}

/** Author question from a stored row; SINGLE keeps its original three fields. */
export function authorQuizQuestion(row: {
  type: QuizQuestionType; prompt: string; options: string[]; correctIndex: number; correctIndexes: number[]; modelAnswer: string | null;
}): AuthorQuizQuestion {
  if (row.type === "OPEN") return { type: "OPEN", prompt: row.prompt, modelAnswer: row.modelAnswer };
  if (row.type === "WORD") return { type: "WORD", prompt: row.prompt, word: row.modelAnswer ?? "" };
  if (row.type === "MULTIPLE") return { type: "MULTIPLE", prompt: row.prompt, options: row.options, correctIndexes: row.correctIndexes };
  if (row.type === "TRUE_FALSE") return { type: "TRUE_FALSE", prompt: row.prompt, options: row.options, correctIndex: row.correctIndex };
  return { prompt: row.prompt, options: row.options, correctIndex: row.correctIndex };
}

export function parseQuizMinimumScore(input: unknown): number | null | undefined {
  if (!isRecord(input) || !("minimumScore" in input)) return undefined;
  const score = input.minimumScore;
  if (score === null) return null;
  return typeof score === "number" && Number.isInteger(score) && score >= 1 && score <= 100
    ? score
    : undefined;
}

export function sameQuizSelections(first: number[], second: number[]): boolean {
  return first.length === second.length && first.every((answer, index) => answer === second[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function quizText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text && [...text].length <= max && !/[\u0000-\u001f\u007f-\u009f\p{Cs}]/u.test(text)
    ? text
    : null;
}

function parseOptions(value: unknown, min: number, max: number) {
  if (!Array.isArray(value) || value.length < min || value.length > max) return null;
  const options: string[] = [];
  for (const inputOption of value) {
    const option = quizText(inputOption, MAX_QUIZ_OPTION_LENGTH);
    if (!option || options.includes(option)) return null;
    options.push(option);
  }
  return options;
}

const isIndex = (value: unknown, length: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length;

function sameKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

function parseQuestion(question: unknown): AuthorQuizQuestion | null {
  if (!isRecord(question)) return null;
  const type = question.type ?? "SINGLE";
  if (typeof type !== "string" || (type !== "WORD" && !quizQuestionTypes.includes(type as QuizQuestionType))) return null;
  const typed = "type" in question ? ["type"] : [];
  const prompt = quizText(question.prompt, MAX_QUIZ_PROMPT_LENGTH);
  if (!prompt) return null;

  if (type === "OPEN") {
    if (!sameKeys(question, [...typed, "prompt", "modelAnswer"])) return null;
    if (question.modelAnswer === null) return { type, prompt, modelAnswer: null };
    if (typeof question.modelAnswer !== "string") return null;
    const trimmed = question.modelAnswer.trim();
    if (!trimmed) return { type, prompt, modelAnswer: null };
    if ([...trimmed].length > MAX_QUIZ_MODEL_ANSWER_LENGTH || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(trimmed)) return null;
    return { type, prompt, modelAnswer: trimmed };
  }

  if (type === "WORD") {
    if (!sameKeys(question, [...typed, "prompt", "word"])) return null;
    const word = parseCrosswordWord(question.word);
    return word ? { type, prompt, word } : null;
  }

  if (type === "MULTIPLE") {
    if (!sameKeys(question, [...typed, "prompt", "options", "correctIndexes"])) return null;
    const options = parseOptions(question.options, 2, MAX_QUIZ_OPTIONS);
    const indexes = question.correctIndexes;
    if (!options || !Array.isArray(indexes) || indexes.length < 1 || !indexes.every((index) => isIndex(index, options.length))) return null;
    if (new Set(indexes).size !== indexes.length) return null;
    return { type, prompt, options, correctIndexes: [...(indexes as number[])].sort((a, b) => a - b) };
  }

  if (!sameKeys(question, [...typed, "prompt", "options", "correctIndex"])) return null;
  const options = type === "TRUE_FALSE" ? parseOptions(question.options, 2, 2) : parseOptions(question.options, 2, MAX_QUIZ_OPTIONS);
  if (!options || !isIndex(question.correctIndex, options.length)) return null;
  return type === "TRUE_FALSE"
    ? { type, prompt, options, correctIndex: question.correctIndex }
    : { prompt, options, correctIndex: question.correctIndex };
}

export function parseQuizDefinition(input: unknown): AuthorQuizQuestion[] | null {
  if (!isRecord(input) || !Array.isArray(input.questions) ||
    Object.keys(input).some((key) => !["questions", "minimumScore", "kind", "maxAttempts"].includes(key)) ||
    ("minimumScore" in input && parseQuizMinimumScore(input) === undefined) ||
    parseQuizSettings(input) === null) return null;
  if (input.questions.length === 0 || input.questions.length > MAX_EXAM_QUESTIONS) return null;

  const questions: AuthorQuizQuestion[] = [];
  for (const question of input.questions) {
    const parsed = parseQuestion(question);
    if (!parsed) return null;
    questions.push(parsed);
  }
  return questions;
}

/** Grades each answer; open answers stay null until a teacher checks them. Null when an answer does not fit its question. */
export function gradeQuizAnswers(questions: AuthorQuizQuestion[], answers: QuizAnswer[]): GradedQuizAnswer[] | null {
  if (questions.length === 0 || answers.length !== questions.length) return null;
  const graded: GradedQuizAnswer[] = [];
  for (const [index, question] of questions.entries()) {
    const answer = answers[index];
    if (answer === undefined) return null;
    if (question.type === "WORD") {
      // Empty squares are allowed: an unfinished word simply counts as wrong.
      if (typeof answer !== "string" || [...answer].length > MAX_CROSSWORD_WORD_LENGTH * 2) return null;
      graded.push({ answer: crosswordLetters(answer).join(""), correct: sameCrosswordWord(answer, question.word) });
    } else if (question.type === "OPEN") {
      if (typeof answer !== "string") return null;
      const text = answer.trim();
      if (!text || [...text].length > MAX_QUIZ_OPEN_ANSWER_LENGTH) return null;
      graded.push({ answer: text, correct: null });
    } else if (question.type === "MULTIPLE") {
      if (!Array.isArray(answer) || answer.length === 0 || !answer.every((value) => isIndex(value, question.options.length))) return null;
      if (new Set(answer).size !== answer.length) return null;
      const chosen = [...answer].sort((a, b) => a - b);
      graded.push({ answer: chosen, correct: sameQuizSelections(chosen, question.correctIndexes) });
    } else {
      if (!isIndex(answer, question.options.length)) return null;
      graded.push({ answer, correct: answer === question.correctIndex });
    }
  }
  return graded;
}

export function quizScore(graded: GradedQuizAnswer[]) {
  return graded.filter((item) => item.correct === true).length;
}

/** Issue #66: een vraag zoals ze was toen de leerling de quiz maakte. */
export type QuizQuestionSnapshot = {
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctIndexes: number[];
  modelAnswer: string | null;
};

const snapshotTypes: readonly QuizQuestionType[] = ["SINGLE", "MULTIPLE", "TRUE_FALSE", "OPEN", "WORD"];

export function quizQuestionSnapshot(rows: readonly QuizQuestionSnapshot[]): QuizQuestionSnapshot[] {
  return rows.map(({ type, prompt, options, correctIndex, correctIndexes, modelAnswer }) => ({
    type, prompt, options: [...options], correctIndex, correctIndexes: [...correctIndexes], modelAnswer,
  }));
}

/** Leest de opgeslagen kopie; null als ze ontbreekt of beschadigd is (dan geldt de huidige quiz). */
export function parseQuizQuestionSnapshot(value: unknown): QuizQuestionSnapshot[] | null {
  if (!Array.isArray(value)) return null;
  const rows: QuizQuestionSnapshot[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const { type, prompt, options, correctIndex, correctIndexes, modelAnswer } = item;
    if (
      typeof type !== "string" || !snapshotTypes.includes(type as QuizQuestionType) ||
      typeof prompt !== "string" ||
      !Array.isArray(options) || !options.every((option) => typeof option === "string") ||
      !Number.isInteger(correctIndex) ||
      !Array.isArray(correctIndexes) || !correctIndexes.every((index) => Number.isInteger(index)) ||
      (modelAnswer !== null && typeof modelAnswer !== "string")
    ) return null;
    rows.push({
      type: type as QuizQuestionType, prompt, options: options as string[], correctIndex: correctIndex as number,
      correctIndexes: correctIndexes as number[], modelAnswer: modelAnswer as string | null,
    });
  }
  return rows;
}
