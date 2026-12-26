import type { RichDoc } from "./lesson-rich-text.ts";
import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";
import { isTextLesson, lessonTypes, type LessonTypeValue } from "./lesson-core.ts";
import type { CourseBuilderData } from "./course-builder-core.ts";

const invalidTitleCharacters = /[\u0000-\u001f\u007f-\u009f\p{Cs}]/u;
const invalidTextCharacters = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Cs}]/u;

export const lessonTypeLabels: Record<LessonTypeValue, string> = {
  TEXT: "Tekst",
  VIDEO: "Video",
  PDF: "Document (PDF/Word)",
  IMAGE: "Afbeelding",
  LINK: "Link",
  QUIZ: "Quiz",
  TASK: "Taak",
};

export function isLessonType(value: unknown): value is LessonTypeValue {
  return typeof value === "string" && (lessonTypes as readonly string[]).includes(value);
}

export type ModuleDetails = { title: string; description: string | null };
export type Validated<T> = { valid: true; value: T } | { valid: false; error: string };

export function validateModuleDetails(title: string, description: string, language: InterfaceLanguage = "nl"): Validated<ModuleDetails> {
  const t = interfaceText(language);
  const normalizedTitle = title.trim();
  const normalizedDescription = description.trim();
  if (invalidTitleCharacters.test(title) || [...normalizedTitle].length < 2) {
    return { valid: false, error: t("Voer een moduletitel van minstens 2 tekens in.", "En az 2 karakterlik bir modül başlığı girin.") };
  }
  if ([...normalizedTitle].length > 160) {
    return { valid: false, error: t("Een moduletitel mag maximaal 160 tekens bevatten.", "Modül başlığı en fazla 160 karakter olabilir.") };
  }
  if (invalidTitleCharacters.test(description)) {
    return { valid: false, error: t("Verwijder ongeldige tekens uit de beschrijving.", "Açıklamadaki geçersiz karakterleri kaldırın.") };
  }
  if ([...normalizedDescription].length > 4000) {
    return { valid: false, error: t("Een beschrijving mag maximaal 4.000 tekens bevatten.", "Açıklama en fazla 4.000 karakter olabilir.") };
  }
  return {
    valid: true,
    value: { title: normalizedTitle, description: normalizedDescription || null },
  };
}

export function validateLessonTitle(title: string, language: InterfaceLanguage = "nl"): Validated<string> {
  const t = interfaceText(language);
  const normalized = title.trim();
  if (invalidTitleCharacters.test(title) || [...normalized].length < 2) {
    return { valid: false, error: t("Voer een lestitel van minstens 2 tekens in.", "En az 2 karakterlik bir ders başlığı girin.") };
  }
  if ([...normalized].length > 160) {
    return { valid: false, error: t("Een lestitel mag maximaal 160 tekens bevatten.", "Ders başlığı en fazla 160 karakter olabilir.") };
  }
  return { valid: true, value: normalized };
}

export function validateLessonType(value: unknown, language: InterfaceLanguage = "nl"): Validated<LessonTypeValue> {
  const t = interfaceText(language);
  return isLessonType(value)
    ? { valid: true, value }
    : { valid: false, error: t("Kies een geldig lestype.", "Geçerli bir ders türü seçin.") };
}

export function validateLessonText(value: string, language: InterfaceLanguage = "nl"): Validated<string | null> {
  const t = interfaceText(language);
  if (invalidTextCharacters.test(value)) {
    return { valid: false, error: t("Verwijder ongeldige controletekens uit de lesinhoud.", "Ders içeriğindeki geçersiz kontrol karakterlerini kaldırın.") };
  }
  const normalized = value.replace(/\r\n?/g, "\n");
  if ([...normalized].length > 100_000) {
    return { valid: false, error: t("Lesinhoud mag maximaal 100.000 tekens bevatten.", "Ders içeriği en fazla 100.000 karakter olabilir.") };
  }
  return { valid: true, value: normalized.trim().length === 0 ? null : normalized };
}

export type ValidatedUrl = { value: string | null; href: string | null; hostname: string | null };

