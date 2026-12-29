import { test, expect } from "./support/fixtures.ts";
import {
  apiRequest,
  assertControlReachable,
  assertNoHorizontalOverflow,
  login,
  signOutThroughMenu,
} from "./support/flows.ts";

const employeesPath = "/api/organizations/employees";

async function createEmployeeThroughUI(page: Parameters<typeof login>[0], name: string, email: string) {
  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await dialog.getByLabel("Naam leerling").fill(name);
  await dialog.getByLabel("E-mailadres").fill(email);
  const response = page.waitForResponse((candidate) => candidate.request().method() === "POST" && new URL(candidate.url()).pathname === employeesPath);
  await dialog.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  return response;
}

test("employee navigation, create, profile edit, reload persistence, and duplicate conflict", async ({ page, e2e }, testInfo) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Leerlingen" }).click();
  await expect(page).toHaveURL(/\/admin\/employees$/);
  await expect(page.getByRole("heading", { name: "Leerlingen", exact: true })).toBeVisible();
  await expect(page.getByText("Activatie-uitnodigingen verstuur je vanuit het leerlingprofiel.")).toBeVisible();
  await expect(page.getByRole("button", { name: /invitation/i })).toHaveCount(0);

  const search = page.getByRole("searchbox", { name: "Zoek leerlingen" });
  const searchBox = await search.boundingBox();
  expect(searchBox).not.toBeNull();
  for (const picker of await page.locator(".employee-filters .filter-picker-value").all()) {
    const box = await picker.boundingBox();
    expect(box?.y).toBeCloseTo(searchBox!.y, 0);
    expect(box?.height).toBeCloseTo(searchBox!.height, 0);
  }
  const statusFilter = page.locator(".employee-filters summary").filter({ hasText: "Status" });
  await statusFilter.click();
  const activeCheckbox = page.getByRole("checkbox", { name: "Actief", exact: true });
  await expect(activeCheckbox).toHaveCSS("appearance", "none");
  await expect(activeCheckbox).toHaveCSS("width", "18px");
  await activeCheckbox.press("Escape");

  const suffix = crypto.randomUUID().slice(0, 8);
  const employeeName = `LMS-090 Employee ${suffix}`;
  const employeeEmail = `lms090-${suffix}@example.test`;
  const created = await createEmployeeThroughUI(page, employeeName, employeeEmail);
  expect(created.status()).toBe(201);
  await expect(page.getByRole("status").filter({ hasText: "Leerling toegevoegd" })).toBeVisible();
  const employeeCard = page.getByRole("row").filter({ hasText: employeeEmail });
  await expect(employeeCard.getByText("Leerling", { exact: true })).toBeVisible();
  await expect(employeeCard.getByText("Actief", { exact: true })).toBeVisible();
  await employeeCard.getByRole("link", { name: "Profiel bekijken" }).click();
  await expect(page).toHaveURL(/\/admin\/employees\/[0-9a-f-]+$/i);
  await expect(page.getByRole("heading", { name: employeeName, exact: true })).toBeVisible();
  await expect(page.getByText("Activatie-uitnodigingen verstuur je vanuit het leerlingprofiel.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Activatie-uitnodiging versturen" })).toBeVisible();

  await page.getByRole("button", { name: "Profiel bewerken" }).click();
  const editDialog = page.getByRole("dialog", { name: "Leerlingprofiel bewerken" });
  await editDialog.getByLabel("Naam leerling").fill(`${employeeName} Updated`);
  await editDialog.getByLabel("Functie").fill("Learning specialist");
  await editDialog.getByLabel("Groep").fill("Learning");
  await editDialog.getByLabel("Telefoon").fill("+32 2 555 01 23");
  await editDialog.getByLabel("Leerlingnummer").fill(`EMP-${suffix}`);
  // v2.0.41: het statuslabel bleef hier geen pil (icoon boven de tekst, over de hele kolom).
  await expect(editDialog.locator(".employee-readonly-fields .status-badge")).toHaveCSS("display", "flex");
  const profilePatch = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/profile"));
  await editDialog.getByRole("button", { name: "Profiel opslaan" }).click();
  expect((await profilePatch).status()).toBe(200);
  await expect(page.getByRole("status").filter({ hasText: "Profiel opgeslagen" })).toBeVisible();
  await expect(page.getByText("Learning specialist", { exact: true })).toBeVisible();
  await expect(page.getByText("EMP-" + suffix, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: `${employeeName} Updated`, exact: true })).toBeVisible();
  await expect(page.getByText("Learning specialist", { exact: true })).toBeVisible();
  await expect(page.getByText("Learning", { exact: true })).toBeVisible();

  await page.goto("/admin/employees");
  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  const duplicateDialog = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await duplicateDialog.getByLabel("Naam leerling").fill(`Duplicate ${testInfo.title}`);
  await duplicateDialog.getByLabel("E-mailadres").fill(employeeEmail);
  await duplicateDialog.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  await expect(duplicateDialog.getByRole("alert")).toContainText("al in gebruik binnen je school");
  await expect(page.getByRole("status").filter({ hasText: "Leerling toegevoegd" })).toHaveCount(0);
});

