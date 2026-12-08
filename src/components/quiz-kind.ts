import type { interfaceText } from "@/lib/interface-language";
import type { QuizKind } from "@/lib/quiz-core";

/** LMS-134: school words for a quiz, toets (TEST) and examen (EXAM). */
export function quizKindLabel(kind: QuizKind, t: ReturnType<typeof interfaceText>) {
  return kind === "EXAM" ? t("Examen", "Sınav") : kind === "TEST" ? t("Toets", "Yazılı") : t("Quiz", "Test");
}
