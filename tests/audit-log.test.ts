import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminNavigationView } from "../src/components/admin-portal-view.ts";
import {
  DEFAULT_AUDIT_RETENTION_DAYS,
  auditActionLabel,
  auditActions,
  auditHref,
  auditPartyLabel,
  auditRetentionCutoff,
  readAuditFilters,
  readAuditRetentionDays,
} from "../src/lib/audit-log-core.ts";
import { ORGANIZATION_PERMISSION_ROLES, requireOrganizationPermission, type AuthorizationStore } from "../src/lib/authorization-core.ts";
import { AuditAction } from "../src/generated/prisma/enums.ts";

test("retention defaults to one school year and rejects unsafe values", () => {
  assert.equal(DEFAULT_AUDIT_RETENTION_DAYS, 365);
  assert.equal(readAuditRetentionDays(undefined), 365);
  assert.equal(readAuditRetentionDays(" "), 365);
  assert.equal(readAuditRetentionDays("730"), 730);
  for (const value of ["0", "29", "-5", "abc", "12.5", "3651"]) {
    assert.throws(() => readAuditRetentionDays(value), /AUDIT_RETENTION_DAYS/);
  }
  const now = new Date("2026-12-12T10:00:00.000Z");
  assert.equal(auditRetentionCutoff(now, 365).toISOString(), "2025-12-12T10:00:00.000Z");
});

test("every audit action has a filter entry and a Dutch and Turkish label", () => {
  assert.deepEqual([...auditActions].sort(), Object.values(AuditAction).sort());
  for (const action of auditActions) {
    const nl = auditActionLabel(action, "nl");
    const tr = auditActionLabel(action, "tr");
    assert.ok(nl && tr && nl !== tr, action);
    assert.doesNotMatch(nl, /medewerker|student|team|organisatie/i, action);
  }
  assert.equal(auditActionLabel("TEAM_CREATED", "nl"), "Klas aangemaakt");
  assert.equal(auditActionLabel("TEAM_CREATED", "tr"), "Sınıf oluşturuldu");
});

test("filters accept only known actions and positive pages", () => {
  assert.deepEqual(readAuditFilters({}), { action: "", page: 1 });
  assert.deepEqual(readAuditFilters({ action: "CLASS_BADGE_AWARDED", page: "3" }), { action: "CLASS_BADGE_AWARDED", page: 3 });
  assert.deepEqual(readAuditFilters({ action: "DROP TABLE", page: "-1" }), { action: "", page: 1 });
  assert.deepEqual(readAuditFilters({ action: ["TEAM_CREATED"], page: "0" }), { action: "", page: 1 });
  assert.equal(auditHref("/admin/audit", { action: "TEAM_CREATED", page: 1 }, 2), "/admin/audit?action=TEAM_CREATED&page=2");
  assert.equal(auditHref("/admin/audit", { action: "", page: 4 }), "/admin/audit");
});

test("party labels for removed records, the platform administrator and badges", () => {
  assert.equal(auditPartyLabel({ kind: "removed" }, "nl"), "Niet meer aanwezig");
  assert.equal(auditPartyLabel({ kind: "platformAdmin" }, "tr"), "Platform yöneticisi");
  const badge = { kind: "badge" as const, titleNl: "Surah Al-Fatiha", titleTr: "Fatiha suresi", learner: "Ayşe" };
  assert.equal(auditPartyLabel(badge, "nl"), "Surah Al-Fatiha · Ayşe");
  assert.equal(auditPartyLabel(badge, "tr"), "Fatiha suresi · Ayşe");
  assert.equal(auditPartyLabel({ ...badge, titleTr: null, learner: null }, "tr"), "Surah Al-Fatiha");
});

test("only the directeur may view the audit log", async () => {
  assert.equal(ORGANIZATION_PERMISSION_ROLES.VIEW_AUDIT_LOG, "OWNER");
  const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
  const user = { id: "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef", email: "x@example.test", name: null };
  for (const [role, allowed] of [["OWNER", true], ["ADMIN", false], ["COACH", false], ["MEMBER", false]] as const) {
    const store: AuthorizationStore = { async findOrganizationRole() { return role; } };
    const attempt = requireOrganizationPermission(user, organizationId, "VIEW_AUDIT_LOG", store);
    if (allowed) await attempt;
    else await assert.rejects(attempt);
  }
});

test("the menu shows Auditlog only when asked", () => {
  const hidden = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin" }));
  assert.doesNotMatch(hidden, /\/admin\/audit/);
  const shown = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin/audit", showAuditLog: true }));
  assert.match(shown, /href="\/admin\/audit"[^>]*aria-current="page"/);
  const turkish = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin", showAuditLog: true, language: "tr" }));
  assert.match(turkish, /Denetim kaydı/);
  const directory = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/organizations", showAuditLog: true, directoryOnly: true }));
  assert.doesNotMatch(directory, /\/admin\/audit/);
});

test("v1.2.13: the menu shows Scholen only for the platformbeheerder", () => {
  const school = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin", showAuditLog: true }));
  assert.doesNotMatch(school, /href="\/organizations"/);
  const platform = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/organizations", showSchools: true, directoryOnly: true }));
  assert.match(platform, /href="\/organizations"[^>]*aria-current="page"/);
});

test("every audit action has a category with an icon and a word (v1.4.27)", async () => {
  const { auditActions, auditActionCategory, auditCategoryIcons, auditCategoryLabel } = await import("../src/lib/audit-log-core.ts");
  assert.equal(auditActionCategory("EMPLOYEE_DATA_EXPORTED"), "privacy");
  assert.equal(auditActionCategory("ORGANIZATION_DATA_EXPORTED"), "privacy");
  assert.equal(auditActionCategory("EMPLOYEE_ROLE_UPDATED"), "members");
  assert.equal(auditActionCategory("INVITATION_CREATED"), "members");
  assert.equal(auditActionCategory("TEAM_MEMBER_ADDED"), "classes");
  assert.equal(auditActionCategory("COURSE_TEAM_GRANTED"), "courses");
  assert.equal(auditActionCategory("LESSON_DELETED_WITH_HISTORY"), "courses");
  assert.equal(auditActionCategory("CLASS_BADGE_RENEWED"), "badges");
  assert.equal(auditActionCategory("CLASS_ATTENDANCE_RECORDED"), "classbook");
  assert.equal(auditActionCategory("LEADERBOARD_DISABLED"), "school");
  assert.equal(auditActionCategory("ORGANIZATION_RENAMED"), "school");
  for (const action of auditActions) {
    const category = auditActionCategory(action);
    assert.ok(auditCategoryIcons[category]);
    assert.ok(auditCategoryLabel(category, "nl").length > 0 && auditCategoryLabel(category, "tr").length > 0);
  }
});