test("activation invitation UI prevents duplicate submissions and distinguishes accepted from failed requests", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin/employees");
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `lms052-${suffix}@example.test`;
  const created = await createEmployeeThroughUI(page, `LMS-052 ${suffix}`, email);
  expect(created.status()).toBe(201);
  const employeeCard = page.getByRole("row").filter({ hasText: email });
  await employeeCard.getByRole("link", { name: "Profiel bekijken" }).click();
  // The accessible name changes while the request is pending; keep the locator
  // matched across that state so the disabled assertion observes the same button.
  const inviteButton = page.getByRole("button", { name: /Activatie-uitnodiging versturen|Uitnodiging versturen…/ });
  let calls = 0;
  let releaseFirstResponse: (() => void) | undefined;
  await page.route("**/api/organizations/employees/*/invitation", async (route) => {
    calls += 1;
    if (calls === 1) {
      await new Promise<void>((resolve) => { releaseFirstResponse = resolve; });
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ success: true }) });
      return;
    }
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "invitation_delivery_failed" }) });
  });

  await inviteButton.click();
  await expect(inviteButton).toBeDisabled();
  await inviteButton.click({ force: true });
  expect(calls).toBe(1);
  releaseFirstResponse?.();
  await expect(page.getByRole("status").filter({ hasText: "Uitnodigingsmail geaccepteerd" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "e-mailprovider heeft de aanvraag geaccepteerd" })).toBeVisible();

  await inviteButton.click();
  await expect(page.getByRole("alert").filter({ hasText: "kon de uitnodiging niet accepteren" })).toBeVisible();
});

test("CSV import succeeds atomically and reports row validation failures", async ({ page, e2e }) => {
  await login(page, e2e.users.adminA);
  await page.goto("/admin/employees");
  const suffix = crypto.randomUUID().slice(0, 8);
  await page.getByRole("button", { name: "CSV importeren" }).click();
  const dialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  await dialog.locator('input[name="file"]').setInputFiles({
    name: "employees.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`email,name,jobTitle,department,phone,employeeNumber\nimport-${suffix}@example.test,Imported ${suffix},Instructor,Training,+32 2 555 01 23,IMP-${suffix}\n`),
  });
  const importResponse = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/employees/import"));
  await dialog.getByRole("button", { name: "Leerlingen importeren", exact: true }).click();
  const imported = await importResponse;
  expect(imported.status()).toBe(200);
  await expect(page.getByRole("status").filter({ hasText: "Leerlingen geïmporteerd" })).toBeVisible();
  const importedCard = page.getByRole("row").filter({ hasText: `import-${suffix}@example.test` });
  await expect(importedCard).toBeVisible();
  // v1.4.21 (#215): functie en groep staan op de pagina van de persoon, niet meer in de lijst.
  await importedCard.getByRole("link", { name: "Profiel bekijken" }).click();
  await expect(page.getByText("Instructor", { exact: true })).toBeVisible();
  await expect(page.getByText("Training", { exact: true })).toBeVisible();
  await expect(page.getByText(`IMP-${suffix}`, { exact: true })).toBeVisible();

  await page.goto("/admin/employees");
  await page.getByRole("button", { name: "CSV importeren" }).click();
  const invalidDialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  await invalidDialog.locator('input[name="file"]').setInputFiles({
    name: "invalid-employees.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`email,name\nvalid-${suffix}@example.test,Valid ${suffix}\nnot-an-email,Invalid ${suffix}\n`),
  });
  const invalidResponse = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/employees/import"));
  await invalidDialog.getByRole("button", { name: "Leerlingen importeren", exact: true }).click();
  expect((await invalidResponse).status()).toBe(400);
  await expect(invalidDialog.getByRole("alert")).toContainText("Rij 3, email");
  await expect(invalidDialog.getByRole("alert")).toContainText("Voer een geldig e-mailadres in");
  await expect(page.getByRole("status").filter({ hasText: "Leerlingen geïmporteerd" })).toHaveCount(0);
  const afterInvalidImport = await apiRequest(page, employeesPath, "GET");
  expect((afterInvalidImport.body as { employees: Array<{ email: string }> }).employees.some((employee) => employee.email === `valid-${suffix}@example.test`)).toBe(false);
});

