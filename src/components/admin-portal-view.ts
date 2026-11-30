import { createElement as h, type ReactNode } from "react";
import type { Course } from "../lib/course-core.ts";
import type {
  AdminDashboardCounts,
  AdminPortalProfile,
} from "../lib/admin-portal-core.ts";
import type { OrganizationRole } from "../generated/prisma/enums.ts";
import { CourseStatusBadge, displayDate } from "./course-management-view.ts";
import { interfaceNumber, organizationRoleLabel, interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";

export function AccessUnavailableView({ language = "nl" }: { language?: InterfaceLanguage } = {}) {
  const t = interfaceText(language);
  return h("main", { className: "admin-unavailable" },
    h("section", { className: "admin-unavailable-card", "aria-labelledby": "access-unavailable-title" },
      h("p", { className: "admin-eyebrow" }, "LMS Platform"),
      h("h1", { id: "access-unavailable-title" }, t("Geen toegang", "Erişim yok")),
      h("p", null, t("Je account heeft geen toegang tot deze beheeromgeving.", "Hesabınızın bu yönetim alanına erişimi yok.")),
      h("a", { className: "back-link", href: "/organizations" }, t("Organisaties", "Kuruluşlar")),
    ),
  );
}

export function AdminDataUnavailableView({ language = "nl" }: { language?: InterfaceLanguage } = {}) {
  const t = interfaceText(language);
  return h("section", { className: "admin-data-unavailable", role: "alert" },
    h("h1", null, t("Beheer tijdelijk niet beschikbaar", "Yönetim alanı şu anda kullanılamıyor")),
    h("p", null, t("Probeer het zo opnieuw.", "Biraz sonra tekrar deneyin.")),
  );
}

export function AdminNavigationView({ pathname, language = "nl", showReports = true }: { pathname: string; language?: InterfaceLanguage; showReports?: boolean }) {
  const t = interfaceText(language);
  const dashboardActive = pathname === "/admin" || pathname === "/admin/";
  const coursesActive = pathname === "/admin/courses" || pathname.startsWith("/admin/courses/");
  const employeesActive = pathname === "/admin/employees" || pathname.startsWith("/admin/employees/");
  const reportsActive = pathname === "/admin/reports" || pathname.startsWith("/admin/reports/");
  const teamsActive = pathname === "/admin/teams" || pathname.startsWith("/admin/teams/");

  return h("nav", { className: "admin-nav", "aria-label": t("Beheer", "Yönetim") },
    h("ul", null,
      h("li", null, h("a", {
        href: "/admin",
        className: dashboardActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": dashboardActive ? "page" : undefined,
      }, t("Dashboard", "Kontrol paneli"))),
      h("li", null, h("a", {
        href: "/admin/courses",
        className: coursesActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": coursesActive ? "page" : undefined,
      }, t("Cursussen", "Kurslar"))),
      h("li", null, h("a", {
        href: "/admin/employees",
        className: employeesActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": employeesActive ? "page" : undefined,
      }, t("Medewerkers", "Çalışanlar"))),
      h("li", null, h("a", {
        href: "/admin/teams",
        className: teamsActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": teamsActive ? "page" : undefined,
      }, t("Teams", "Ekipler"))),
      h("li", null, h("a", {
        href: "/organizations", className: "admin-nav-link",
      }, t("Organisaties", "Kuruluşlar"))),
      showReports && h("li", null, h("a", {
        href: "/admin/reports",
        className: reportsActive ? "admin-nav-link is-active" : "admin-nav-link",
        "aria-current": reportsActive ? "page" : undefined,
      }, t("Rapportage", "Raporlar"))),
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
  languageControl,
  language = "nl",
  children,
}: {
  profile: AdminPortalProfile;
  role: OrganizationRole;
  navigation: ReactNode;
  logoutControl: ReactNode;
  languageControl?: ReactNode;
  language?: InterfaceLanguage;
  children?: ReactNode;
}) {
  const displayName = profile.name?.trim() || profile.email;
  const t = interfaceText(language);
  return h("div", { className: "admin-shell" },
    h("a", { className: "skip-link", href: "#admin-main" }, t("Naar hoofdinhoud", "Ana içeriğe git")),
    h("header", { className: "admin-header" },
      h("a", { className: "admin-brand", href: "/admin", "aria-label": t("LMS Platform dashboard", "LMS Platform kontrol paneli") },
        h("span", { className: "admin-brand-mark", "aria-hidden": true }, "L"),
        h("span", null, "LMS Platform"),
      ),
      h("div", { className: "admin-header-details" },
        h("div", { className: "admin-organization" },
          h("span", { className: "admin-header-label" }, t("Organisatie", "Kuruluş")),
          h("strong", null, profile.organizationName),
        ),
        h("div", { className: "admin-user" },
          h("span", { className: "admin-user-name" }, displayName),
          h("span", { className: "admin-role" }, organizationRoleLabel(role, language)),
        ),
      ),
    ),
    h("div", { className: "admin-layout" },
      h("aside", { className: "admin-sidebar", "aria-label": t("Beheeromgeving", "Yönetim alanı") },
        h("p", { className: "admin-sidebar-label" }, t("Werkruimte", "Çalışma alanı")),
        h("div", { className: "admin-sidebar-scroll" }, navigation),
        h("div", { className: "admin-sidebar-footer" }, languageControl, logoutControl),
      ),
      h("main", { className: "admin-main", id: "admin-main", tabIndex: -1 }, children),
    ),
  );
}

export function AdminDashboardView({
  profile,
  counts,
  language = "nl",
}: {
  profile: AdminPortalProfile;
  counts: AdminDashboardCounts;
  language?: InterfaceLanguage;
}) {
  const t = interfaceText(language);
  const displayName = profile.name?.trim() || profile.email;
  const cards: Array<[string, string | number, string]> = [
    [t("Organisatie", "Kuruluş"), profile.organizationName, "admin-stat-organization"],
    [t("Cursussen", "Kurslar"), counts.total, ""],
    [t("Concept", "Taslak"), counts.draft, ""],
    [t("Gepubliceerd", "Yayımlandı"), counts.published, ""],
  ];

  return h("div", { className: "admin-page dashboard-page" },
    h("p", { className: "admin-eyebrow" }, t("Dashboard", "Kontrol paneli")),
    h("h1", null, t("Welkom terug", "Tekrar hoş geldiniz")),
    h("p", { className: "admin-welcome-name" }, displayName),
    h("section", { className: "admin-stat-grid", "aria-label": t("Cursusoverzicht van de organisatie", "Kuruluşun kurs özeti") },
      cards.map(([label, value, className]) => h("article", {
        className: `admin-stat-card ${className}`.trim(),
        key: label,
      },
      h("h2", null, label),
      h("p", null, typeof value === "number" ? interfaceNumber(language).format(value) : value),
      )),
    ),
  );
}

export function AdminCourseListView({ courses, language = "nl" }: { courses: Course[]; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  return h("div", { className: "admin-page courses-page" },
    h("header", { className: "admin-page-header" },
      h("div", null,
        h("p", { className: "admin-eyebrow" }, t("Beheer", "Yönetim")),
        h("h1", null, t("Cursussen", "Kurslar")),
      ),
      h("a", { className: "primary-action", href: "/admin/courses/new" }, t("Nieuwe cursus", "Yeni kurs")),
    ),
    courses.length === 0
      ? h("section", { className: "admin-empty-state", "aria-labelledby": "empty-courses-title" },
          h("h2", { id: "empty-courses-title" }, t("Er zijn nog geen cursussen.", "Henüz kurs yok.")),
          h("p", null, t("Maak je eerste cursus aan om lessen toe te voegen.", "Ders eklemek için ilk kursunuzu oluşturun.")),
          h("a", { className: "primary-action empty-state-action", href: "/admin/courses/new" }, t("Cursus aanmaken", "Kurs oluştur")),
        )
      : h("ul", { className: "admin-course-list", "aria-label": t("Cursussen", "Kurslar") },
          courses.map((course) => {
            const publishedAt = course.publishedAt?.toISOString() ?? null;
            return h("li", { key: course.id },
              h("article", { className: "admin-course-row" },
                h("div", { className: "admin-course-title" }, h("h2", null, course.title)),
                h("dl", { className: "admin-course-meta" },
                  h("div", null,
                    h("dt", null, t("Status", "Durum")),
                    h("dd", null, h(CourseStatusBadge, { status: course.status, language })),
                  ),
                  h("div", null,
                    h("dt", null, t("Laatst gewijzigd", "Son değişiklik")),
                    h("dd", null, h("time", { dateTime: course.updatedAt.toISOString() }, displayDate(course.updatedAt, language))),
                  ),
                  h("div", null,
                    h("dt", null, t("Gepubliceerd op", "Yayınlanma tarihi")),
                    h("dd", null, publishedAt
                      ? h("time", { dateTime: publishedAt }, displayDate(course.publishedAt!, language))
                      : "—"),
                  ),
                ),
                h("div", { className: "course-row-actions" },
                  h("a", { className: "secondary-action", href: `/admin/courses/${encodeURIComponent(course.id)}` }, t("Beheren", "Yönet")),
                  h("a", { className: "admin-preview-link", href: `/courses/${encodeURIComponent(course.id)}/preview` }, t("Voorbeeld", "Önizleme")),
                ),
              ),
            );
          }),
        ),
  );
}
