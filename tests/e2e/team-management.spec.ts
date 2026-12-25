import { expect, test } from "./support/fixtures.ts";
import {
  apiRequest,
  assertControlReachable,
  assertNoHorizontalOverflow,
  login,
} from "./support/flows.ts";
import { allButLanguage } from "./support/language.ts";

const teamsPath = "/api/organizations/teams";
const employeesPath = "/api/organizations/employees";

type ApiBody = Record<string, unknown>;

test("persisted existing teams return distinct detail, empty membership, and employee responses", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const suffix = crypto.randomUUID().slice(0, 8);
  const teamName = `LMS-091 persisted ${suffix}`;
  const createTeam = await apiRequest(page, teamsPath, "POST", { name: teamName, description: "Persisted klas check" });
  expect(createTeam.status).toBe(201);
  const team = (createTeam.body as { team: { id: string; name: string } }).team;

  // These are real same-origin route requests backed by the isolated PostgreSQL E2E database.
  const [detail, members, employees] = await Promise.all([
    apiRequest(page, teamsPath + "/" + team.id, "GET"),
    apiRequest(page, teamsPath + "/" + team.id + "/members", "GET"),
    apiRequest(page, employeesPath, "GET"),
  ]);
  expect(detail.status).toBe(200);
  expect(detail.body).toMatchObject({ team: { id: team.id, name: teamName, description: "Persisted klas check" } });
  expect(members.status).toBe(200);
  expect(members.body).toEqual({ members: [] });
  expect(employees.status).toBe(200);
  expect((employees.body as { employees: unknown[] }).employees).toBeInstanceOf(Array);

  await page.goto("/admin/teams/" + team.id);
  await expect(page.getByRole("heading", { name: teamName })).toBeVisible();
  await expect(page.getByRole("button", { name: "Leerling toevoegen" })).toBeEnabled();

  const employee = await apiRequest(page, employeesPath, "POST", {
    email: `lms091-persisted-${suffix}@example.test`,
    name: `Persisted Employee ${suffix}`,
  });
  expect(employee.status).toBe(201);
  const employeeId = (employee.body as { employee: { id: string } }).employee.id;
  const added = await apiRequest(page, teamsPath + "/" + team.id + "/members", "POST", { employeeId });
  expect(added.status).toBe(201);

  const populated = await apiRequest(page, teamsPath + "/" + team.id + "/members", "GET");
  expect(populated.status).toBe(200);
  expect(populated.body).toMatchObject({ members: [{ id: employeeId, email: `lms091-persisted-${suffix}@example.test` }] });

  await page.goto("/admin/teams/" + team.id);
  await expect(page.getByRole("heading", { name: teamName })).toBeVisible();
  await expect(page.getByRole("button", { name: "Leerling toevoegen" })).toBeEnabled();
  await expect(page.locator(".team-member-card")).toContainText(`lms091-persisted-${suffix}@example.test`);
  await page.reload();
  await expect(page.getByRole("heading", { name: teamName })).toBeVisible();
  await expect(page.locator(".team-member-card")).toContainText(`lms091-persisted-${suffix}@example.test`);

  const removed = await apiRequest(page, teamsPath + "/" + team.id + "/members/" + employeeId, "DELETE", {});
  expect(removed.status).toBe(200);
  const emptyAgain = await apiRequest(page, teamsPath + "/" + team.id + "/members", "GET");
  expect(emptyAgain.status).toBe(200);
  expect(emptyAgain.body).toEqual({ members: [] });
  const deleted = await apiRequest(page, teamsPath + "/" + team.id, "DELETE", {});
  expect(deleted.status).toBe(200);
});

