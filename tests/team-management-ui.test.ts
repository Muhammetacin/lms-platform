import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminNavigationView } from "../src/components/admin-portal-view.ts";
import {
  filterAddableEmployees,
  filterTeams,
  teamApiErrorMessage,
  validateTeamDraft,
  type TeamEmployeeOption,
  type TeamListItem,
  type TeamMemberItem,
} from "../src/lib/team-management-ui-core.ts";

const teams: TeamListItem[] = [
  { id: "team-1", name: "Learning", description: "Course content" },
  { id: "team-2", name: "Operations", description: null },
];

test("Admin navigation exposes Teams and activates the overview and detail routes", () => {
  const list = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin/teams" }));
  const detail = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin/teams/team-1" }));
  assert.match(list, /href="\/admin\/teams"[^>]*aria-current="page"[^>]* aria-label="Klassen"/);
  assert.match(detail, /href="\/admin\/teams"[^>]*aria-current="page"[^>]* aria-label="Klassen"/);
});

test("team form validation follows the Team API limits and trimming rules", () => {
  assert.deepEqual(validateTeamDraft("  Learning ", " Course authoring "), {});
  assert.equal(validateTeamDraft(" ", "").name, "Voer een klasnaam van 2 tot 120 tekens in, zonder controletekens.");
  assert.equal(validateTeamDraft("A", "").name, "Voer een klasnaam van 2 tot 120 tekens in, zonder controletekens.");
  assert.equal(validateTeamDraft("A".repeat(121), "").name, "Voer een klasnaam van 2 tot 120 tekens in, zonder controletekens.");
  assert.equal(validateTeamDraft("Learning\nTeam", "").name, "Voer een klasnaam van 2 tot 120 tekens in, zonder controletekens.");
  assert.equal(validateTeamDraft("Learning", "x".repeat(501)).description, "Gebruik maximaal 500 tekens, zonder controletekens.");
  assert.equal(validateTeamDraft("Learning", "Bad\u0000text").description, "Gebruik maximaal 500 tekens, zonder controletekens.");
});

test("team search is explicitly a local filter over the loaded API response", () => {
  assert.deepEqual(filterTeams(teams, "learning"), [teams[0]]);
  assert.deepEqual(filterTeams(teams, "course"), [teams[0]]);
  assert.deepEqual(filterTeams(teams, "missing"), []);
  assert.deepEqual(filterTeams(teams, "  "), teams);
});

test("member picker excludes inactive and already assigned employees while supporting multiple teams", () => {
  const employees: TeamEmployeeOption[] = [
    { id: "employee-1", name: "Alice", email: "alice@example.test", active: true },
    { id: "employee-2", name: "Bob", email: "bob@example.test", active: true },
    { id: "employee-3", name: "Inactive", email: "inactive@example.test", active: false },
  ];
  const members: TeamMemberItem[] = [{ id: "employee-1", employeeName: "Alice", email: "alice@example.test" }];
  assert.deepEqual(filterAddableEmployees(employees, members, ""), [employees[1]]);
  assert.deepEqual(filterAddableEmployees(employees, [], "BOB@"), [employees[1]]);
  assert.deepEqual(filterAddableEmployees(employees, [], "inactive"), []);
  assert.deepEqual(filterAddableEmployees(employees, [], ""), employees.slice(0, 2));
});

test("API errors stay actionable without exposing server details", () => {
  assert.match(teamApiErrorMessage(409, { error: "team_name_conflict" }), /al een klas met deze naam/);
  assert.match(teamApiErrorMessage(409, { error: "team_membership_conflict" }), /al lid/);
  assert.match(teamApiErrorMessage(404, { error: "employee_not_found" }), /alleen actieve leerlingen/);
  assert.match(teamApiErrorMessage(400, { error: "invalid_request" }), /Controleer de klasgegevens/);
  assert.match(teamApiErrorMessage(503, { error: "private_db", details: "password" }), /tijdelijk niet beschikbaar/);
  assert.doesNotMatch(teamApiErrorMessage(503, { error: "private_db", details: "password" }), /password|private_db/);
  assert.match(teamApiErrorMessage(401, { error: "unauthenticated" }), /sessie is verlopen/);
  assert.match(teamApiErrorMessage(403, { error: "forbidden" }), /toestemming/);
  assert.match(teamApiErrorMessage(404, { error: "route_not_found" }), /gegevens zijn niet gevonden/);
  assert.match(teamApiErrorMessage(404, { error: "team_not_found" }), /klas is niet meer beschikbaar/);
});

test("team pages reuse only the tenant-scoped Team, membership, and employee APIs", async () => {
  const source = await readFile(new URL("../src/components/team-management.tsx", import.meta.url), "utf8");
  assert.match(source, /const teamsEndpoint = "\/api\/organizations\/teams"/);
  assert.match(source, /const employeesEndpoint = "\/api\/organizations\/employees"/);
  assert.match(source, /maximaal 100 klassen geladen\. Je zoekt binnen deze lijst/);
  assert.match(source, /maximaal 100 leerlingen en leraren getoond/);
  assert.match(source, /maximaal 100 leerlingen geladen\. Je zoekt binnen deze lijst/);
  assert.match(source, /klaslidmaatschappen definitief\. De leerlingaccounts blijven bestaan/);
  assert.match(source, /dirty=\{teamDirty\}/);
  assert.match(source, /dirty=\{Boolean\(employeeId\)\}/);
  assert.equal(
    (source.match(/method:\s*"DELETE",\s*headers:\s*\{\s*"Content-Type":\s*"application\/json"\s*\}/g) ?? []).length,
    2,
    "Team and member deletion send the JSON content type required by the same-origin guard",
  );
  assert.doesNotMatch(source, /\/api\/organizations\/teams\/[^\s"']*\/assignments/);
});
