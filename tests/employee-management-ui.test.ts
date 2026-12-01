import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminNavigationView } from "../src/components/admin-portal-view.ts";
import {
  employeeApiErrorMessage,
  employeeImportApiErrorMessage,
  employeeImportErrorMessages,
  profileDraftFrom,
  profilePatchFrom,
  validateEmployeeProfileDraft,
} from "../src/lib/employee-management-ui-core.ts";
import type { EmployeeProfile } from "../src/lib/employee-profile-core.ts";

const profile: EmployeeProfile = {
  id: "bc14fd7e-dd80-4c69-8b61-b1816c6627c6",
  email: "employee@example.test",
  employeeName: "Sam Employee",
  jobTitle: "Instructor",
  department: "Learning",
  phone: "+32 2 555 01 23",
  employeeNumber: "EMP-001",
  role: "MEMBER",
  active: true,
};

test("Admin navigation exposes Employees and marks list and profile routes active", () => {
  const list = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: "/admin/employees" }));
  const profileRoute = renderToStaticMarkup(createElement(AdminNavigationView, { pathname: `/admin/employees/${profile.id}` }));
  assert.match(list, /href="\/admin\/employees"[^>]*aria-current="page"[^>]* aria-label="Medewerkers"/);
  assert.match(profileRoute, /href="\/admin\/employees"[^>]*aria-current="page"[^>]* aria-label="Medewerkers"/);
});

test("profile editor matches the organization profile contract and keeps identity fields read only", () => {
  const draft = profileDraftFrom(profile);
  assert.deepEqual(draft, {
    employeeName: "Sam Employee",
    jobTitle: "Instructor",
    department: "Learning",
    phone: "+32 2 555 01 23",
    employeeNumber: "EMP-001",
  });
  assert.deepEqual(validateEmployeeProfileDraft(draft), {});
  assert.deepEqual(profilePatchFrom({ ...draft, jobTitle: " ", employeeNumber: "  " }), {
    employeeName: "Sam Employee",
    jobTitle: null,
    department: "Learning",
    phone: "+32 2 555 01 23",
    employeeNumber: null,
  });
  assert.equal(validateEmployeeProfileDraft({ ...draft, employeeName: "A" }).employeeName, "Voer een naam van 2 tot 120 tekens in.");
  assert.equal(validateEmployeeProfileDraft({ ...draft, department: "x".repeat(121) }).department, "Gebruik maximaal 120 tekens, zonder controletekens.");
});

test("profile without an organization-specific name can be partially updated", () => {
  const unnamedProfile = { ...profile, employeeName: null };
  const draft = profileDraftFrom(unnamedProfile);
  assert.equal(draft.employeeName, "");
  assert.deepEqual(validateEmployeeProfileDraft(draft, false), {});
  assert.equal(validateEmployeeProfileDraft({ ...draft, employeeName: "A" }, false).employeeName,
    "Voer een naam van 2 tot 120 tekens in.");
  assert.deepEqual(profilePatchFrom({ ...draft, jobTitle: "Senior instructor" }), {
    jobTitle: "Senior instructor",
    department: "Learning",
    phone: "+32 2 555 01 23",
    employeeNumber: "EMP-001",
  });
});

test("API and CSV failures show actionable safe messages without leaking backend details", () => {
  assert.equal(employeeApiErrorMessage(409, { error: "last_owner_required" }), "Je kunt de laatste actieve eigenaar niet deactiveren.");
  assert.equal(employeeApiErrorMessage(409, { error: "employee_number_already_exists" }), "Dit personeelsnummer is al in gebruik binnen je organisatie.");
  assert.equal(employeeApiErrorMessage(503, { error: "private_sql", message: "database password" }), "Medewerkersbeheer is tijdelijk niet beschikbaar. Probeer het zo opnieuw.");
  assert.equal(employeeApiErrorMessage(503, { error: "invitation_delivery_unavailable" }), "Uitnodigingsmail is niet ingesteld. Neem contact op met je beheerder voordat je opnieuw probeert.");
  assert.equal(employeeApiErrorMessage(503, { error: "invitation_delivery_failed" }), "De e-mailprovider kon de uitnodiging niet accepteren. Probeer het zo opnieuw.");
  assert.equal(employeeApiErrorMessage(409, { error: "employee_invitation_unavailable" }), "Deze medewerker kan geen activatie-uitnodiging ontvangen. Het account is mogelijk al actief.");
  assert.deepEqual(employeeImportErrorMessages({ errors: [
    { row: 1, field: "email", code: "missing_required_header" },
    { row: 3, field: "email", code: "duplicate_email", value: "private@example.test" },
    { row: 0, field: "file", code: "file_too_large" },
  ] }), [
    "Kolomkop, email: De kolommen email en name zijn verplicht.",
    "Rij 3, email: Dit e-mailadres komt meer dan één keer voor in het CSV-bestand.",
    "Bestand: Het CSV-bestand mag maximaal 1 MiB groot zijn.",
  ]);
  assert.deepEqual(employeeImportApiErrorMessage(503, { error: "employee_import_unavailable", message: "private database details" }), [
    "De import kon niet worden bevestigd. Controleer de medewerkerslijst voordat je opnieuw probeert.",
  ]);
  assert.equal(employeeApiErrorMessage(503, { error: "invitation_delivery_failed" }, "tr"), "E-posta sağlayıcısı daveti kabul edemedi. Biraz sonra tekrar deneyin.");
  assert.doesNotMatch(JSON.stringify(employeeImportErrorMessages({ errors: [{ row: 2, field: "email", code: "duplicate_email", value: "private@example.test" }] })), /private@example\.test/);
});

test("employee UI sends invitations only from active employee profiles and never auto-invites on create", async () => {
  const source = await readFile(new URL("../src/components/employee-management.tsx", import.meta.url), "utf8");
  assert.match(source, /const employeesEndpoint = "\/api\/organizations\/employees"/);
  assert.match(source, /JSON\.stringify\(\{ email: createEmail, name: createName \}\)/);
  assert.match(source, /form\.append\("file", importFile\)/);
  assert.match(source, /tenantFetch\(`\$\{employeesEndpoint\}\/\$\{encodeURIComponent\(profile\.id\)\}\/profile`,\s*\{\s*method: "PATCH"/);
  assert.match(source, /\/deactivate/);
  assert.match(source, /slice\(0, 100\)/);
  assert.match(source, /Zoeken en filteren gebeurt in deze lijst/);
  assert.match(source, /\$\{employeesEndpoint\}\/\$\{encodeURIComponent\(profile\.id\)\}\/invitation/);
  assert.match(source, /profile\.active && profile\.role === "MEMBER"/);
  assert.match(source, /De e-mailprovider heeft de aanvraag geaccepteerd/);
  assert.match(source, /Open het profiel om een activatie-uitnodiging te sturen/);
  assert.doesNotMatch(source, /activationToken|inviteToken/);
});