test("the archived tab lists only archived classes and puts a class back", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const suffix = crypto.randomUUID().slice(0, 8);
  const activeName = `Actieve klas ${suffix}`;
  const archivedName = `Oude klas ${suffix}`;
  const ids: string[] = [];
  for (const name of [activeName, archivedName]) {
    const created = await apiRequest(page, teamsPath, "POST", { name });
    expect(created.status).toBe(201);
    ids.push((created.body as { team: { id: string } }).team.id);
  }
  expect((await apiRequest(page, `${teamsPath}/${ids[1]}`, "PATCH", { archived: true })).status).toBe(200);

  await page.goto("/admin/teams");
  await expect(page.getByRole("link", { name: activeName, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: archivedName, exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Gearchiveerd", exact: true }).click();
  await expect(page.getByRole("link", { name: archivedName, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: activeName, exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: archivedName, exact: true }).click();
  await page.getByRole("button", { name: "Terugzetten", exact: true }).click();
  await expect(page.getByRole("button", { name: "Klas archiveren…" })).toBeVisible();
  await page.goto("/admin/teams");
  await expect(page.getByRole("link", { name: archivedName, exact: true })).toBeVisible();

  for (const id of ids) expect((await apiRequest(page, `${teamsPath}/${id}`, "DELETE", {})).status).toBe(200);
});

test("team overview creates, validates, edits, searches, and discards unsaved team forms", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Klassen" }).click();
  await expect(page).toHaveURL(/\/admin\/teams$/);
  await expect(page.getByRole("heading", { name: "Er zijn nog geen klassen" })).toBeVisible();

  const suffix = crypto.randomUUID().slice(0, 8);
  const teamName = `LMS-091 Klas ${suffix}`;
  const createTeam = page.getByRole("button", { name: "Nieuwe klas", exact: true });
  await expect(createTeam).toHaveText("Nieuwe klas");
  await expect(createTeam.locator("svg")).toBeVisible();
  await createTeam.click();
  const discardedDialog = page.getByRole("dialog", { name: "Klas aanmaken" });
  await discardedDialog.getByLabel("Klasnaam").fill("Discard this draft");
  await page.keyboard.press("Escape");
  const discardDialog = page.getByRole("dialog", { name: "Wijzigingen verwerpen?" });
  await discardDialog.getByRole("button", { name: "Verder bewerken" }).click();
  await expect(discardedDialog.getByLabel("Klasnaam")).toHaveValue("Discard this draft");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(discardedDialog).toHaveCount(0);
  await expect(createTeam).toBeFocused();

  await createTeam.click();
  let dialog = page.getByRole("dialog", { name: "Klas aanmaken" });
  await expect(dialog.getByLabel("Klasnaam")).toHaveValue("");
  await dialog.getByRole("button", { name: "Klas aanmaken", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Voer een klasnaam van 2 tot 120 tekens in");

  await dialog.getByLabel("Klasnaam").fill(teamName);
  await dialog.getByLabel("Beschrijving (optioneel)").fill("LMS-091 acceptance klas");
  const createResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === teamsPath);
  await dialog.getByRole("button", { name: "Klas aanmaken", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  const createdBody = await created.json() as { team: { id: string } };
  await expect(page.getByRole("status").filter({ hasText: "Klas aangemaakt" })).toBeVisible();
  // v1.4.21 (#215): een klas is een rij in de lijst; Bewerken staat in het meer-menu.
  const teamCard = page.getByRole("row").filter({ hasText: teamName });
  await expect(teamCard).toContainText("LMS-091 acceptance klas");

  await page.getByRole("button", { name: "Nieuwe klas", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Klas aanmaken" });
  await dialog.getByLabel("Klasnaam").fill(teamName);
  const duplicateResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === teamsPath);
  await dialog.getByRole("button", { name: "Klas aanmaken", exact: true }).click();
  expect((await duplicateResponse).status()).toBe(409);
  await expect(dialog.getByRole("alert")).toContainText("Er bestaat al een klas met deze naam");
  await expect(page.getByRole("status").filter({ hasText: "Klas aangemaakt" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Annuleren", exact: true }).click();
  let cancelConfirmation = page.getByRole("dialog", { name: "Wijzigingen verwerpen?" });
  await cancelConfirmation.getByRole("button", { name: "Verder bewerken" }).click();
  await expect(dialog.getByLabel("Klasnaam")).toHaveValue(teamName);
  await dialog.getByRole("button", { name: "Annuleren", exact: true }).click();
  cancelConfirmation = page.getByRole("dialog", { name: "Wijzigingen verwerpen?" });
  await cancelConfirmation.getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await teamCard.locator("summary").click();
  await teamCard.getByRole("button", { name: "Bewerken", exact: true }).click();
  const editDialog = page.getByRole("dialog", { name: "Klas bewerken" });
  await expect(editDialog.getByLabel("Klasnaam")).toHaveValue(teamName);
  await editDialog.getByLabel("Beschrijving (optioneel)").fill("Updated LMS-091 description");
  const patchResponse = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes(teamsPath + "/" + createdBody.team.id));
  await editDialog.getByRole("button", { name: "Wijzigingen opslaan" }).click();
  expect((await patchResponse).status()).toBe(200);
  await expect(teamCard).toContainText("Updated LMS-091 description");
  await expect(page.getByRole("status").filter({ hasText: "Klas bijgewerkt" })).toBeVisible();

  await teamCard.locator("summary").click();
  await teamCard.getByRole("button", { name: "Bewerken", exact: true }).click();
  const dirtyEdit = page.getByRole("dialog", { name: "Klas bewerken" });
  await dirtyEdit.getByLabel("Beschrijving (optioneel)").fill("Discard this klas description");
  await page.keyboard.press("Escape");
  const continueEdit = page.getByRole("dialog", { name: "Wijzigingen verwerpen?" });
  await continueEdit.getByRole("button", { name: "Verder bewerken" }).click();
  await expect(dirtyEdit.getByLabel("Beschrijving (optioneel)")).toHaveValue("Discard this klas description");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Wijzigingen verwerpen?" }).getByRole("button", { name: "Wijzigingen verwerpen", exact: true }).click();
  await expect(dirtyEdit).toHaveCount(0);
  await expect(teamCard).toContainText("Updated LMS-091 description");

  await page.getByLabel("Zoek in geladen klassen").fill("updated lms-091");
  await expect(teamCard).toBeVisible();
  await page.getByLabel("Zoek in geladen klassen").fill("not present");
  await expect(page.locator(".team-list-panel").getByRole("status")).toContainText("Geen klassen gevonden in de geladen lijst");
  await page.getByLabel("Zoek in geladen klassen").fill("");

  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await assertNoHorizontalOverflow(page);
    await assertControlReachable(page, createTeam);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("active employees can belong to multiple teams and team removal and deletion preserve employee accounts", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  await page.goto("/admin/teams");
  const suffix = crypto.randomUUID().slice(0, 8);
  const employeeName = `LMS-091 Employee ${suffix}`;
  const employeeEmail = `lms091-${suffix}@example.test`;
  const employeeResult = await apiRequest(page, employeesPath, "POST", { email: employeeEmail, name: employeeName });
  expect(employeeResult.status).toBe(201);
  const employee = (employeeResult.body as { employee: { id: string } }).employee;

  const primaryTeam = `LMS-091 Primary ${suffix}`;
  await page.getByRole("button", { name: "Nieuwe klas", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Klas aanmaken" });
  await dialog.getByLabel("Klasnaam").fill(primaryTeam);
  await dialog.getByRole("button", { name: "Klas aanmaken", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Klas aangemaakt" })).toBeVisible();
  const primaryCard = page.getByRole("row").filter({ hasText: primaryTeam });
  await primaryCard.getByRole("link", { name: `${primaryTeam} bekijken` }).click();
  await expect(page.getByRole("heading", { name: primaryTeam, exact: true })).toBeVisible();

  const primaryAdd = page.getByRole("button", { name: "Leerling toevoegen", exact: true });
  await primaryAdd.click();
  dialog = page.getByRole("dialog", { name: "Leerling aan klas toevoegen" });
  await dialog.getByRole("combobox", { name: "Actieve leerling" }).click();
  await dialog.getByRole("option", { name: new RegExp(employeeEmail) }).click();
  const addResponse = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/members"));
  await dialog.getByRole("button", { name: "Aan klas toevoegen", exact: true }).click();
  expect((await addResponse).status()).toBe(201);
  await expect(page.locator(".team-member-card").filter({ hasText: employeeEmail })).toBeVisible();
  const primaryTeamId = new URL(page.url()).pathname.split("/").at(-1)!;
  await assertNoHorizontalOverflow(page);
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await assertNoHorizontalOverflow(page);
    await assertControlReachable(page, primaryAdd);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole("navigation", { name: "Kruimelpad" }).getByRole("link", { name: "Klassen" }).click();
  const secondTeamName = `LMS-091 Secondary ${suffix}`;
  await page.getByRole("button", { name: "Nieuwe klas", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Klas aanmaken" });
  await dialog.getByLabel("Klasnaam").fill(secondTeamName);
  await dialog.getByRole("button", { name: "Klas aanmaken", exact: true }).click();
  const secondCard = page.getByRole("row").filter({ hasText: secondTeamName });
  await secondCard.getByRole("link", { name: `${secondTeamName} bekijken` }).click();
  await page.getByRole("button", { name: "Leerling toevoegen", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Leerling aan klas toevoegen" });
  await dialog.getByRole("combobox", { name: "Actieve leerling" }).click();
  await dialog.getByRole("option", { name: new RegExp(employeeEmail) }).click();
  await dialog.getByRole("button", { name: "Aan klas toevoegen", exact: true }).click();
  await expect(page.locator(".team-member-card").filter({ hasText: employeeEmail })).toBeVisible();
  const secondTeamId = new URL(page.url()).pathname.split("/").at(-1)!;
  const membersBeforeDelete = await apiRequest(page, teamsPath + "/" + secondTeamId + "/members", "GET");
  expect(membersBeforeDelete.status).toBe(200);
  expect((membersBeforeDelete.body as { members: Array<{ id: string }> }).members.some(({ id }) => id === employee.id)).toBe(true);
  const primaryMembersBeforeRemove = await apiRequest(page, teamsPath + "/" + primaryTeamId + "/members", "GET");
  expect((primaryMembersBeforeRemove.body as { members: Array<{ id: string }> }).members.some(({ id }) => id === employee.id)).toBe(true);

  await page.getByRole("navigation", { name: "Kruimelpad" }).getByRole("link", { name: "Klassen" }).click();
  await primaryCard.getByRole("link", { name: `${primaryTeam} bekijken` }).click();
  const memberCard = page.locator(".team-member-card").filter({ hasText: employeeEmail });
  await memberCard.locator("summary").click();
  await memberCard.getByRole("button", { name: "Uit klas halen…" }).click();
  let confirmation = page.getByRole("dialog", { name: "Leerling uit klas verwijderen?" });
  await expect(confirmation).toContainText("Het leerlingaccount blijft bestaan");
  await confirmation.getByRole("button", { name: "Annuleren" }).click();
  await expect(page.locator(".team-member-card").filter({ hasText: employeeEmail })).toBeVisible();
  await memberCard.locator("summary").click();
  await memberCard.getByRole("button", { name: "Uit klas halen…" }).click();
  confirmation = page.getByRole("dialog", { name: "Leerling uit klas verwijderen?" });
  const removeResponse = page.waitForResponse((response) => response.request().method() === "DELETE" && response.url().endsWith("/members/" + employee.id));
  await confirmation.getByRole("button", { name: "Uit klas verwijderen", exact: true }).click();
  expect((await removeResponse).status()).toBe(200);
  await expect(page.locator(".team-member-card").filter({ hasText: employeeEmail })).toHaveCount(0);
  const primaryMembersAfterRemove = await apiRequest(page, teamsPath + "/" + primaryTeamId + "/members", "GET");
  expect((primaryMembersAfterRemove.body as { members: Array<{ id: string }> }).members.some(({ id }) => id === employee.id)).toBe(false);
  const secondaryMembersAfterRemove = await apiRequest(page, teamsPath + "/" + secondTeamId + "/members", "GET");
  expect((secondaryMembersAfterRemove.body as { members: Array<{ id: string }> }).members.some(({ id }) => id === employee.id)).toBe(true);

  await page.getByRole("navigation", { name: "Kruimelpad" }).getByRole("link", { name: "Klassen" }).click();
  await secondCard.locator("summary").click();
  await secondCard.getByRole("button", { name: "Verwijderen…", exact: true }).click();
  confirmation = page.getByRole("dialog", { name: "Klas verwijderen?" });
  await expect(confirmation).toContainText("klaslidmaatschappen definitief");
  await expect(confirmation).toContainText("De leerlingaccounts blijven bestaan");
  await confirmation.getByRole("button", { name: "Annuleren" }).click();
  await expect(secondCard).toBeVisible();
  await secondCard.locator("summary").click();
  await secondCard.getByRole("button", { name: "Verwijderen…", exact: true }).click();
  confirmation = page.getByRole("dialog", { name: "Klas verwijderen?" });
  const deleteResponse = page.waitForResponse((response) => response.request().method() === "DELETE" && response.url().endsWith("/" + secondTeamId));
  await confirmation.getByRole("button", { name: "Klas verwijderen", exact: true }).click();
  expect((await deleteResponse).status()).toBe(200);
  await expect(secondCard).toHaveCount(0);

  const remainingEmployees = await apiRequest(page, employeesPath, "GET");
  const found = (remainingEmployees.body as { employees: Array<{ id: string; email: string; active: boolean }> }).employees.find(({ id }) => id === employee.id);
  expect(found).toMatchObject({ id: employee.id, email: employeeEmail, active: true });
  expect((await apiRequest(page, teamsPath + "/" + secondTeamId + "/members", "GET")).status).toBe(404);
});

test("inactive employees cannot be added and list and member API failures have retry states", async ({ page, e2e }) => {
  await login(page, e2e.users.adminA);
  const suffix = crypto.randomUUID().slice(0, 8);
  const teamResult = await apiRequest(page, teamsPath, "POST", { name: `LMS-091 Admin ${suffix}`, description: null });
  expect(teamResult.status).toBe(201);
  const team = (teamResult.body as { team: { id: string; name: string } }).team;
  const employeeResult = await apiRequest(page, employeesPath, "POST", { email: `lms091-inactive-${suffix}@example.test`, name: `Inactive ${suffix}` });
  expect(employeeResult.status).toBe(201);
  const employee = (employeeResult.body as { employee: { id: string } }).employee;
  const deactivated = await apiRequest(page, employeesPath + "/" + employee.id + "/deactivate", "POST", {});
  expect(deactivated.status).toBe(200);
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members", "POST", { employeeId: employee.id })).status).toBe(404);

  let releaseTeamList: () => void = () => {};
  const teamListGate = new Promise<void>((resolve) => { releaseTeamList = resolve; });
  await page.route("**/api/organizations/teams", async (route) => {
    if (route.request().method() === "GET") {
      await teamListGate;
      await route.continue();
      return;
    }
    await route.continue();
  });
  const initialNavigation = page.goto("/admin/teams");
  await expect(page.getByRole("status")).toContainText("Klassen laden");
  releaseTeamList();
  await initialNavigation;
  await expect(page.getByRole("link", { name: team.name, exact: true })).toBeVisible();
  await page.unroute("**/api/organizations/teams");

  await page.route("**/api/organizations/teams", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "team_management_unavailable", details: "private backend data" }) });
      return;
    }
    await route.continue();
  });
  await page.goto("/admin/teams");
  await expect(page.getByRole("heading", { name: "Klassen niet beschikbaar" })).toBeVisible();
  await expect(page.locator(".team-error-panel")).not.toContainText("private backend data");
  await page.unroute("**/api/organizations/teams");
  await page.getByRole("button", { name: "Probeer opnieuw" }).click();
  await expect(page.getByRole("link", { name: team.name, exact: true })).toBeVisible();

  await page.route("**/api/organizations/teams/*/members", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "team_membership_unavailable" }) });
      return;
    }
    await route.continue();
  });
  await page.goto("/admin/teams/" + team.id);
  await expect(page.getByText("Klaslidmaatschappen zijn tijdelijk niet beschikbaar", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Probeer opnieuw" })).toBeVisible();
  await page.unroute("**/api/organizations/teams/*/members");
  await page.getByRole("button", { name: "Probeer opnieuw" }).click();
  await expect(page.getByText("Deze klas heeft nog geen leerlingen of leraren.")).toBeVisible();
  await page.route("**/api/organizations/employees", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "employee_management_unavailable" }) });
      return;
    }
    await route.continue();
  });
  await page.goto("/admin/teams/" + team.id);
  await expect(page.getByText("De leerlingenlijst is tijdelijk niet beschikbaar", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Leerling toevoegen", exact: true })).toBeDisabled();
  await page.unroute("**/api/organizations/employees");
  await page.getByRole("button", { name: "Leerlingenlijst opnieuw laden" }).click();
  await expect(page.getByRole("button", { name: "Leerling toevoegen", exact: true })).toBeEnabled();
  await expect(page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Klassen" })).toHaveAttribute("aria-current", "page");
});

test("MEMBER retains team reads without other employees' protected fields and cannot manage teams", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const teamResult = await apiRequest(page, teamsPath, "POST", { name: `LMS-091 Privacy ${crypto.randomUUID().slice(0, 8)}`, description: null });
  expect(teamResult.status).toBe(201);
  const team = (teamResult.body as { team: { id: string } }).team;
  const employeeResult = await apiRequest(page, employeesPath, "POST", { email: `lms091-private-${crypto.randomUUID().slice(0, 8)}@example.test`, name: "Private Teammate" });
  expect(employeeResult.status).toBe(201);
  const otherEmployee = (employeeResult.body as { employee: { id: string } }).employee;
  const employeeList = await apiRequest(page, employeesPath, "GET");
  const memberEmployee = (employeeList.body as { employees: Array<{ id: string; email: string }> }).employees.find(({ email }) => email === e2e.users.memberA.email);
  expect(memberEmployee).toBeTruthy();
  await apiRequest(page, employeesPath + "/" + memberEmployee!.id + "/profile", "PATCH", { jobTitle: "Member self title", department: "Member self department" });
  await apiRequest(page, employeesPath + "/" + otherEmployee.id + "/profile", "PATCH", { jobTitle: "Private title", department: "Private department" });
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members", "POST", { employeeId: memberEmployee!.id })).status).toBe(201);
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members", "POST", { employeeId: otherEmployee.id })).status).toBe(201);

  await page.context().clearCookies(allButLanguage);
  await login(page, e2e.users.memberA);
  const teamList = await apiRequest(page, teamsPath, "GET");
  expect(teamList.status).toBe(200);
  const memberList = await apiRequest(page, teamsPath + "/" + team.id + "/members", "GET");
  expect(memberList.status).toBe(200);
  const members = (memberList.body as { members: ApiBody[] }).members;
  const self = members.find(({ id }) => id === memberEmployee!.id)!;
  expect(self).toMatchObject({ jobTitle: "Member self title", department: "Member self department" });
  const other = members.find(({ id }) => id === otherEmployee.id)!;
  expect(other).not.toHaveProperty("jobTitle");
  expect(other).not.toHaveProperty("department");
  expect(other).not.toHaveProperty("userId");
  expect(other).not.toHaveProperty("email");
  expect(other).toHaveProperty("employeeName", "Private Teammate");
  // A learner sees only their own record in the member list, and cannot open someone else's (LMS-156).
  const visibleEmployees = (await apiRequest(page, employeesPath, "GET")).body as { employees: Array<{ id: string }> };
  expect(visibleEmployees.employees.map(({ id }) => id)).toEqual([memberEmployee!.id]);
  expect((await apiRequest(page, employeesPath + "/" + otherEmployee.id, "GET")).status).toBe(404);
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members", "POST", { employeeId: otherEmployee.id })).status).toBe(403);
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members/" + otherEmployee.id, "DELETE")).status).toBe(403);

  await page.goto("/admin/teams");
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Beheer" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Klas aanmaken" })).toHaveCount(0);
});