export function validateLessonUrl(value: string, language: InterfaceLanguage = "nl"): Validated<ValidatedUrl> {
  const t = interfaceText(language);
  const normalized = value.trim();
  if (normalized.length === 0) {
    return { valid: true, value: { value: null, href: null, hostname: null } };
  }
  if ([...normalized].length > 2048 || invalidTitleCharacters.test(normalized)) {
    return { valid: false, error: t("Voer een geldige HTTPS-link met minder dan 2.048 tekens in.", "2.048 karakterden kısa, geçerli bir HTTPS bağlantısı girin.") };
  }
  try {
    const url = new URL(normalized);
    const authority = normalized.slice(normalized.indexOf(":") + 1).replace(/^\/\//, "").split(/[/?#]/, 1)[0] ?? "";
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || authority.includes("@")) {
      return { valid: false, error: t("Voer een HTTPS-link zonder gebruikersnaam of wachtwoord in.", "Kullanıcı adı veya parola içermeyen bir HTTPS bağlantısı girin.") };
    }
    return {
      valid: true,
      value: { value: url.href, href: url.href, hostname: url.hostname },
    };
  } catch {
    return { valid: false, error: t("Voer een geldige HTTPS-link in.", "Geçerli bir HTTPS bağlantısı girin.") };
  }
}

export type JsonRequestOptions = {
  method: "POST" | "PATCH" | "DELETE" | "PUT";
  credentials: "same-origin";
  headers: { "Content-Type": "application/json" };
  body: string;
};

function jsonRequest(method: JsonRequestOptions["method"], value: unknown): JsonRequestOptions {
  return {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  };
}

export function createModuleRequest(value: ModuleDetails): JsonRequestOptions {
  return jsonRequest("POST", { title: value.title, description: value.description });
}

export function updateModuleRequest(value: Partial<ModuleDetails>): JsonRequestOptions {
  const body: Partial<ModuleDetails> = {};
  if (Object.hasOwn(value, "title")) body.title = value.title;
  if (Object.hasOwn(value, "description")) body.description = value.description;
  return jsonRequest("PATCH", body);
}

export function moveModuleRequest(position: number): JsonRequestOptions {
  return jsonRequest("POST", { position });
}

/** Issue #66: confirmLearnerHistory pas na de waarschuwing over werk van leerlingen. */
export function deleteModuleRequest(confirmLearnerHistory = false): JsonRequestOptions {
  return jsonRequest("DELETE", confirmLearnerHistory ? { confirmLearnerHistory: true } : {});
}

export function createLessonRequest(title: string, type: LessonTypeValue): JsonRequestOptions {
  return jsonRequest("POST", { title, type });
}

export function updateLessonRequest(value: { title?: string; type?: LessonTypeValue }): JsonRequestOptions {
  const body: { title?: string; type?: LessonTypeValue } = {};
  if (Object.hasOwn(value, "title")) body.title = value.title;
  if (Object.hasOwn(value, "type")) body.type = value.type;
  return jsonRequest("PATCH", body);
}

export type LessonTypeChangeSaveResult<T> =
  | { kind: "confirmation-required"; proposedType: LessonTypeValue }
  | { kind: "saved"; result: T };

export async function saveLessonWithTypeChangeConfirmation<T>({
  currentType,
  nextType,
  hasConfiguredContent,
  confirmedType,
  save,
}: {
  currentType: LessonTypeValue;
  nextType: LessonTypeValue;
  hasConfiguredContent: boolean;
  confirmedType: LessonTypeValue | null;
  save: () => Promise<T>;
}): Promise<LessonTypeChangeSaveResult<T>> {
  if (hasConfiguredContent && nextType !== currentType && confirmedType !== nextType) {
    return { kind: "confirmation-required", proposedType: nextType };
  }
  return { kind: "saved", result: await save() };
}

export function cancelLessonTypeChange(currentType: LessonTypeValue) {
  return { type: currentType, proposedType: null } as const;
}

export function moveLessonRequest(position: number): JsonRequestOptions {
  return jsonRequest("POST", { position });
}

export function deleteLessonRequest(confirmLearnerHistory = false): JsonRequestOptions {
  return jsonRequest("DELETE", confirmLearnerHistory ? { confirmLearnerHistory: true } : {});
}