test("confirmed discard clears employee and CSV drafts before reopening", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin/employees");
  await page.route("**/api/organizations/employees", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "employee_management_unavailable" }) });
      return;
    }
    await route.continue();
  });

  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  let createDialog = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await createDialog.getByLabel("Naam leerling").fill("Discard this employee");
  await createDialog.getByLabel("E-mailadres").fill("discard@example.test");
  await createDialog.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  await expect(createDialog.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(createDialog).toHaveCount(0);

  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  createDialog = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await expect(createDialog.getByLabel("Naam leerling")).toHaveValue("");
  await expect(createDialog.getByLabel("E-mailadres")).toHaveValue("");
  await expect(createDialog.getByRole("alert")).toHaveCount(0);
  await createDialog.getByRole("button", { name: "Annuleren", exact: true }).click();
  await expect(createDialog).toHaveCount(0);
  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  createDialog = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await expect(createDialog.getByLabel("Naam leerling")).toHaveValue("");
  await expect(createDialog.getByLabel("E-mailadres")).toHaveValue("");
  await createDialog.getByRole("button", { name: "Annuleren", exact: true }).click();

  await page.getByRole("button", { name: "CSV importeren", exact: true }).click();
  let importDialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  const fileInput = importDialog.getByLabel("CSV-bestand");
  await fileInput.setInputFiles({
    name: "discard.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("email,name\ndiscarded@example.test,Discarded\n"),
  });
  await expect(fileInput).not.toHaveValue("");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(importDialog).toHaveCount(0);

  await page.getByRole("button", { name: "CSV importeren", exact: true }).click();
  importDialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  await expect(importDialog.getByLabel("CSV-bestand")).toHaveValue("");
  await expect(importDialog.getByRole("button", { name: "Leerlingen importeren", exact: true })).toBeDisabled();
});

