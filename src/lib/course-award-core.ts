import type { CourseAwardKind } from "../generated/prisma/enums.ts";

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

export function formatAwardDate(date: Date) {
  return new Intl.DateTimeFormat("nl-BE", { dateStyle: "long", timeZone: "UTC" }).format(date);
}
