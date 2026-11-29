import { createElement as h, type ReactNode } from "react";
import type { Course } from "../lib/course-core.ts";
import type {
  AdminDashboardCounts,
  AdminPortalProfile,
} from "../lib/admin-portal-core.ts";
import type { OrganizationRole } from "../generated/prisma/enums.ts";
import { CourseStatusBadge, displayDate } from "./course-management-view.ts";

export function AccessUnavailableView() {
  return h("main", { className: "admin-unavailable" },
    h("section", { className: "admin-unavailable-card", "aria-labelledby": "access-unavailable-title" },
      h("p", { className: "admin-eyebrow" }, "LMS Platform"),
      h("h1", { id: "access-unavailable-title" }, "Geen toegang"),
      h("p", null, "Je account heeft geen toegang tot deze beheeromgeving."),
    ),
  );
}

export function AdminDataUnavailableView() {
  return h("section", { className: "admin-data-unavailable", role: "alert" },
    h("h1", null, "Beheer tijdelijk niet beschikbaar"),
    h("p", null, "Probeer het zo opnieuw."),
  );
}

export function AdminNavigationView({ pathname }: { pathname: string }) {
  const dashboardActive = pathname === "/admin" || pathname === "/admin/";
  const coursesActive = pathname === "/admin/courses" || pathname.startsWith("/admin/courses/");
  const employeesActive = pathname === "/admin/employees" || pathname.startsWith("/admin/employees/");
  const reportsActive = pathname === "/admin/reports" || pathname.startsWith("/admin/reports/");
  const teamsActive = pathname === "/admin/teams" || pathname.startsWith("/admin/teams/");

  return h("nav", { className: "admin-nav", "aria-label": "Beheer" },
    h("ul", null,
      h("li", null, h("a", {
        href: "/admin",
        className: dashboardActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": dashboardActive ? "page" : undefined,
      }, "Dashboard")),
      h("li", null, h("a", {
        href: "/admin/courses",
        className: coursesActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": coursesActive ? "page" : undefined,
      }, "Cursussen")),
      h("li", null, h("a", {
        href: "/admin/employees",
        className: employeesActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": employeesActive ? "page" : undefined,
      }, "Medewerkers")),
      h("li", null, h("a", {
        href: "/admin/teams",
        className: teamsActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": teamsActive ? "page" : undefined,
      }, "Teams")),
      h("li", null, h("a", {
        href: "/admin/reports",
        className: reportsActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": reportsActive ? "page" : undefined,
      }, "Rapportage")),
    ),
  );
}

export function LogoutButtonView({
  pending = false,
  errorMessage = null,
  label = "Sign out",
  pendingLabel = "Signing out…",
  onClick,
}: {
  pending?: boolean;
  errorMessage?: string | null;
  label?: string;
  pendingLabel?: string;
  onClick?(): void;
}) {
  return h("div", { className: "admin-logout" },
    h("button", { type: "button", onClick, disabled: pending }, pending ? pendingLabel : label),
    errorMessage ? h("p", { className: "admin-logout-error", role: "alert" }, errorMessage) : null,
  );
}

export function AdminShellView({
  profile,
  role,
  navigation,
  logoutControl,
  children,
}: {
  profile: AdminPortalProfile;
  role: OrganizationRole;
  navigation: ReactNode;
  logoutControl: ReactNode;
  children?: ReactNode;
}) {
  const displayName = profile.name?.trim() || profile.email;
  return h("div", { className: "admin-shell" },
    h("a", { className: "skip-link", href: "#admin-main" }, "Naar hoofdinhoud"),
    h("header", { className: "admin-header" },
      h("a", { className: "admin-brand", href: "/admin", "aria-label": "LMS Platform dashboard" },
        h("span", { className: "admin-brand-mark", "aria-hidden": true }, "L"),
        h("span", null, "LMS Platform"),
      ),
      h("div", { className: "admin-header-details" },
        h("div", { className: "admin-organization" },
          h("span", { className: "admin-header-label" }, "Organisatie"),
          h("strong", null, profile.organizationName),
        ),
        h("div", { className: "admin-user" },
          h("span", { className: "admin-user-name" }, displayName),
          h("span", { className: "admin-role" }, role),
        ),
      ),
    ),
    h("div", { className: "admin-layout" },
      h("aside", { className: "admin-sidebar", "aria-label": "Beheeromgeving" },
        h("p", { className: "admin-sidebar-label" }, "Werkruimte"),
        navigation,
        h("div", { className: "admin-sidebar-footer" }, logoutControl),
      ),
      h("main", { className: "admin-main", id: "admin-main", tabIndex: -1 }, children),
    ),
  );
}

