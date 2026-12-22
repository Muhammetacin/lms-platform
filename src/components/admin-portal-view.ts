import { PageHeader } from "./page-header.ts";
import { createElement as h, type ReactNode } from "react";
import { RELEASE_VERSION } from "../lib/release-version.ts";
import type { Course } from "../lib/course-core.ts";
import type {
  AdminDashboardCounts,
  AdminPortalProfile,
} from "../lib/admin-portal-core.ts";
import type { OrganizationRole } from "../generated/prisma/enums.ts";
import { CourseStatusBadge, displayDate } from "./course-management-view.ts";
import { interfaceNumber, organizationRoleLabel, interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";

import { UiIcon, type UiIconName } from "./ui-icon.ts";
import { KademeMark } from "./brand-logo.ts";

export function AccessUnavailableView({ language = "nl" }: { language?: InterfaceLanguage } = {}) {
  const t = interfaceText(language);
  return h("main", { className: "admin-unavailable" },
    h("section", { className: "admin-unavailable-card", "aria-labelledby": "access-unavailable-title" },
      h("p", { className: "admin-eyebrow" }, "Kademe"),
      h("h1", { id: "access-unavailable-title" }, t("Geen toegang", "Erişim yok")),
      h("p", null, t("Je account heeft geen toegang tot deze beheeromgeving.", "Hesabınızın bu yönetim alanına erişimi yok.")),
      h("a", { className: "back-link", href: "/" }, t("Naar de startpagina", "Ana sayfaya git")),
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

export function AdminNavigationView({ pathname, language = "nl", showReports = true, showAuditLog = false, directoryOnly = false, showFeedbackTriage = false, showFeedback = true, showSchools = false, showClassbook = false, reviewCount }: {
  pathname: string;
  /** v1.4.13 (#215a): menu Nakijken met teller van wat op de leraar wacht; weg als het undefined is. */
  reviewCount?: number;
  /** LMS-164 (#194): menu Klasboek als de module aanstaat. */
  showClassbook?: boolean;
  /** v1.2.13: menu Scholen alleen voor de platformbeheerder. */
  showSchools?: boolean;
  /** v1.1.8: Meldingen bekijken alleen voor de directeur en de platformbeheerder. */
  showFeedback?: boolean;
  /** LMS-146: link to the platform-wide triage queue (platformbeheerder). */
  showFeedbackTriage?: boolean;
  language?: InterfaceLanguage;
  showReports?: boolean;
  showAuditLog?: boolean;
  directoryOnly?: boolean;
}) {
  const t = interfaceText(language);
  type NavLink = { href: string; label: string; icon: UiIconName; count?: number };
  // v1.4.6 (Kademe 2.0, keuze 6): de zijbalk staat in groepen: Lesgeven, Mijn school en Platform.
  const teaching: NavLink[] = [
    { href: "/admin", label: t("Dashboard", "Kontrol paneli"), icon: "dashboard" },
    ...(reviewCount !== undefined ? [{ href: "/admin/nakijken", label: t("Nakijken", "Değerlendirme"), icon: "pencil" as const, count: reviewCount }] : []),
    { href: "/admin/courses", label: t("Cursussen", "Kurslar"), icon: "courses" },
    ...(showClassbook ? [{ href: "/admin/klasboek", label: t("Klasboek", "Sınıf defteri"), icon: "book" as const }] : []),
    { href: "/admin/badges", label: t("Klasbadges", "Sınıf rozetleri"), icon: "badge" },
    { href: "/admin/ai", label: t("AI-assistent", "Yapay zekâ asistanı"), icon: "sparkle" },
  ];
  const school: NavLink[] = [
    { href: "/admin/employees", label: t("Leerlingen", "Öğrenciler"), icon: "employees" },
    { href: "/admin/teams", label: t("Klassen", "Sınıflar"), icon: "teams" },
    ...(showReports && !directoryOnly ? [{ href: "/admin/reports", label: t("Rapportage", "Raporlar"), icon: "reports" as const }] : []),
    ...(showFeedback ? [{ href: "/admin/feedback", label: t("Meldingen", "Bildirimler"), icon: "flag" as const }] : []),
    ...(showAuditLog && !directoryOnly ? [{ href: "/admin/audit", label: t("Auditlog", "Denetim kaydı"), icon: "audit" as const }] : []),
  ];
  const platform: NavLink[] = [
    // v1.4.35 (#216): de startpagina van de platformbeheerder.
    ...(showSchools ? [{ href: "/platform", label: t("Start", "Başlangıç"), icon: "home" as const }] : []),
    ...(showSchools ? [{ href: "/organizations", label: t("Scholen", "Okullar"), icon: "organizations" as const }] : []),
    ...(showFeedbackTriage ? [{ href: "/feedback", label: t("Wachtrij meldingen", "Bildirim kuyruğu"), icon: "flag" as const }] : []),
  ];
  const directoryLink = ({ href }: NavLink) => href === "/platform" || href === "/organizations" || href === "/feedback";
  // v1.4.35 (#216): Platform staat bovenaan, zodat de platformbeheerder Start, Scholen en de wachtrij ziet zonder te scrollen.
  const groups = [
    { id: "platform", label: t("Platform", "Platform"), links: platform },
    { id: "teaching", label: t("Lesgeven", "Öğretim"), links: teaching },
    { id: "school", label: t("Mijn school", "Okulum"), links: school },
  ]
    .map((group) => ({ ...group, links: directoryOnly ? group.links.filter(directoryLink) : group.links }))
    .filter((group) => group.links.length > 0);

  return h("nav", { className: "admin-nav", "aria-label": t("Beheer", "Yönetim") },
    groups.map(({ id, label, links }) => h("div", { key: id, className: "admin-nav-group" },
      h("p", { className: "admin-nav-group-label", id: `admin-nav-group-${id}` }, label),
      h("ul", { "aria-labelledby": `admin-nav-group-${id}` }, links.map(({ href, label: linkLabel, icon, count }) => {
        const active = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
        const name = count ? t(`${linkLabel} (${interfaceNumber(language).format(count)} wachten)`, `${linkLabel} (${interfaceNumber(language).format(count)} bekliyor)`) : linkLabel;
        return h("li", { key: href }, h("a", {
          href,
          className: active ? "admin-nav-link is-active" : "admin-nav-link",
          "aria-current": active ? "page" : undefined,
          "aria-label": name,
          title: name,
        }, h(UiIcon, { name: icon }), h("span", { className: "admin-nav-label" }, linkLabel),
        count ? h("span", { className: "admin-nav-count", "aria-hidden": true }, count > 99 ? "99+" : interfaceNumber(language).format(count)) : null));
      })),
    )),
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
    h("button", { type: "button", onClick, disabled: pending }, h(UiIcon, { name: "logout" }), pending ? pendingLabel : label),
    errorMessage ? h("p", { className: "admin-logout-error", role: "alert" }, errorMessage) : null,
  );
}

export function AdminShellView({
  profile,
  role,
  navigation,
  userMenu,
  feedbackControl,
  supportEmail = null,
  language = "nl",
  menuButton,
  menuSettings,
  children,
}: {
  profile: AdminPortalProfile;
  role?: OrganizationRole;
  navigation: ReactNode;
  /** Gebruikersmenu in de kop: taal, kleur, modus en Uitloggen. */
  userMenu?: ReactNode;
  menuButton?: ReactNode;
  /** v1.3.5: taal, kleur, weergave en Uitloggen onderaan het mobiele menu. */
  menuSettings?: ReactNode;
  /** LMS-145: "Melden" button for teachers and up; sits at the bottom of the sidebar. */
  feedbackControl?: ReactNode;
  supportEmail?: string | null;
  language?: InterfaceLanguage;
  children?: ReactNode;
}) {
  const displayName = profile.name?.trim() || profile.email;
  const t = interfaceText(language);
  const roleLabel = role && !profile.platformAdmin ? organizationRoleLabel(role, language) : t("Platformbeheerder", "Platform yöneticisi");
  return h("div", { className: "admin-shell" },
    h("a", { className: "skip-link", href: "#admin-main" }, t("Naar hoofdinhoud", "Ana içeriğe git")),
    h("header", { className: "admin-header" },
      h("a", { className: "admin-brand", href: role ? "/admin" : "/platform", "aria-label": role
        ? t("Kademe dashboard", "Kademe kontrol paneli") : t("Kademe start", "Kademe başlangıç") },
        h("span", { className: "admin-brand-mark", "aria-hidden": true }, h(KademeMark)),
        h("span", null, "Kademe"),
      ),
      h("div", { className: "admin-header-details" },
        h("div", { className: "admin-organization" },
          h("span", { className: "admin-header-label" }, t("School", "Okul")),
          h("strong", null, profile.organizationName),
        ),
        userMenu ?? h("div", { className: "admin-user" },
          h("span", { className: "admin-user-name" }, displayName),
          h("span", { className: "admin-role" }, roleLabel),
        ),
      ),
      menuButton,
    ),
    h("div", { className: "admin-layout" },
      h("aside", { className: "admin-sidebar", id: "admin-sidebar", "aria-label": t("Beheeromgeving", "Yönetim alanı") },
        h("div", { className: "admin-sidebar-identity" },
          h("span", null, t("School", "Okul")),
          h("strong", null, profile.organizationName),
          // v1.3.6: naam en rol staan onderaan het menu (menuSettings); zonder dat blok hier.
          menuSettings ? null : h("span", null, displayName, " · ", roleLabel),
        ),
        h("div", { className: "admin-sidebar-scroll" }, navigation),
        menuSettings ?? null,
        h("div", { className: "admin-sidebar-footer" },
          feedbackControl ?? null,
          supportEmail ? h("a", {
            className: "admin-support-link",
            href: `mailto:${supportEmail}?subject=${encodeURIComponent(`Kademe ${RELEASE_VERSION}`)}`,
            title: supportEmail,
          }, t("Hulp nodig? Mail support", "Yardım mı lazım? Desteğe yazın")) : null,
          h("small", { className: "portal-version-label" }, RELEASE_VERSION),
        ),
      ),
      h("main", { className: "admin-main", id: "admin-main", tabIndex: -1 }, children),
    ),
  );
}

export function AdminDashboardView({
  profile,
  counts,
  language = "nl",
  schoolSettings,
  work,
}: {
  profile: AdminPortalProfile;
  counts: AdminDashboardCounts;
  language?: InterfaceLanguage;
  /** v1.2.13: schoolnaam wijzigen, alleen voor de directeur. */
  schoolSettings?: ReactNode;
  /** v1.4.13 (#215a): Vandaag en Te doen van de leraar, boven de cijfers. */
  work?: ReactNode;
}) {
  const t = interfaceText(language);
  const firstName = profile.name?.trim().split(/\s+/)[0];
  const cards: Array<[string, string | number, string]> = [
    [t("School", "Okul"), profile.organizationName, "admin-stat-organization"],
    [t("Cursussen", "Kurslar"), counts.total, ""],
    [t("Concept", "Taslak"), counts.draft, ""],
    [t("Gepubliceerd", "Yayımlandı"), counts.published, ""],
  ];

  return h("div", { className: "admin-page dashboard-page" },
    h(PageHeader, {
      title: firstName ? t(`Welkom terug, ${firstName}`, `Tekrar hoş geldin, ${firstName}`) : t("Welkom terug", "Tekrar hoş geldiniz"),
      eyebrow: t("Dashboard", "Kontrol paneli"),
    }),
    work ?? null,
    h("h2", { className: "admin-dashboard-section-title", id: "admin-dashboard-figures" }, t("Cijfers", "Rakamlar")),
    h("section", { className: "admin-stat-grid", "aria-label": t("Cursusoverzicht van de school", "Okulun kurs özeti") },
      cards.map(([label, value, className]) => h("article", {
        className: `admin-stat-card ${className}`.trim(),
        key: label,
      },
      h("h2", null, label),
      h("p", null, typeof value === "number" ? interfaceNumber(language).format(value) : value),
      )),
    ),
    schoolSettings ?? null,
  );
}

export function AdminCourseListView({ courses, language = "nl" }: { courses: Course[]; language?: InterfaceLanguage }) {
  const t = interfaceText(language);
  return h("div", { className: "admin-page courses-page" },
    h(PageHeader, { title: t("Cursussen", "Kurslar"), eyebrow: t("Lesaanbod", "Ders programı") }),
    h("section", { "aria-labelledby": "courses-overview" },
      h("div", { className: "organization-table-heading" },
        h("h2", { id: "courses-overview" }, t("Cursusoverzicht", "Kurs özeti")),
        h("a", { className: "primary-action ui-action-with-icon", href: "/admin/courses/new",
          "aria-label": t("Nieuwe cursus aanmaken", "Yeni kurs oluştur") }, h(UiIcon, { name: "plus" }), t("Aanmaken", "Oluştur")),
      ),
      courses.length === 0
        ? h("section", { className: "admin-empty-state", "aria-labelledby": "empty-courses-title" },
            h("h2", { id: "empty-courses-title" }, t("Er zijn nog geen cursussen.", "Henüz kurs yok.")),
            h("p", null, t("Maak je eerste cursus aan om lessen toe te voegen.", "Ders eklemek için ilk kursunuzu oluşturun.")),
            h("a", { className: "primary-action empty-state-action ui-action-with-icon", href: "/admin/courses/new" }, h(UiIcon, { name: "plus" }), t("Cursus aanmaken", "Kurs oluştur")),
          )
        : h("div", { className: "organization-table-frame" },
            h("table", { className: "course-table tile-table", role: "table", "aria-labelledby": "courses-overview" },
              h("thead", null, h("tr", { role: "row" }, [
                t("Cursus", "Kurs"), t("Status", "Durum"), t("Laatst gewijzigd", "Son değişiklik"),
                t("Gepubliceerd op", "Yayınlanma tarihi"), t("Acties", "İşlemler"),
              ].map((label) => h("th", { key: label, scope: "col" }, label)))),
              h("tbody", { role: "rowgroup" }, courses.map((course) => {
                const id = encodeURIComponent(course.id);
                const path = `/admin/courses/${id}`;
                const actions = [
                  ["pencil", t("Bewerken", "Düzenle"), `${path}#course-settings-heading`],
                  ["view", t("Voorbeeld", "Önizleme"), `/courses/${id}/preview`],
                  ["trash", t("Verwijderen", "Sil"), `${path}#danger-zone-heading`],
                ] as const;
                return h("tr", { role: "row", key: course.id },
                  h("th", { scope: "row", role: "rowheader" }, h("h3", null, course.title)),
                  h("td", { role: "cell" }, h(CourseStatusBadge, { status: course.status, language })),
                  h("td", { role: "cell" }, h("span", { className: "tile-label", "aria-hidden": true }, t("Laatst gewijzigd", "Son değişiklik")),
                    h("time", { dateTime: course.updatedAt.toISOString() }, displayDate(course.updatedAt, language))),
                  h("td", { role: "cell" }, h("span", { className: "tile-label", "aria-hidden": true }, t("Gepubliceerd op", "Yayınlanma tarihi")),
                    course.publishedAt ? h("time", { dateTime: course.publishedAt.toISOString() }, displayDate(course.publishedAt, language)) : "—"),
                  h("td", { role: "cell", className: "tile-actions" }, h("div", { className: "organization-actions" },
                    actions.map(([icon, action, href]) => h("a", {
                      key: icon, href, className: `organization-action${icon === "trash" ? " organization-action--archive" : ""}`,
                      "aria-label": `${action}: ${course.title}`, title: action,
                    }, h(UiIcon, { name: icon }))),
                  )),
                );
              })),
            ),
          ),
    ),
  );
}