test("ambiguous employee import failures ask administrators to check the list before retrying", async ({ page, e2e }) => {
  await login(page, e2e.users.adminA);
  await page.goto("/admin/employees");
  let failAsNetwork = false;
  await page.route("**/api/organizations/employees/import", async (route) => {
    if (failAsNetwork) {
      await route.abort();
      return;
    }
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "employee_import_unavailable", message: "private database detail" }) });
  });
  await page.getByRole("button", { name: "CSV importeren", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  await dialog.getByLabel("CSV-bestand").setInputFiles({
    name: "ambiguous.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("email,name\ncheck@example.test,Check Result\n"),
  });
  await dialog.getByRole("button", { name: "Leerlingen importeren", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Controleer de leerlingenlijst voordat je opnieuw probeert");
  await expect(dialog.getByRole("alert")).not.toContainText("Er zijn geen leerlingen geïmporteerd");
  await expect(dialog.getByRole("alert")).not.toContainText("private database detail");
  failAsNetwork = true;
  await dialog.getByRole("button", { name: "Leerlingen importeren", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Controleer de leerlingenlijst voordat je opnieuw probeert");
  await expect(dialog.getByRole("alert")).not.toContainText("Er zijn geen leerlingen geïmporteerd");
});

test("existing profile without an employee name can save other profile fields", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const list = await apiRequest(page, employeesPath, "GET");
  const owner = (list.body as { employees: Array<{ id: string; email: string }> }).employees.find((employee) => employee.email === e2e.users.ownerA.email);
  expect(owner).toBeTruthy();
  const profilePath = `${employeesPath}/${owner!.id}/profile`;
  const initialProfile = await apiRequest(page, profilePath, "GET");
  expect((initialProfile.body as { profile: { employeeName: string | null } }).profile.employeeName).toBeNull();

  // v2.0.41: een bestaand nummer blijft bewaard, ook al is het veld bij personeel niet zichtbaar.
  const hiddenNumber = `STAFF-${owner!.id.slice(0, 8)}`;
  expect((await apiRequest(page, profilePath, "PATCH", { employeeNumber: hiddenNumber })).status).toBe(200);

  await page.goto(`/admin/employees/${owner!.id}`);
  await page.getByRole("button", { name: "Profiel bewerken" }).click();
  const editDialog = page.getByRole("dialog", { name: "Profiel van directeur bewerken" });
  const nameInput = editDialog.getByLabel("Naam directeur");
  await expect(nameInput).toHaveValue("");
  await expect(nameInput).not.toHaveAttribute("required");
  await expect(editDialog.getByLabel("Leerlingnummer")).toHaveCount(0);
  await editDialog.getByLabel("Functie").fill("Organization owner");
  const profilePatch = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/profile"));
  await editDialog.getByRole("button", { name: "Profiel opslaan", exact: true }).click();
  const saved = await profilePatch;
  expect(saved.status()).toBe(200);
  expect(saved.request().postDataJSON()).not.toHaveProperty("employeeName");
  const updatedProfile = (await apiRequest(page, profilePath, "GET")).body as { profile: { employeeName: string | null; jobTitle: string | null; employeeNumber: string | null } };
  expect(updatedProfile.profile.employeeName).toBeNull();
  expect(updatedProfile.profile.jobTitle).toBe("Organization owner");
  expect(updatedProfile.profile.employeeNumber).toBe(hiddenNumber);
});

test("an employee can be deactivated, reactivated, and permanently deleted while the last owner is protected", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin/employees");
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `deactivate-${suffix}@example.test`;
  const response = await createEmployeeThroughUI(page, `Deactivate ${suffix}`, email);
  expect(response.status()).toBe(201);
  const card = page.getByRole("row").filter({ hasText: email });
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Deactiveren…" }).click();
  const confirmation = page.getByRole("dialog", { name: "Leerling deactiveren?" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Annuleren" }).click();
  await expect(card.getByText("Actief", { exact: true })).toBeVisible();

  await card.locator("summary").click();
  await card.getByRole("button", { name: "Deactiveren…" }).click();
  const finalConfirmation = page.getByRole("dialog", { name: "Leerling deactiveren?" });
  const deactivateResponse = page.waitForResponse((candidate) => candidate.request().method() === "POST" && candidate.url().endsWith("/deactivate"));
  await finalConfirmation.getByRole("button", { name: "Leerling deactiveren", exact: true }).click();
  expect((await deactivateResponse).status()).toBe(200);
  await expect(card.getByText("Inactief", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Deactiveren…" })).toHaveCount(0);
  // LMS-160 (#170): an inactive member shows the automatic deletion date, 12 months after deactivation.
  const deletionYear = String(new Date().getUTCFullYear() + 1);
  await expect(card.getByText("Verwijderd op", { exact: true })).toBeVisible();
  await expect(card.locator("dd").filter({ hasText: deletionYear })).toBeVisible();

  const list = await apiRequest(page, employeesPath, "GET");
  const owner = (list.body as { employees: Array<{ id: string; email: string; role: string }> }).employees.find((employee) => employee.email === e2e.users.ownerA.email);
  expect(owner?.role).toBe("OWNER");
  const lastOwner = await apiRequest(page, `${employeesPath}/${owner!.id}/deactivate`, "POST", {});
  expect(lastOwner.status).toBe(409);
  expect(lastOwner.body).toEqual({ error: "last_owner_required" });

  await card.getByRole("link", { name: "Profiel bekijken" }).click();
  const access = page.getByRole("region", { name: "Toegang tot de school" });
  const reactivate = access.getByRole("button", { name: "Leerling heractiveren" });
  const deleteEmployee = access.getByRole("button", { name: "Leerling verwijderen", exact: true });
  await expect(reactivate).toBeVisible();
  await expect(deleteEmployee).toBeVisible();
  await reactivate.click();
  // v1.4.21 (#215): een actieve leerling heeft geen toegangsblok meer; Deactiveren staat in het meer-menu.
  await expect(access).toHaveCount(0);
  await expect(deleteEmployee).toHaveCount(0);
  await page.reload();
  const moreActions = page.locator(".person-hero summary");
  await moreActions.click();
  await expect(page.getByRole("button", { name: "Deactiveren…" })).toBeVisible();

  const employeePath = `${employeesPath}/${new URL(page.url()).pathname.split("/").at(-1)}`;
  const activeDelete = await apiRequest(page, employeePath, "DELETE", {});
  expect(activeDelete).toEqual({ status: 409, body: { error: "employee_must_be_inactive" } });
  await page.getByRole("button", { name: "Deactiveren…" }).click();
  await confirmation.getByRole("button", { name: "Leerling deactiveren", exact: true }).click();
  await expect(access.getByText(/Wordt automatisch verwijderd op .*\d{4}, tenzij je de leerling heractiveert\./)).toBeVisible();
  await deleteEmployee.click();
  const deleteDialog = page.getByRole("dialog", { name: "Leerling definitief verwijderen?" });
  await deleteDialog.getByRole("button", { name: "Annuleren" }).click();
  await expect(deleteEmployee).toBeVisible();
  expect((await apiRequest(page, employeePath, "GET")).status).toBe(200);
  await deleteEmployee.click();
  await deleteDialog.getByRole("button", { name: "Leerling definitief verwijderen", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/employees$/);
  await expect(page.getByRole("heading", { name: "Leerlingen", exact: true })).toBeVisible();
  await expect(card).toHaveCount(0);
  expect((await apiRequest(page, employeePath, "GET")).status).toBe(404);
});

test("invalid and foreign employee IDs return safe not-found behavior", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerB);
  const tenantBList = await apiRequest(page, employeesPath, "GET");
  const ownerB = (tenantBList.body as { employees: Array<{ id: string; email: string }> }).employees.find((employee) => employee.email === e2e.users.ownerB.email);
  expect(ownerB).toBeTruthy();
  await signOutThroughMenu(page);
  await login(page, e2e.users.ownerA);
  const invalidApi = await apiRequest(page, `${employeesPath}/not-a-uuid/profile`, "GET");
  const foreignApi = await apiRequest(page, `${employeesPath}/${ownerB!.id}/profile`, "GET");
  expect(invalidApi.status).toBe(404);
  expect(foreignApi.status).toBe(404);
  expect(foreignApi.body).toEqual(invalidApi.body);
  const foreignPage = await page.goto(`/admin/employees/${ownerB!.id}`);
  expect(foreignPage?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Leerling niet beschikbaar" })).toBeVisible();
});

test("MEMBER access remains restricted while OWNER and ADMIN can manage employees", async ({ page, e2e }) => {
  await login(page, e2e.users.memberA);
  await page.goto("/admin/employees");
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
  expect((await apiRequest(page, employeesPath, "POST", { email: "member-added@example.test", name: "Member Added" })).status).toBe(403);

  expect((await apiRequest(page, "/api/auth/logout", "POST", {})).status).toBe(200);
  await login(page, e2e.users.adminA);
  await page.goto("/admin/employees");
  await expect(page.getByRole("heading", { name: "Leerlingen", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Leerling toevoegen" })).toBeVisible();
});

test("responsive layouts, keyboard dialogs, list failures, and unavailable email delivery", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin/employees");
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await assertNoHorizontalOverflow(page);
    await assertControlReachable(page, page.getByRole("button", { name: "Leerling toevoegen", exact: true }));
  }

  const addButton = page.getByRole("button", { name: "Leerling toevoegen", exact: true });
  await addButton.click();
  const dialog = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await expect(dialog.getByLabel("Naam leerling")).toBeFocused();
  await dialog.getByLabel("Naam leerling").fill("Unsaved employee");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", { name: "Wijzigingen verwerpen?" });
  await discard.getByRole("button", { name: "Verder bewerken" }).click();
  await expect(dialog.getByLabel("Naam leerling")).toHaveValue("Unsaved employee");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(addButton).toBeFocused();

  await page.route("**/api/organizations/employees", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "employee_management_unavailable" }) });
      return;
    }
    if (route.request().method() === "POST") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "employee_management_unavailable", message: "private database detail" }) });
      return;
    }
    await route.continue();
  });
  await page.reload();
  await expect(page.locator(".employee-error-panel")).toContainText("Leerlinggegevens zijn tijdelijk niet beschikbaar");
  await expect(page.getByText("Activatie-uitnodigingen verstuur je vanuit het leerlingprofiel.")).toBeVisible();
  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  const failedCreate = page.getByRole("dialog", { name: "Leerling toevoegen" });
  await failedCreate.getByLabel("Naam leerling").fill("Failure case");
  await failedCreate.getByLabel("E-mailadres").fill(`failure-${crypto.randomUUID().slice(0, 8)}@example.test`);
  await failedCreate.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  await expect(failedCreate.getByRole("alert")).toContainText("tijdelijk niet beschikbaar");
  await expect(failedCreate.getByRole("alert")).not.toContainText("private database detail");
  await expect(page.getByRole("status").filter({ hasText: "Leerling toegevoegd" })).toHaveCount(0);
});
