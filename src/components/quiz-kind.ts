import type { interfaceText } from "@/lib/interface-language";
import type { QuizKind } from "@/lib/quiz-core";

/** LMS-134/135: school words for a quiz, toets (TEST), examen (EXAM) and kruiswoordraadsel (CROSSWORD). */
export function quizKindLabel(kind: QuizKind, t: ReturnType<typeof interfaceText>) {
  return kind === "EXAM" ? t("Examen", "Sınav")
    : kind === "TEST" ? t("Toets", "Yazılı")
      : kind === "CROSSWORD" ? t("Kruiswoordraadsel", "Bulmaca")
        : t("Quiz", "Test");
}
