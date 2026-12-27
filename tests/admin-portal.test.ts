import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AccessUnavailableView,
  AdminCourseListView,
  AdminDashboardView,
  AdminNavigationView,
  AdminShellView,
  LogoutButtonView,
} from "../src/components/admin-portal-view.ts";
import { parseLoginDestination } from "../src/lib/login-destination.ts";
import { LoginFormView } from "../src/components/login-form-view.ts";
import {
  AuthorizationError,
  requireOrganizationPermission,
  type AuthorizationStore,
} from "../src/lib/authorization-core.ts";
import {
  isAdminRole,
  resolveAdminPortalAccess,
  type AdminPortalProfile,
} from "../src/lib/admin-portal-core.ts";
import {
  createLoginRequest,
  createLogoutRequest,
  loginErrorMessage,
} from "../src/lib/login-form-core.ts";
import { TenantContextError } from "../src/lib/tenant-context-core.ts";
import { resolvePortalDestination } from "../src/lib/portal-access.ts";
import type { Course } from "../src/lib/course-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "8baa43c4-1cb3-4452-a6cd-d26f9ebef5d8";
const profile: AdminPortalProfile = {
  email: "owner@example.test",
  name: "Avery Owner",
  organizationName: "Northwind Safety",
};

function course(overrides: Partial<Course> & Pick<Course, "id" | "title" | "status">): Course {
  const now = new Date("2026-10-08T12:00:00.000Z");
  return {
    description: null,
    publishedAt: overrides.status === "PUBLISHED" ? now : null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test("login form has labelled email and password fields without echoing credentials", () => {
  const markup = renderToStaticMarkup(createElement(LoginFormView, {
    pending: false,
    errorMessage: "E-mailadres of wachtwoord is onjuist.",
    onSubmit: () => {},
  }));

  assert.match(markup, /Kademe/);
  assert.match(markup, /Meld je aan met het account van je school/);
  assert.match(markup, /aria-invalid="true"/);
  assert.match(markup, /href="\/auth\/first-login"/);
  assert.match(markup, /<label for="email">E-mailadres<\/label>/);
  assert.match(markup, /<input[^>]*type="email"[^>]*autocomplete="username"/i);
  assert.match(markup, /<label for="password">Wachtwoord<\/label>/);
  assert.match(markup, /<input[^>]*type="password"[^>]*autocomplete="current-password"/i);
  assert.match(markup, /role="alert"/);
  assert.match(markup, /type="submit">Aanmelden<\/button>/);
  assert.doesNotMatch(markup, /value=/i);
  assert.doesNotMatch(markup, /known-password-sentinel/);
});

test("login submits JSON to the existing endpoint and maps errors without account disclosure", async () => {
  const request = createLoginRequest("owner@example.test", "known-password-sentinel");
  const url = new URL("/api/auth/login", "https://lms.example.test");
  assert.equal(url.pathname, "/api/auth/login");
  assert.equal(url.search, "");
  assert.equal(request.method, "POST");
  assert.equal(new Headers(request.headers).get("content-type"), "application/json");
  assert.deepEqual(JSON.parse(String(request.body)), {
    email: "owner@example.test",
    password: "known-password-sentinel",
  });
  assert.equal(request.credentials, "same-origin");
  assert.equal(loginErrorMessage("invalid_credentials"), "E-mailadres of wachtwoord is onjuist.");
  assert.equal(loginErrorMessage("invalid_request"), "Aanmelden is mislukt. Probeer het opnieuw.");
  assert.equal(loginErrorMessage("authentication_unavailable"), "Aanmelden is tijdelijk niet beschikbaar.");
  assert.equal(loginErrorMessage("unexpected"), "Aanmelden is mislukt. Probeer het opnieuw.");

  const source = await readFile(new URL("../src/app/login/login-form.tsx", import.meta.url), "utf8");
  assert.match(source, /router\.replace\(destination\)/);
  assert.match(source, /router\.refresh\(\)/);
  assert.doesNotMatch(source, /localStorage|sessionStorage|console\.(log|error)/);
});

test("after signing in only pages inside Kademe are accepted as destination", () => {
  for (const page of ["/learn/profile", "/admin/klasboek?week=2027-03-15"]) assert.equal(parseLoginDestination(page), page);
  for (const other of [undefined, ["/learn/profile"], "", "/", "/learn", "/login", "/api/learn/export", "//evil.example/learn/x", "/\\evil.example/learn/x",
    "https://evil.example/learn/x", "/learn/..//evil.example", "/learn/../api/auth/logout", "javascript:alert(1)"]) {
    assert.equal(parseLoginDestination(other), null);
  }
});

test("logout calls the existing JSON endpoint and exposes a real sign-out control", () => {
  const request = createLogoutRequest();
  assert.equal(request.method, "POST");
  assert.equal(new Headers(request.headers).get("content-type"), "application/json");
  assert.equal(request.body, "{}");

  const markup = renderToStaticMarkup(createElement(LogoutButtonView, {
    onClick: () => {},
    errorMessage: "Sign out failed. Please try again.",
  }));
  assert.match(markup, /<button type="button"[^>]*>[\s\S]*Sign out<\/button>/);
  assert.match(markup, /role="alert"/);
});

test("OWNER and ADMIN satisfy MANAGE_COURSES; MEMBER gets a safe access state before reads", async () => {
  for (const role of ["OWNER", "ADMIN"] as const) {
    assert.equal(isAdminRole(role), true);
    const authorizationStore: AuthorizationStore = {
      async findOrganizationRole() { return role; },
    };
    let profileReads = 0;
    const access = await resolveAdminPortalAccess({
      async requireTenantContext() { return { userId, organizationId, role }; },
      async requirePermission(orgId, permission) {
        assert.equal(orgId, organizationId);
        assert.equal(permission, "MANAGE_COURSES");
        return requireOrganizationPermission({ id: userId, email: profile.email, name: profile.name }, orgId, permission, authorizationStore);
      },
      store: { async getProfile() { profileReads += 1; return profile; } },
    });
    assert.equal(access.kind, "allowed");
    assert.equal(profileReads, 1);
  }

  assert.equal(isAdminRole("MEMBER"), false);
  const memberStore: AuthorizationStore = {
    async findOrganizationRole() { return "MEMBER"; },
  };
  let profileReads = 0;
  const memberAccess = await resolveAdminPortalAccess({
    async requireTenantContext() { return { userId, organizationId, role: "MEMBER" }; },
    async requirePermission(orgId, permission) {
      return requireOrganizationPermission({ id: userId, email: profile.email, name: profile.name }, orgId, permission, memberStore);
    },
    store: { async getProfile() { profileReads += 1; return profile; } },
  });
  assert.equal(memberAccess.kind, "forbidden");
  assert.equal(profileReads, 0);

  const denied = renderToStaticMarkup(createElement(AccessUnavailableView));
  assert.match(denied, /Geen toegang/);
  assert.match(denied, /Je account heeft geen toegang tot deze beheeromgeving\./);
});

test("admin shell shows the current user, organization, role, and accessible navigation", () => {
  const markup = renderToStaticMarkup(createElement(AdminShellView, {
    profile,
    role: "OWNER",
    navigation: createElement(AdminNavigationView, { pathname: "/admin/courses" }),
    userMenu: createElement(LogoutButtonView, { onClick: () => {} }),
  }, createElement("section", null, createElement("h1", null, "Courses"))));

  assert.match(markup, /Avery Owner/);
  assert.match(markup, /Northwind Safety/);
  assert.match(markup, /Directeur/);
  assert.match(markup, /<header/);
  assert.match(markup, /<aside[^>]*aria-label="Beheeromgeving"/);
  assert.match(markup, /<nav[^>]*aria-label="Beheer"/);
  assert.match(markup, /<main class="admin-main"[^>]*>/);
  assert.match(markup, /href="\/admin"[^>]* aria-label="Dashboard"/);
  assert.match(markup, /href="\/admin\/courses"[^>]*aria-current="page"/);
  assert.doesNotMatch(markup, new RegExp(organizationId));
  assert.doesNotMatch(markup, new RegExp(userId));
  assert.equal((markup.match(/<h1\b/g) ?? []).length, 1);
});

test("dashboard renders organization-scoped counts", () => {
  const markup = renderToStaticMarkup(createElement(AdminDashboardView, {
    profile,
    counts: { total: 7, draft: 4, published: 3 },
  }));
  assert.match(markup, /Welkom terug/);
  assert.match(markup, /Northwind Safety/);
  assert.match(markup, />7</);
  assert.match(markup, />4</);
  assert.match(markup, />3</);
});

test("portal routing derives the destination from the active organization role", async () => {
  assert.equal(await resolvePortalDestination(async () => null), "/login");
  for (const role of ["OWNER", "ADMIN", "MEMBER"] as const) {
    const destination = await resolvePortalDestination(async () => ({ userId, organizationId, role }));
    assert.equal(destination, role === "MEMBER" ? "/learn" : "/admin");
  }
});

test("portal routing denies a missing active membership and fails closed on store errors", async () => {
  const forbidden = await resolvePortalDestination(async () => {
    throw new TenantContextError("no_organization_membership");
  });
  const unavailable = await resolvePortalDestination(async () => {
    throw new Error("Private store details");
  });
  assert.equal(forbidden, "forbidden");
  assert.equal(unavailable, "unavailable");
});

test("Course rows include status, dates, preview links, and no mutation controls", () => {
  const draftId = "36b95b4c-143e-4e65-a4af-97bc94a40e4d";
  const publishedId = "e10e27a7-e7b3-4610-b4d4-35fb1ab9b3d8";
  const markup = renderToStaticMarkup(createElement(AdminCourseListView, {
    courses: [
      course({ id: draftId, title: "Safety Training", status: "DRAFT", publishedAt: null }),
      course({ id: publishedId, title: "Fire Safety", status: "PUBLISHED" }),
    ],
  }));
  assert.match(markup, /Safety Training/);
  assert.match(markup, /Fire Safety/);
  assert.match(markup, /status-badge status-badge--neutral[^>]*>Concept/);
  assert.match(markup, /status-badge status-badge--positive[^>]*>Gepubliceerd/);
  assert.match(markup, /Laatst gewijzigd/);
  assert.match(markup, /Gepubliceerd op/);
  assert.match(markup, new RegExp(`/courses/${draftId}/preview`));
  assert.match(markup, new RegExp(`/courses/${publishedId}/preview`));
  assert.equal((markup.match(/aria-label="Voorbeeld: /g) ?? []).length, 2);
  assert.doesNotMatch(markup, />Cursus aanmaken|Edit course|Cursus verwijderen|Cursus publiceren/i);
});

test("empty Course state is clear and the responsive views use one main landmark", () => {
  const emptyCourses = renderToStaticMarkup(createElement(AdminCourseListView, { courses: [] }));
  assert.match(emptyCourses, /Er zijn nog geen cursussen\./);
  assert.match(emptyCourses, /Maak je eerste cursus aan om lessen toe te voegen\./);
  assert.match(emptyCourses, /href="\/admin\/courses\/new"[^>]*><svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg>Cursus aanmaken/);
  assert.doesNotMatch(emptyCourses, /Preview/);

  const shell = renderToStaticMarkup(createElement(AdminShellView, {
    profile,
    role: "ADMIN",
    navigation: createElement(AdminNavigationView, { pathname: "/admin" }),
    userMenu: createElement(LogoutButtonView),
  }, createElement("h1", null, "Welkom terug")));
  assert.equal((shell.match(/<main\b/g) ?? []).length, 1);
  assert.equal((shell.match(/<h1\b/g) ?? []).length, 1);
});

test("authorization and tenant-context failures fail closed without loading profile data", async () => {
  let profileReads = 0;
  const tenantFailure = await resolveAdminPortalAccess({
    async requireTenantContext() { throw new TenantContextError("unauthenticated"); },
    async requirePermission() { throw new Error("must not run"); },
    store: { async getProfile() { profileReads += 1; return profile; } },
  });
  assert.deepEqual(tenantFailure, { kind: "unauthenticated" });

  const authFailure = await resolveAdminPortalAccess({
    async requireTenantContext() { return { userId, organizationId, role: "MEMBER" }; },
    async requirePermission() { throw new AuthorizationError("authorization_unavailable"); },
    store: { async getProfile() { profileReads += 1; return profile; } },
  });
  assert.deepEqual(authFailure, { kind: "unavailable" });
  assert.equal(profileReads, 0);
});

test("the learner menu marks the section of the current address (v1.1.8)", async () => {
  const { learnerSection } = await import("../src/lib/learner-navigation.ts");
  assert.equal(learnerSection("/learn"), "home");
  assert.equal(learnerSection("/learn/courses/abc/quizzes/def"), "home");
  assert.equal(learnerSection("/learn/catalog"), "catalog");
  assert.equal(learnerSection("/learn/profile"), "profile");
  assert.equal(learnerSection("/learn/leaderboard"), "leaderboard");
  assert.equal(learnerSection("/learn/profiles/xyz"), "leaderboard");
  assert.equal(learnerSection("/learn/klasboek"), "classbook");
  assert.equal(learnerSection("/learnx"), null);
});

test("Meldingen is in the menu for every staff role (v1.5.4)", () => {
  const teacher = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin", showReports: false }));
  assert.match(teacher, /href="\/admin\/feedback"/);
});

test("the admin sidebar groups its links under Platform, Lesgeven and Mijn school (v1.4.6, Platform first since v1.4.35)", () => {
  const full = renderToStaticMarkup(createElement(AdminNavigationView, {
    pathname: "/admin/teams", showAuditLog: true, showFeedbackTriage: true, showSchools: true, showClassbook: true,
  }));
  const groups = [...full.matchAll(/<p class="admin-nav-group-label" id="(admin-nav-group-[a-z]+)">([^<]+)<\/p><ul aria-labelledby="([^"]+)">(.*?)<\/ul>/g)];
  assert.deepEqual(groups.map((group) => group[2]), ["Platform", "Lesgeven", "Mijn school"]);
  for (const group of groups) assert.equal(group[1], group[3]);
  const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(hrefs(groups[0][4]), ["/platform", "/organizations", "/feedback"]);
  assert.deepEqual(hrefs(groups[1][4]), ["/admin", "/admin/courses", "/admin/klasboek", "/admin/badges", "/admin/ai"]);
  assert.deepEqual(hrefs(groups[2][4]), ["/admin/employees", "/admin/teams", "/admin/reports", "/admin/feedback", "/admin/audit"]);
  assert.match(groups[2][4], /href="\/admin\/teams"[^>]*aria-current="page"/);

  const turkish = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin", language: "tr", showSchools: true }));
  assert.match(turkish, />Öğretim</);
  assert.match(turkish, />Okulum</);

  const teacher = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin", showReports: false }));
  assert.doesNotMatch(teacher, /admin-nav-group-platform/);

  const directory = renderToStaticMarkup(createElement(AdminNavigationView, {
    pathname: "/organizations", directoryOnly: true, showSchools: true, showFeedbackTriage: true,
  }));
  assert.deepEqual(hrefs(directory), ["/platform", "/organizations", "/feedback"]);
  assert.doesNotMatch(directory, /Lesgeven|Mijn school/);
});