export function AdminDashboardView({
  profile,
  counts,
}: {
  profile: AdminPortalProfile;
  counts: AdminDashboardCounts;
}) {
  const displayName = profile.name?.trim() || profile.email;
  const cards: Array<[string, string | number, string]> = [
    ["Organisatie", profile.organizationName, "admin-stat-organization"],
    ["Cursussen", counts.total, ""],
    ["Concept", counts.draft, ""],
    ["Gepubliceerd", counts.published, ""],
  ];

  return h("div", { className: "admin-page dashboard-page" },
    h("p", { className: "admin-eyebrow" }, "Dashboard"),
    h("h1", null, "Welkom terug"),
    h("p", { className: "admin-welcome-name" }, displayName),
    h("section", { className: "admin-stat-grid", "aria-label": "Cursusoverzicht van de organisatie" },
      cards.map(([label, value, className]) => h("article", {
        className: `admin-stat-card ${className}`.trim(),
        key: label,
      },
      h("h2", null, label),
      h("p", null, value),
      )),
    ),
  );
}

export function AdminCourseListView({ courses }: { courses: Course[] }) {
  return h("div", { className: "admin-page courses-page" },
    h("header", { className: "admin-page-header" },
      h("div", null,
        h("p", { className: "admin-eyebrow" }, "Beheer"),
        h("h1", null, "Cursussen"),
      ),
      h("a", { className: "primary-action", href: "/admin/courses/new" }, "Nieuwe cursus"),
    ),
    courses.length === 0
      ? h("section", { className: "admin-empty-state", "aria-labelledby": "empty-courses-title" },
          h("h2", { id: "empty-courses-title" }, "Er zijn nog geen cursussen."),
          h("p", null, "Maak je eerste cursus aan om lessen toe te voegen."),
          h("a", { className: "primary-action empty-state-action", href: "/admin/courses/new" }, "Cursus aanmaken"),
        )
      : h("ul", { className: "admin-course-list", "aria-label": "Cursussen" },
          courses.map((course) => {
            const publishedAt = course.publishedAt?.toISOString() ?? null;
            return h("li", { key: course.id },
              h("article", { className: "admin-course-row" },
                h("div", { className: "admin-course-title" }, h("h2", null, course.title)),
                h("dl", { className: "admin-course-meta" },
                  h("div", null,
                    h("dt", null, "Status"),
                    h("dd", null, h(CourseStatusBadge, { status: course.status })),
                  ),
                  h("div", null,
                    h("dt", null, "Laatst gewijzigd"),
                    h("dd", null, h("time", { dateTime: course.updatedAt.toISOString() }, displayDate(course.updatedAt))),
                  ),
                  h("div", null,
                    h("dt", null, "Gepubliceerd op"),
                    h("dd", null, publishedAt
                      ? h("time", { dateTime: publishedAt }, displayDate(course.publishedAt!))
                      : "—"),
                  ),
                ),
                h("div", { className: "course-row-actions" },
                  h("a", { className: "secondary-action", href: `/admin/courses/${encodeURIComponent(course.id)}` }, "Beheren"),
                  h("a", { className: "admin-preview-link", href: `/courses/${encodeURIComponent(course.id)}/preview` }, "Voorbeeld"),
                ),
              ),
            );
          }),
        ),
  );
}