export function updateLessonContentRequest(
  value: { type: "TEXT"; text: string | null } | { type: "TEXT"; richText: RichDoc } | { type: "VIDEO" | "PDF" | "IMAGE" | "LINK"; url: string | null },
): JsonRequestOptions {
  return jsonRequest("PUT", "richText" in value ? { richText: value.richText } : value.type === "TEXT" ? { text: value.text } : { url: value.url });
}

export function publishCourseRequest(): JsonRequestOptions {
  return jsonRequest("POST", {});
}

export function unpublishCourseRequest(): JsonRequestOptions {
  return jsonRequest("DELETE", {});
}

export type BuilderErrorAction = "module" | "lesson" | "content" | "publish" | "unpublish";

const knownErrorCodes = new Set([
  "invalid_request",
  "course_not_found",
  "module_not_found",
  "lesson_not_found",
  "published_course_structure_locked",
  "course_module_management_unavailable",
  "quiz_content_not_available",
  "quiz_has_attempts",
  "lesson_builder_unavailable",
  "course_not_publishable",
  "course_publishing_unavailable",
  "unauthenticated",
  "forbidden",
  "authorization_unavailable",
]);

export function knownBuilderError(body: unknown): string | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const code = (body as Record<string, unknown>).error;
  return typeof code === "string" && knownErrorCodes.has(code) ? code : null;
}

export function builderApiErrorMessage(status: number, body: unknown, action: BuilderErrorAction, language: InterfaceLanguage = "nl"): string {
  const t = interfaceText(language);
  const code = knownBuilderError(body);
  if (status === 400 && code === "invalid_request") return t("Controleer de cursusinhoud en probeer opnieuw.", "Kurs içeriğini kontrol edip tekrar deneyin.");
  if (status === 401 || code === "unauthenticated") return t("Je sessie is verlopen. Meld je opnieuw aan.", "Oturumunuz sona erdi. Yeniden oturum açın.");
  if (status === 403 && code === "forbidden") return t("Je hebt geen toegang meer tot het beheer van deze cursus.", "Artık bu kursu yönetme izniniz yok.");
  if (status === 404 && code && ["course_not_found", "module_not_found", "lesson_not_found"].includes(code)) {
    return t("Deze cursusinhoud is niet meer beschikbaar. De pagina is vernieuwd.", "Bu kurs içeriği artık kullanılamıyor. Sayfa yenilendi.");
  }
  if (status === 409 && code === "published_course_structure_locked") {
    return t("Deze cursus is gepubliceerd. Je kunt alleen titels en lestekst verbeteren.", "Bu kurs yayımlandı. Yalnızca başlıkları ve ders metnini düzeltebilirsiniz.");
  }
  if (status === 409 && code === "quiz_content_not_available") {
    return t("Stel de quiz eerst in.", "Önce testi yapılandırın.");
  }
  if (status === 409 && code === "quiz_has_attempts") {
    return t("Leerlingen hebben deze quiz al gemaakt. Daarom kan het type niet meer veranderen. Maak een nieuwe les voor de andere inhoud.", "Öğrenciler bu testi zaten yaptı. Bu yüzden türü artık değiştirilemez. Diğer içerik için yeni bir ders oluşturun.");
  }
  if (status === 409 && code === "course_not_publishable") {
    return t("Los de punten hieronder op om de cursus te publiceren.", "Kursu yayımlamak için aşağıdaki sorunları giderin.");
  }
  if (status === 503 && code && [
    "course_module_management_unavailable",
    "lesson_builder_unavailable",
    "course_publishing_unavailable",
    "authorization_unavailable",
  ].includes(code)) {
    if (action === "unpublish") return t("Offline zetten is tijdelijk niet beschikbaar.", "Yayından kaldırma işlemi geçici olarak kullanılamıyor.");
    return action === "publish" ? t("Publiceren is tijdelijk niet beschikbaar.", "Yayımlama işlemi geçici olarak kullanılamıyor.") : t("Cursusinhoud is tijdelijk niet beschikbaar.", "Kurs içeriği geçici olarak kullanılamıyor.");
  }
  if (action === "unpublish") return t("De cursus kon niet offline worden gezet. Probeer opnieuw.", "Kurs yayından kaldırılamadı. Tekrar deneyin.");
  if (action === "publish") return t("Publiceren is mislukt. Probeer opnieuw.", "Kurs yayımlanamadı. Tekrar deneyin.");
  if (action === "module") return t("Opslaan van de module is mislukt. Probeer opnieuw.", "Modül kaydedilemedi. Tekrar deneyin.");
  if (action === "lesson") return t("Opslaan van de les is mislukt. Probeer opnieuw.", "Ders kaydedilemedi. Tekrar deneyin.");
  return t("Opslaan van de lesinhoud is mislukt. Probeer opnieuw.", "Ders içeriği kaydedilemedi. Tekrar deneyin.");
}

