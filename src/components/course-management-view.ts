import { CourseSectionTabs } from "./course-section-tabs.ts";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, Fragment, type ReactNode } from "react";
import type { Course } from "../lib/course-core.ts";

export function displayDate(value: Date, language: InterfaceLanguage = "nl"): string {
  return new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "UTC" }).format(value);
}

export function CourseStatusBadge({ status, language = "nl" }: { status: Course["status"]; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  const statusClass = status === "PUBLISHED" ? "is-published" : "is-draft";
  return h("span", { className: `admin-status-badge ${statusClass}` }, status === "PUBLISHED" ? t("Gepubliceerd", "Yayımlandı") : t("Concept", "Taslak"));
}

export function CourseManagementPageHeader({
  title,
  eyebrow,
  actions,
}: {
  title: string;
  eyebrow?: string;
  actions?: ReactNode;
}) {
  return h("header", { className: "admin-page-header" },
    h("div", null,
      eyebrow ? h("p", { className: "admin-eyebrow" }, eyebrow) : null,
      h("h1", null, title),
    ),
    actions ? h("div", { className: "course-actions" }, actions) : null,
  );
}

export function CreateCoursePageView({ form, language = "nl" }: { form: ReactNode; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  return h("div", { className: "admin-page course-create-page" },
    h("a", { className: "back-link", href: "/admin/courses" }, t("← Terug naar cursussen", "← Kurslara dön")),
    h(CourseManagementPageHeader, { title: t("Cursus aanmaken", "Kurs oluştur"), eyebrow: t("Cursussen", "Kurslar") }),
    h("section", { className: "course-form-card", "aria-label": t("Cursusgegevens invoeren", "Kurs bilgilerini girin") }, form),
  );
}

export function CourseManagementDetailView({
  course,
  form,
  deleteControl,
  builder,
  catalogControl,
  awardControl,
  language = "nl",
}: {
  course: Course;
  form?: ReactNode;
  deleteControl?: ReactNode;
  builder?: ReactNode;
  catalogControl?: ReactNode;
  awardControl?: ReactNode;
  language?: InterfaceLanguage;
}) {
  const t = interfaceText(language);
  const publishedAt = course.publishedAt?.toISOString() ?? null;
  const published = course.status === "PUBLISHED";
  return h("div", { className: "admin-page course-detail-page" },
    h("a", { className: "back-link", href: "/admin/courses" }, t("← Terug naar cursussen", "← Kurslara dön")),
    h("header", { className: "course-detail-header" },
      h("div", { className: "course-detail-title" },
        h("h1", null, course.title),
        h(CourseStatusBadge, { status: course.status, language }),
        course.description ? h("p", { className: "course-description-text" }, course.description) : null,
      ),
      h("div", { className: "course-actions" },
        h("a", {
          className: "secondary-action",
          href: `/courses/${encodeURIComponent(course.id)}/preview`,
        }, t("Voorbeeld bekijken", "Önizlemeyi aç")),
        !published && builder ? h("a", { className: "primary-action", href: "#course-publishing-heading" }, t("Naar publicatie", "Yayımlamaya git")) : null,
      ),
    ),
    h(CourseSectionTabs, {
      label: t("Cursusbeheer", "Kurs yönetimi"),
      sections: [
        ...(builder ? [{ id: "course-content-heading", label: t("Inhoud", "İçerik"), content: builder }] : []),
        { id: "course-settings-heading", label: t("Instellingen", "Ayarlar"), content: h(Fragment, null,
          h("section", { className: "course-settings", "aria-labelledby": "course-settings-heading" },
            h("h2", { className: "section-heading", id: "course-settings-heading", tabIndex: -1 }, t("Instellingen", "Ayarlar")),
            h("dl", { className: "course-date-meta" },
              h("div", null,
                h("dt", null, t("Laatst gewijzigd", "Son değişiklik")),
                h("dd", null, h("time", { dateTime: course.updatedAt.toISOString() }, displayDate(course.updatedAt, language))),
              ),
              publishedAt ? h("div", null,
                h("dt", null, t("Gepubliceerd op", "Yayınlanma tarihi")),
                h("dd", null, h("time", { dateTime: publishedAt }, displayDate(course.publishedAt!, language))),
              ) : null,
            ),
            form,
          ),
          catalogControl,
          awardControl,
        ) },
        ...(published ? [{ id: "course-participants-heading", label: t("Deelnemers", "Katılımcılar"), content:
          h("section", { className: "course-description-panel", "aria-labelledby": "course-participants-heading" },
            h("h2", { id: "course-participants-heading", tabIndex: -1 }, t("Deelnemers", "Katılımcılar")),
            h("div", { className: "course-participant-actions" },
              h("a", { className: "secondary-action", href: `/admin/courses/${encodeURIComponent(course.id)}/assignments` }, t("Toewijzingen", "Atamalar")),
              h("a", { className: "secondary-action", href: `/admin/courses/${encodeURIComponent(course.id)}/progress` }, t("Leervoortgang", "Öğrenme ilerlemesi")),
            ),
          ),
        }] : []),
        { id: "danger-zone-heading", label: t("Verwijderen", "Sil"), content:
          h("section", { className: "danger-zone", "aria-labelledby": "danger-zone-heading" },
            h("div", null,
              h("p", { className: "admin-eyebrow" }, t("Definitief", "Kalıcı işlem")),
              h("h2", { id: "danger-zone-heading", tabIndex: -1 }, t("Cursus verwijderen", "Kursu sil")),
              published
                ? h("p", { className: "danger-zone-note" }, t("Zet de cursus eerst offline. Daarna verschijnt hier de optie om de cursus definitief te verwijderen.", "Önce kursu yayından kaldırın. Ardından kalıcı olarak silme seçeneği burada görünür."))
                : h("p", { className: "danger-zone-note" }, t("Bij verwijderen verdwijnen de cursus en alle modules en lessen definitief.", "Kurs, tüm modülleri ve dersleriyle birlikte kalıcı olarak silinir.")),
            ),
            published && builder
              ? h("div", { className: "danger-zone-actions" },
                  h("a", { className: "secondary-action", href: "#course-publishing-heading" }, t("Naar offline zetten", "Yayından kaldırmaya git")),
                )
              : null,
            deleteControl,
          ),
        },
      ],
    }),
  );
}
