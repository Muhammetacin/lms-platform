import { interfaceNumber, interfaceText, type InterfaceLanguage } from "./interface-language.ts";

export type CourseProgress = { completed: number; total: number };

export const progressLabels = {
  notStarted: "Nog niet gestart",
  inProgress: "Bezig",
  completed: "Afgerond",
};

export function progressStatus({ completed, total }: CourseProgress, language: InterfaceLanguage = "nl") {
  const t = interfaceText(language);
  if (completed === 0) return t(progressLabels.notStarted, "Başlanmadı");
  return completed === total ? t(progressLabels.completed, "Tamamlandı") : t(progressLabels.inProgress, "Devam ediyor");
}

export function progressCount({ completed, total }: CourseProgress, language: InterfaceLanguage = "nl") {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  return t(
    `${format(completed)} van ${format(total)} ${total === 1 ? "les" : "lessen"} afgerond`,
    `${format(total)} dersten ${format(completed)} tanesi tamamlandı`,
  );
}
