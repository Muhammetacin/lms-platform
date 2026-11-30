import { createElement as h, type ReactNode } from "react";
import type { Course } from "../lib/course-core.ts";

export function displayDate(value: Date): string {
  return new Intl.DateTimeFormat("nl-BE", { dateStyle: "medium", timeZone: "UTC" }).format(value);
}

export function CourseStatusBadge({ status }: { status: Course["status"] }) {
  const statusClass = status === "PUBLISHED" ? "is-published" : "is-draft";
  return h("span", { className: `admin-status-badge ${statusClass}` }, status === "PUBLISHED" ? "Gepubliceerd" : "Concept");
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

export function CreateCoursePageView({ form }: { form: ReactNode }) {
  return h("div", { className: "admin-page course-create-page" },
    h("a", { className: "back-link", href: "/admin/courses" }, "← Terug naar cursussen"),
    h(CourseManagementPageHeader, { title: "Cursus aanmaken", eyebrow: "Cursussen" }),
    h("section", { className: "course-form-card", "aria-label": "Cursusgegevens invoeren" }, form),
  );
}

export function CourseManagementDetailView({
  course,
  form,
  deleteControl,
  builder,
  catalogControl,
  awardControl,
}: {
  course: Course;
  form?: ReactNode;
  deleteControl?: ReactNode;
  builder?: ReactNode;
  catalogControl?: ReactNode;
  awardControl?: ReactNode;
}) {
  const publishedAt = course.publishedAt?.toISOString() ?? null;
  const published = course.status === "PUBLISHED";
  return h("div", { className: "admin-page course-detail-page" },
    h("a", { className: "back-link", href: "/admin/courses" }, "← Terug naar cursussen"),
    h("header", { className: "course-detail-header" },
      h("div", { className: "course-detail-title" },
        h("h1", null, course.title),
        h(CourseStatusBadge, { status: course.status }),
        course.description ? h("p", { className: "course-description-text" }, course.description) : null,
      ),
      h("div", { className: "course-actions" },
        h("a", {
          className: "secondary-action",
          href: `/courses/${encodeURIComponent(course.id)}/preview`,
        }, "Voorbeeld bekijken"),
        !published && builder ? h("a", { className: "primary-action", href: "#course-publishing-heading" }, "Naar publicatie") : null,
      ),
    ),
    h("nav", { className: "course-section-nav", "aria-label": "Cursusbeheer" },
      builder ? h("a", { href: "#course-content-heading" }, "Inhoud") : null,
      h("a", { href: "#course-settings-heading" }, "Instellingen"),
      published ? h("a", { href: "#course-participants-heading" }, "Deelnemers") : null,
      h("a", { href: "#danger-zone-heading" }, "Verwijderen"),
    ),
    builder,
    h("section", { className: "course-settings", "aria-labelledby": "course-settings-heading" },
      h("h2", { className: "section-heading", id: "course-settings-heading", tabIndex: -1 }, "Instellingen"),
      h("dl", { className: "course-date-meta" },
        h("div", null,
          h("dt", null, "Laatst gewijzigd"),
          h("dd", null, h("time", { dateTime: course.updatedAt.toISOString() }, displayDate(course.updatedAt))),
        ),
        publishedAt ? h("div", null,
          h("dt", null, "Gepubliceerd op"),
          h("dd", null, h("time", { dateTime: publishedAt }, displayDate(course.publishedAt!))),
        ) : null,
      ),
      form,
    ),
    catalogControl,
    awardControl,
    published ? h("section", { className: "course-description-panel", "aria-labelledby": "course-participants-heading" },
      h("h2", { id: "course-participants-heading", tabIndex: -1 }, "Deelnemers"),
      h("div", { className: "course-participant-actions" },
        h("a", { className: "secondary-action", href: `/admin/courses/${encodeURIComponent(course.id)}/assignments` }, "Toewijzingen"),
        h("a", { className: "secondary-action", href: `/admin/courses/${encodeURIComponent(course.id)}/progress` }, "Leervoortgang"),
      ),
    ) : null,
    h("section", { className: "danger-zone", "aria-labelledby": "danger-zone-heading" },
      h("div", null,
        h("p", { className: "admin-eyebrow" }, "Definitief"),
        h("h2", { id: "danger-zone-heading", tabIndex: -1 }, "Cursus verwijderen"),
        published
          ? h("p", { className: "danger-zone-note" }, "Zet de cursus eerst offline. Daarna verschijnt hier de optie om de cursus definitief te verwijderen.")
          : h("p", { className: "danger-zone-note" }, "Bij verwijderen verdwijnen de cursus en alle modules en lessen definitief."),
      ),
      published && builder
        ? h("div", { className: "danger-zone-actions" },
            h("a", { className: "secondary-action", href: "#course-publishing-heading" }, "Naar offline zetten"),
          )
        : null,
      deleteControl,
    ),
  );
}