export type PublishIssueMessages = { messages: string[]; truncated: boolean };

function recordValue(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function mapPublishIssues(body: unknown, builder: CourseBuilderData, language: InterfaceLanguage = "nl"): PublishIssueMessages {
  const t = interfaceText(language);
  const response = recordValue(body);
  if (!response || response.error !== "course_not_publishable" || !Array.isArray(response.issues)) {
    return { messages: [t("Werk de cursusinhoud af om te publiceren.", "Yayımlamak için kurs içeriğini tamamlayın.")], truncated: false };
  }

  const moduleTitles = new Map(builder.modules.map((module) => [module.id, module.title]));
  const lessonTitles = new Map(builder.modules.flatMap((module) => module.lessons.map((lesson) => [lesson.id, lesson.title] as const)));
  const generic = t("Werk de cursusinhoud af om te publiceren.", "Yayımlamak için kurs içeriğini tamamlayın.");
  const messages = response.issues.map((unknownIssue) => {
    const issue = recordValue(unknownIssue);
    if (!issue || typeof issue.code !== "string") return generic;
    if (issue.code === "ai_approval_required") {
      return t("Deze cursus bevat AI-inhoud. Een schoolbeheerder moet de cursus eerst goedkeuren.", "Bu kurs yapay zekâ içeriği barındırıyor. Önce bir okul yöneticisinin kursu onaylaması gerekir.");
    }
    if (issue.code === "course_requires_module") return t("Voeg minstens één module toe.", "En az bir modül ekleyin.");
    if (issue.code === "module_order_invalid") return t("Controleer de volgorde van de modules.", "Modül sırasını kontrol edin.");
    if (issue.code === "module_requires_lesson" && typeof issue.moduleId === "string") {
      const title = moduleTitles.get(issue.moduleId);
      return title ? t(`Voeg minstens één les toe aan “${title}”.`, `“${title}” modülüne en az bir ders ekleyin.`) : generic;
    }
    if (issue.code === "lesson_order_invalid" && typeof issue.moduleId === "string") {
      const title = moduleTitles.get(issue.moduleId);
      return title ? t(`Controleer de volgorde van de lessen in “${title}”.`, `“${title}” modülündeki ders sırasını kontrol edin.`) : generic;
    }
    if (issue.code === "lesson_content_missing" && typeof issue.lessonId === "string") {
      const title = lessonTitles.get(issue.lessonId);
      return title ? t(`Voeg inhoud toe aan “${title}”.`, `“${title}” dersine içerik ekleyin.`) : generic;
    }
    if (issue.code === "quiz_not_configured" && typeof issue.lessonId === "string") {
      const title = lessonTitles.get(issue.lessonId);
      return title
        ? t(`Stel de quiz in of verwijder “${title}”. Voeg minstens één vraag toe in de quizbouwer.`, `“${title}” testini yapılandırın veya kaldırın. Test düzenleyicisinde en az bir soru ekleyin.`)
        : generic;
    }
    return generic;
  });

  return {
    messages: messages.length > 0 ? messages : [generic],
    truncated: response.truncated === true,
  };
}

export function lessonHasConfiguredContent(
  type: LessonTypeValue,
  content: { text: string | null } | { url: string | null } | null,
): boolean {
  if (type === "QUIZ" || content === null) return false;
  return isTextLesson(type) ? Boolean("text" in content && content.text?.trim()) : Boolean("url" in content && content.url?.trim());
}
