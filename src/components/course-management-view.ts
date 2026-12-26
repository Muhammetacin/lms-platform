import { StatusBadge } from "./status-badge.ts";
import { KCrumbs, KPageHeader, KStatusText } from "./kademe-ui.ts";
import { CourseCover } from "./course-cover.ts";
import { UiIcon } from "./ui-icon.ts";
import { CourseSectionTabs } from "./course-section-tabs.ts";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, Fragment, type ReactNode } from "react";
import type { Course } from "../lib/course-core.ts";

export function displayDate(value: Date, language: InterfaceLanguage = "nl"): string {
  return new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeZone: "UTC" }).format(value);
}

export function CourseStatusBadge({ status, language = "nl" }: { status: Course["status"]; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  return h(StatusBadge, { tone: status === "PUBLISHED" ? "positive" : "neutral" }, status === "PUBLISHED" ? t("Gepubliceerd", "Yayımlandı") : t("Concept", "Taslak"));
}

export function CreateCoursePageView({ form, aiPanel = null, importPanel = null, language = "nl" }: { form: ReactNode; aiPanel?: ReactNode; importPanel?: ReactNode; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  return h("div", { className: "admin-page k-admin-page course-create-page" },
    h(KCrumbs, { label: t("Kruimelpad", "Konum"), items: [{ label: t("Cursussen", "Kurslar"), href: "/admin/courses" }, { label: t("Nieuwe cursus", "Yeni kurs") }] }),
    h(KPageHeader, {
      eyebrow: t("Cursus maken", "Kurs oluştur"),
      title: t("Nieuwe cursus", "Yeni kurs"),
      description: t("Vul de basis in. Modules en lessen voeg je daarna toe in de cursusbouwer.", "Temel bilgileri girin. Modülleri ve dersleri ardından kurs oluşturucuda eklersiniz."),
    }),
    aiPanel,
    importPanel,
    aiPanel || importPanel ? h("h2", { className: "course-create-manual-title" }, t("Of begin met een lege cursus", "Veya boş bir kursla başlayın")) : null,
    h("div", { className: "course-create-grid" },
      h("section", { className: "k-card course-form-card", "aria-label": t("Cursusgegevens invoeren", "Kurs bilgilerini girin") }, form),
      // v1.4.24 (#215c): het cursusbeeld komt vanzelf; dit is een voorbeeld van hoe het eruitziet.
      h("aside", { className: "k-card course-create-cover", "aria-labelledby": "course-create-cover-title" },
        h("h2", { id: "course-create-cover-title" }, t("Cursusbeeld", "Kurs görseli")),
        h(CourseCover, { courseId: "nieuwe-cursus", className: "course-create-cover-image" }),
        h("p", { className: "k-muted" }, t("Kleur en motief komen vanzelf uit de volgorde van je cursussen, zodat elke cursus herkenbaar is.", "Renk ve motif kurslarınızın sırasından kendiliğinden gelir; böylece her kurs tanınır.")),
      ),
    ),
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
  return h("div", { className: "admin-page k-admin-page course-detail-page" },
    h(KCrumbs, { label: t("Kruimelpad", "Konum"), items: [{ label: t("Cursussen", "Kurslar"), href: "/admin/courses" }, { label: course.title }] }),
    h("div", { className: "course-detail-hero" },
      h(CourseCover, { courseId: course.id, className: "course-detail-cover" }),
      h(KPageHeader, {
        eyebrow: t("Cursus", "Kurs"),
        title: course.title,
        description: h(Fragment, null,
          h(KStatusText, { status: published ? "done" : "todo", icon: published ? undefined : "pencil" }, published ? t("Gepubliceerd", "Yayımlandı") : t("Concept", "Taslak")),
          course.description ? h("span", { className: "course-description-text" }, course.description) : null,
        ),
        actions: h(Fragment, null,
          h("a", { className: "secondary-action ui-action-with-icon", href: `/courses/${encodeURIComponent(course.id)}/preview` }, h(UiIcon, { name: "view" }), t("Voorbeeld bekijken", "Önizlemeyi aç")),
          !published && builder ? h("a", { className: "primary-action", href: "#course-publishing-heading" }, t("Naar publicatie", "Yayımlamaya git")) : null,
        ),
      }),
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
          // UI-audit 2026-12: verwijderen staat als rood gevaarblok onderaan Instellingen, niet als eigen tabblad.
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
      ],
    }),
  );
}
