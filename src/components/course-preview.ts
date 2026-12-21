import { StatusBadge } from "./status-badge.ts";
import { interfaceLocale, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, type ReactNode } from "react";
import type { CoursePreview, CoursePreviewLesson } from "../lib/course-preview-core.ts";
import { isTextLesson, parseLessonUrl } from "../lib/lesson-core.ts";
import { LessonUploadView } from "./lesson-upload-view.ts";
import { PublicStatePage } from "./auth-layout.ts";
import { KStateCard } from "./kademe-ui.ts";
import { UiIcon } from "./ui-icon.ts";

type PreviewLanguage = InterfaceLanguage | "en";

function previewText(language: PreviewLanguage) {
  return (english: string, dutch: string, turkish: string) => language === "en" ? english : language === "tr" ? turkish : dutch;
}

function lessonContent(lesson: CoursePreviewLesson, language: PreviewLanguage, quizCourseId?: string, courseId = quizCourseId): ReactNode {
  const t = previewText(language);
  if (lesson.upload && courseId) return h(LessonUploadView, { courseId, lessonId: lesson.id, upload: lesson.upload, language: language === "tr" ? "tr" : "nl" });
  if (lesson.type === "TASK" && quizCourseId) {
    return h("a", {
      className: "preview-resource-link",
      href: `/learn/courses/${encodeURIComponent(quizCourseId)}/tasks/${encodeURIComponent(lesson.id)}`,
    }, t("Open task", "Taak openen", "Görevi aç"));
  }
  if (isTextLesson(lesson.type)) {
    const text = lesson.content !== null && "text" in lesson.content
      ? lesson.content.text
      : null;
    return text === null || text.trim().length === 0
      ? h("p", { className: "preview-placeholder" }, t("Content not configured", "Geen lesinhoud beschikbaar", "Ders içeriği yok"))
      : h("p", { className: "preview-text" }, text);
  }

  if (lesson.type === "QUIZ") {
    if (lesson.quizConfigured && quizCourseId) {
      return h("a", {
        className: "preview-resource-link",
        href: `/learn/courses/${encodeURIComponent(quizCourseId)}/quizzes/${encodeURIComponent(lesson.id)}`,
      }, t("Start quiz", "Quiz maken", "Testi yap"));
    }
    if (lesson.quizConfigured) return h("p", { className: "preview-placeholder" }, t("Quiz configured.", "Quiz ingesteld.", "Test yapılandırıldı."));
    return h("p", { className: "preview-placeholder" }, t("Quiz configuration is not available yet.", "Deze toets is nog niet beschikbaar.", "Bu test henüz kullanılamıyor."));
  }

  const url = lesson.content !== null && "url" in lesson.content
    ? lesson.content.url
    : null;
  if (url === null || url.trim().length === 0) {
    return h("p", { className: "preview-placeholder" }, t("Resource not configured", "Geen bron beschikbaar", "Kaynak yok"));
  }
  const parsed = parseLessonUrl(url);
  if (!parsed.valid || parsed.value === null) {
    return h("p", { className: "preview-placeholder" }, t("Resource unavailable", "Bron niet beschikbaar", "Kaynak kullanılamıyor"));
  }

  const hostname = new URL(parsed.value).hostname;
  return h("div", { className: "preview-resource" },
    h("p", { className: "preview-resource-host" }, hostname),
    h("a", {
      href: parsed.value,
      target: "_blank",
      rel: "noopener noreferrer",
      referrerPolicy: "no-referrer",
      className: "preview-resource-link",
    }, t(`Open ${lesson.type.toLowerCase()} resource ↗`, "Open bron ↗", "Kaynağı aç ↗")),
  );
}

/** Kademe 2.0 (v1.4.11): de inhoud van één les voor het lesscherm (tekst, upload of link). */
export function LessonContentBody({ lesson, courseId, language }: { lesson: CoursePreviewLesson; courseId: string; language: InterfaceLanguage }) {
  return lessonContent(lesson, language, courseId, courseId);
}

export function CoursePreviewUnavailable({ language = "en" }: { language?: PreviewLanguage } = {}) {
  const t = previewText(language);
  return h(PublicStatePage, { language: language === "tr" ? "tr" : "nl", showLogin: false },
    h(KStateCard, {
      illustration: "locked",
      headingLevel: 1,
      titleId: "preview-unavailable-title",
      title: t("Preview unavailable", "Voorbeeld niet beschikbaar", "Önizleme kullanılamıyor"),
      text: t("This preview is not available for your account.", "Dit voorbeeld is niet beschikbaar voor je account.", "Bu önizleme hesabınız için kullanılamıyor."),
      action: h("a", { className: "k-auth-primary", href: "/" }, h(UiIcon, { name: "home" }), h("span", null, t("Go to the start page", "Naar de startpagina", "Ana sayfaya dön"))),
      help: t("Is this your course? Sign in with the account of your school.", "Is het jouw cursus? Meld je aan met het account van je school.", "Bu senin kursun mu? Okulunun hesabıyla oturum aç."),
    }),
  );
}