test("foreign and invalid Team identifiers use safe not-found behavior", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const teamResult = await apiRequest(page, teamsPath, "POST", { name: `LMS-091 Foreign ${crypto.randomUUID().slice(0, 8)}`, description: null });
  const team = (teamResult.body as { team: { id: string } }).team;
  const employees = await apiRequest(page, employeesPath, "GET");
  const employee = (employees.body as { employees: Array<{ id: string; email: string }> }).employees.find(({ email }) => email === e2e.users.ownerA.email)!;

  await page.context().clearCookies(allButLanguage);
  await login(page, e2e.users.ownerB);
  const foreignDetail = await apiRequest(page, teamsPath + "/" + team.id, "GET");
  const missingDetail = await apiRequest(page, teamsPath + "/" + crypto.randomUUID(), "GET");
  expect(foreignDetail.status).toBe(404);
  expect(foreignDetail.body).toEqual(missingDetail.body);
  expect(foreignDetail.body).toEqual({ error: "team_not_found" });
  expect((await apiRequest(page, teamsPath + "/not-a-uuid", "GET")).status).toBe(404);
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members", "GET")).status).toBe(404);
  expect((await apiRequest(page, teamsPath + "/" + team.id + "/members", "POST", { employeeId: employee.id })).status).toBe(404);
  await page.goto("/admin/teams/not-a-uuid");
  await expect(page.getByRole("heading", { name: "Klas niet beschikbaar" })).toBeVisible();
  await expect(page.getByText("Deze klas is niet meer beschikbaar in je school.")).toBeVisible();
});
