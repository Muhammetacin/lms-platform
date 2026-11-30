import type { CourseAwardKind } from "../generated/prisma/enums.ts";
import { interfaceText, interfaceLocale, type InterfaceLanguage } from "./interface-language.ts";

export const awardLabels: Record<CourseAwardKind, string> = {
  BADGE: "Badge",
  CERTIFICATE: "Certificaat",
};

export function parseCourseAwardSetting(input: unknown): CourseAwardKind | null | undefined {
  if (typeof input !== "object" || input === null || Object.keys(input).length !== 1 || !("awardKind" in input)) {
    return undefined;
  }
  const { awardKind } = input;
  return awardKind === "BADGE" || awardKind === "CERTIFICATE" || awardKind === null ? awardKind : undefined;
}

export function formatAwardDate(date: Date, language: InterfaceLanguage = "nl") {
  return new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "long", timeZone: "UTC" }).format(date);
}

export function courseAwardLabel(kind: CourseAwardKind, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return kind === "BADGE" ? t(awardLabels.BADGE, "Rozet") : t(awardLabels.CERTIFICATE, "Sertifika");
}
