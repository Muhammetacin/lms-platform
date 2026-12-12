import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";
import { isCourseId, type Course, type CourseStore } from "./course-core.ts";
import type { OrganizationPermission } from "./authorization-core.ts";
import type { TenantContext } from "./tenant-context-core.ts";

export type CourseDetailsInput = { title: string; description: string | null };
export type CourseDetailsValidation =
  | { valid: true; value: CourseDetailsInput }
  | { valid: false; errors: { title?: string; description?: string } };

const invalidTextCharacters = /[\u0000-\u001f\u007f-\u009f\p{Cs}]/u;

export function validateCourseDetails(title: string, description: string, language: InterfaceLanguage = "nl"): CourseDetailsValidation {
  const t = interfaceText(language);
  const normalizedTitle = title.trim();
  const normalizedDescription = description.trim();
  const errors: { title?: string; description?: string } = {};

  if (invalidTextCharacters.test(title) || [...normalizedTitle].length < 2) {
    errors.title = t("Vul een titel in met minstens 2 tekens.", "En az 2 karakterlik bir başlık girin.");
  } else if ([...normalizedTitle].length > 160) {
    errors.title = t("Een titel mag maximaal 160 tekens bevatten.", "Başlık en fazla 160 karakter olabilir.");
  }

  if (invalidTextCharacters.test(description)) {
    errors.description = t("Verwijder ongeldige tekens uit de beschrijving.", "Açıklamadaki geçersiz karakterleri kaldırın.");
  } else if ([...normalizedDescription].length > 4000) {
    errors.description = t("Een beschrijving mag maximaal 4.000 tekens bevatten.", "Açıklama en fazla 4.000 karakter olabilir.");
  }

  if (Object.keys(errors).length) return { valid: false, errors };
  return {
    valid: true,
    value: {
      title: normalizedTitle,
      description: normalizedDescription.length ? normalizedDescription : null,
    },
  };
}

export type CourseRequestOptions = {
  method: "POST" | "PATCH" | "DELETE";
  credentials: "same-origin";
  headers: { "Content-Type": "application/json" };
  body: string;
};

export function createCourseRequest(value: CourseDetailsInput): CourseRequestOptions {
  return {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: value.title, description: value.description }),
  };
}

export function updateCourseRequest(value: CourseDetailsInput): CourseRequestOptions {
  return {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: value.title, description: value.description }),
  };
}

/** Issue #66: bij leerlinghistoriek is de ingetypte cursustitel de tweede bevestiging. */
export function deleteCourseRequest(confirmTitle?: string): CourseRequestOptions {
  return {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: confirmTitle === undefined ? "{}" : JSON.stringify({ confirmTitle }),
  };
}

const knownErrors = new Set([
  "invalid_request",
  "course_not_found",
  "published_course_delete_forbidden",
  "course_management_unavailable",
  "unauthenticated",
  "forbidden",
  "authorization_unavailable",
]);

export function courseErrorCode(body: unknown): string | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const error = (body as Record<string, unknown>).error;
  return typeof error === "string" && knownErrors.has(error) ? error : null;
}

export function courseApiErrorMessage(status: number, body: unknown, action: "create" | "update" | "delete", language: InterfaceLanguage = "nl"): string {
  const t = interfaceText(language);
  const code = courseErrorCode(body);
  if (status === 400 && code === "invalid_request") return t("Controleer de cursusgegevens en probeer opnieuw.", "Kurs bilgilerini kontrol edip tekrar deneyin.");
  if (status === 403 && code === "forbidden") return t("Je hebt geen toegang meer tot het beheer van deze cursus.", "Artık bu kursu yönetme izniniz yok.");
  if (status === 404 && code === "course_not_found") return t("Deze cursus is niet meer beschikbaar. Ga terug naar Cursussen.", "Bu kurs artık kullanılamıyor. Kurslar sayfasına dönün.");
  if (status === 409 && code === "published_course_delete_forbidden" && action === "delete") {
    return t("Je kunt alleen conceptcursussen verwijderen.", "Yalnızca taslak kursları silebilirsiniz.");
  }
  if (status === 503 && (code === "course_management_unavailable" || code === "authorization_unavailable")) {
    return t("Cursusbeheer is tijdelijk niet beschikbaar.", "Kurs yönetimi geçici olarak kullanılamıyor.");
  }
  return action === "delete"
    ? t("Verwijderen is mislukt. Probeer opnieuw.", "Kurs silinemedi. Tekrar deneyin.")
    : t("Opslaan is mislukt. Probeer opnieuw.", "Kurs kaydedilemedi. Tekrar deneyin.");
}

export type CourseDetailDependencies = {
  requireTenantContext(): Promise<TenantContext>;
  requirePermission(organizationId: string, permission: OrganizationPermission): Promise<unknown>;
  store: Pick<CourseStore, "get">;
};

export type CourseDetailResult = { kind: "ok"; course: Course } | { kind: "not_found" };

/** Authorize and obtain the trusted tenant before validating or reading Course data. */
export async function loadManagedCourse(
  courseId: string,
  dependencies: CourseDetailDependencies,
): Promise<CourseDetailResult> {
  const tenant = await dependencies.requireTenantContext();
  await dependencies.requirePermission(tenant.organizationId, "MANAGE_COURSES");
  if (!isCourseId(courseId)) return { kind: "not_found" };
  const course = await dependencies.store.get(tenant.organizationId, courseId);
  return course ? { kind: "ok", course } : { kind: "not_found" };
}
