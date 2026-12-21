import { interfaceLocale, interfaceText, type InterfaceLanguage } from "./interface-language.ts";
import type { UiIconName } from "../components/ui-icon.ts";

/** v1.4.12 (#209): iconen met aantal lessen, quizzen en de beloning; gedeeld met de catalogus. */
export function courseMeta(course: { lessonCount: number; quizCount: number; awardKind: "BADGE" | "CERTIFICATE" | null }, language: InterfaceLanguage) {
  const t = interfaceText(language);
  const number = new Intl.NumberFormat(interfaceLocale(language));
  const meta: Array<{ icon: UiIconName; label: string }> = [
    { icon: "book", label: course.lessonCount === 1 ? t("1 les", "1 ders") : t(`${number.format(course.lessonCount)} lessen`, `${number.format(course.lessonCount)} ders`) },
  ];
  if (course.quizCount > 0) {
    meta.push({ icon: "quiz", label: course.quizCount === 1 ? t("1 quiz", "1 test") : t(`${number.format(course.quizCount)} quizzen`, `${number.format(course.quizCount)} test`) });
  }
  if (course.awardKind) meta.push({ icon: course.awardKind === "BADGE" ? "badge" : "certificate", label: course.awardKind === "BADGE" ? t("Badge", "Rozet") : t("Certificaat", "Sertifika") });
  return meta;
}
