import type { LearnerQuiz, QuizSubmission } from "./learner-quiz-core.ts";
import { MAX_QUIZ_OPEN_ANSWER_LENGTH, quizQuestionType } from "./quiz-core.ts";

/**
 * LMS-188 (#267): answers of a running attempt, kept in the tab (sessionStorage) so a refresh, a lost connection or
 * an expired session does not wipe them. The key holds the learner, so the next pupil on the same computer never
 * sees them; the fingerprint drops a draft once the teacher changed the questions.
 */
export type QuizDraftAnswer = number | number[] | string | null;
export type QuizDraft = {
  current: number;
  answers: QuizDraftAnswer[];
  cells: Record<string, string>;
  /** Kept so that sending again after a lost reply counts as the same attempt. */
  submission: QuizSubmission | null;
};

export function quizDraftKey(userId: string, lessonId: string) {
  return `kademe-quiz:${userId}:${lessonId}`;
}

export function quizFingerprint(quiz: LearnerQuiz) {
  return JSON.stringify([quiz.questions, quiz.crossword ?? null]);
}

export function serializeQuizDraft(quiz: LearnerQuiz, draft: QuizDraft, attemptsUsed: number) {
  return JSON.stringify({ fingerprint: quizFingerprint(quiz), attemptsUsed, ...draft });
}

function validAnswer(quiz: LearnerQuiz, index: number, value: unknown): value is QuizDraftAnswer {
  const question = quiz.questions[index]!;
  const type = quizQuestionType(question);
  const option = (item: unknown) => Number.isInteger(item) && (item as number) >= 0 && (item as number) < question.options.length;
  if (type === "OPEN") return typeof value === "string" && value.length <= MAX_QUIZ_OPEN_ANSWER_LENGTH;
  if (type === "MULTIPLE") return Array.isArray(value) && value.every(option);
  return value === null || option(value);
}

/** The stored draft, or null when it is damaged, belongs to other questions, or its attempt already counted. */
export function parseQuizDraft(raw: string | null, quiz: LearnerQuiz): QuizDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value.fingerprint !== quizFingerprint(quiz) || value.attemptsUsed !== (quiz.attempts?.used ?? 0)) return null;
    if (quiz.attempts && quiz.attempts.used >= quiz.attempts.max) return null;
    const { current, answers, cells, submission } = value;
    if (!Number.isInteger(current) || (current as number) < 0 || (current as number) >= quiz.questions.length) return null;
    if (!Array.isArray(answers) || answers.length !== quiz.questions.length) return null;
    if (!quiz.crossword && !answers.every((answer, index) => validAnswer(quiz, index, answer))) return null;
    if (typeof cells !== "object" || cells === null || !Object.values(cells).every((cell) => typeof cell === "string" && cell.length <= 4)) return null;
    return { current: current as number, answers, cells: cells as Record<string, string>, submission: (submission ?? null) as QuizSubmission | null };
  } catch {
    return null;
  }
}