export function CoursePreviewView({ course, language = "en" }: { course: CoursePreview; language?: PreviewLanguage }) {
  const t = previewText(language);
  const isDraft = course.status === "DRAFT";
  const publishedDate = course.publishedAt === null ? null : new Date(course.publishedAt);

  return h("main", { className: "preview-shell" },
    h("a", {
      className: "preview-back-link",
      href: `/admin/courses/${encodeURIComponent(course.id)}`,
    }, t("← Back to Course Builder", "← Terug naar cursusbeheer", "← Kurs yönetimine dön")),
    h("header", { className: "preview-header" },
      h("div", { className: "preview-course-copy" },
        h("p", { className: "preview-eyebrow" }, t("Course preview", "Cursusvoorbeeld", "Kurs önizlemesi")),
        h("h1", null, course.title),
        course.description === null ? null : h("p", { className: "preview-description" }, course.description),
      ),
      h("div", { className: "preview-state" },
        h(StatusBadge, { tone: isDraft ? "neutral" : "positive" },
          isDraft ? t("Draft preview", "Conceptvoorbeeld", "Taslak önizleme") : t("Published", "Gepubliceerd", "Yayımlandı")),
        isDraft
          ? h("p", { className: "preview-draft-notice" }, t("This course is not published yet.", "Deze cursus is nog niet gepubliceerd.", "Bu kurs henüz yayımlanmadı."))
          : publishedDate === null
            ? null
            : h("p", { className: "preview-published-at" },
                t("Published ", "Gepubliceerd op ", "Yayınlanma tarihi "),
                h("time", { dateTime: publishedDate.toISOString() },
                  new Intl.DateTimeFormat(language === "en" ? undefined : interfaceLocale(language), { dateStyle: "medium", timeStyle: "short" }).format(publishedDate),
                ),
              ),
      ),
    ),
    h(CourseContentView, { modules: course.modules, courseId: course.id, language }),
  );
}

const learnerLessonTypes: Record<CoursePreviewLesson["type"], string> = {
  TEXT: "Tekst",
  VIDEO: "Video",
  PDF: "Document",
  IMAGE: "Afbeelding",
  LINK: "Link",
  QUIZ: "Quiz",
  TASK: "Taak",
};

const turkishLessonTypes: Record<CoursePreviewLesson["type"], string> = {
  TEXT: "Metin", VIDEO: "Video", PDF: "Belge", IMAGE: "Görsel", LINK: "Bağlantı", QUIZ: "Test", TASK: "Görev",
};

export function CourseContentView({
  modules,
  language = "en",
  quizCourseId,
  courseId,
  renderLessonProgress,
}: {
  modules: CoursePreview["modules"];
  language?: PreviewLanguage;
  quizCourseId?: string;
  courseId?: string;
  renderLessonProgress?: (lesson: CoursePreviewLesson) => ReactNode;
}) {
  const t = previewText(language);
  return h("section", { className: "preview-content", "aria-labelledby": "preview-content-title" },
    h("h2", { id: "preview-content-title" }, t("Course contents", "Cursusinhoud", "Kurs içeriği")),
    modules.length === 0
      ? h("p", { className: "preview-placeholder preview-empty-course" }, t("No modules have been added yet.", "Deze cursus heeft nog geen modules.", "Bu kursa henüz modül eklenmedi."))
      : h("ol", { className: "preview-module-list" }, modules.map((courseModule, moduleIndex) =>
          h("li", { key: courseModule.id },
            h("section", { className: "preview-module", "aria-labelledby": `preview-module-${courseModule.id}` },
              h("h3", { id: `preview-module-${courseModule.id}` },
                h("span", { className: "preview-index" }, `${t("Module", "Module", "Modül")} ${moduleIndex + 1}`),
                courseModule.title,
              ),
              courseModule.description === null ? null : h("p", { className: "preview-module-description" }, courseModule.description),
              courseModule.lessons.length === 0
                ? h("p", { className: "preview-placeholder" }, t("No lessons have been added to this module yet.", "Deze module heeft nog geen lessen.", "Bu modüle henüz ders eklenmedi."))
                : h("ol", { className: "preview-lesson-list" }, courseModule.lessons.map((lesson, lessonIndex) =>
                    h("li", { key: lesson.id },
                      h("article", {
                        className: "preview-lesson",
                        id: quizCourseId ? `lesson-${lesson.id}` : undefined,
                        tabIndex: quizCourseId ? -1 : undefined,
                      },
                        h("div", { className: "preview-lesson-heading" },
                          h("h4", null, lesson.title),
                          h("span", { className: "preview-type" }, t(lesson.type, learnerLessonTypes[lesson.type], turkishLessonTypes[lesson.type])),
                        ),
                        h("p", { className: "preview-lesson-index" }, `${t("Lesson", "Les", "Ders")} ${lessonIndex + 1}`),
                        lessonContent(lesson, language, quizCourseId, courseId),
                        renderLessonProgress?.(lesson),
                      ),
                    ),
                  )),
            ),
          ),
        )),
  );
}
