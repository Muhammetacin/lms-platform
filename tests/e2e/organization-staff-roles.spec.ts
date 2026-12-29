import { Pool } from "pg";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, createCourse, login } from "./support/flows.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";

test("an owner assigns organization roles while a leraar only reaches their own classes", async ({ page, browser, baseURL, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const result = await db.query<{ name: string }>("SELECT current_database() AS name");
  assertCurrentDatabase(result.rows[0]?.name ?? "");
  const coachContext = await browser.newContext({ baseURL });
  const email = `coach-employee-${crypto.randomUUID()}@example.test`;
  const courseTitle = `Leraar-cursus ${crypto.randomUUID().slice(0, 8)}`;
  let memberId: string | undefined;
  try {
    await login(page, e2e.users.ownerA);
    const entries = await apiRequest(page, "/api/organizations/employees", "GET");
    const { employees } = entries.body as { employees: { id: string; email: string }[] };
    memberId = employees.find((employee) => employee.email === e2e.users.memberA.email)!.id;
    const ownerId = employees.find((employee) => employee.email === e2e.users.ownerA.email)!.id;
    const memberPath = `/api/organizations/employees/${memberId}`;
    const ownerPath = `/api/organizations/employees/${ownerId}`;
    await page.goto(`/admin/employees/${memberId}`);
    const rolePicker = page.getByRole("combobox", { name: "Schoolrol" });
    await rolePicker.press("ArrowDown");
    await rolePicker.press("End");
    await rolePicker.press("Enter");
    await expect(rolePicker).toHaveText("Schoolbeheerder");
    await page.getByRole("button", { name: "Rol opslaan" }).click();
    await expect(page.getByText("Rol opgeslagen.")).toBeVisible();
    await expect(page.locator(".employee-profile-grid").getByText("Schoolbeheerder", { exact: true })).toBeVisible();

    await rolePicker.click();
    await page.getByRole("option", { name: "Leraar" }).click();
    await page.getByRole("button", { name: "Rol opslaan" }).click();
    await expect(page.locator(".employee-profile-grid").getByText("Leraar", { exact: true })).toBeVisible();

    const coach = await coachContext.newPage();
    await login(coach, e2e.users.memberA, "/admin");
    await expect(coach.getByRole("link", { name: "Rapportage" })).toHaveCount(0);
    await createCourse(coach, courseTitle);
    expect((await apiRequest(coach, "/api/organizations/teams", "POST", { name: courseTitle, description: null })).status).toBe(403);
    expect((await apiRequest(coach, "/api/organizations/employees", "POST", { email, name: "Leraar test member" })).status).toBe(403);
    expect((await apiRequest(coach, "/api/organizations/settings", "PATCH", { name: "Verboden wijziging" })).status).toBe(403);
    expect((await apiRequest(coach, `${memberPath}/role`, "PATCH", { role: "ADMIN" })).status).toBe(403);
    expect((await apiRequest(coach, ownerPath, "PATCH", { name: "Verboden wijziging" })).status).toBe(403);
    expect((await apiRequest(coach, `${ownerPath}/profile`, "PATCH", { employeeName: "Verboden wijziging" })).status).toBe(404);
    expect((await apiRequest(coach, `${ownerPath}/deactivate`, "POST", {})).status).toBe(403);

    // Zonder klas ziet de leraar geen klas; de school koppelt hem, daarna ziet hij alleen die klas en wijzigt hij ze niet.
    await coach.goto("/admin/teams");
    await expect(coach.getByRole("heading", { name: "Je zit nog in geen klas" })).toBeVisible();
    await expect(coach.getByRole("button", { name: "Nieuwe klas" })).toHaveCount(0);
    const { team } = (await apiRequest(page, "/api/organizations/teams", "POST", { name: courseTitle, description: null })).body as { team: { id: string } };
    expect((await apiRequest(page, `/api/organizations/teams/${team.id}/members`, "POST", { employeeId: memberId })).status).toBe(201);
    await coach.reload();
    await coach.getByRole("link", { name: courseTitle, exact: true }).click();
    await expect(coach.getByRole("heading", { level: 1, name: courseTitle })).toBeVisible();
    for (const name of ["Lid toevoegen", "Klas archiveren…"]) await expect(coach.getByRole("button", { name })).toHaveCount(0);
    await coach.getByRole("switch", { name: "Scorebord voor deze klas" }).click();
    await expect(coach.getByText("Opgeslagen.")).toBeVisible();

    // De leraar wijzigt het eigen profiel, zonder het lidnummer.
    await coach.goto("/admin/employees");
    await expect(coach.getByRole("button", { name: "Lid toevoegen" })).toHaveCount(0);
    await coach.goto(`/admin/employees/${memberId}`);
    await coach.getByRole("button", { name: "Profiel bewerken" }).click();
    await expect(coach.getByLabel("Lidnummer")).toHaveCount(0);
    await coach.getByLabel("Telefoon").fill("0470 12 34 56");
    await coach.getByRole("button", { name: "Profiel opslaan" }).click();
    await expect(coach.locator(".employee-profile-grid").getByText("0470 12 34 56")).toBeVisible();
    await coach.goto("/organizations");
    await expect(coach).toHaveURL("/admin");
    await expect(coach.getByRole("textbox", { name: "Schoolnaam" })).toHaveCount(0);

    const events = await db.query('SELECT COUNT(*)::int AS count FROM "AuditEvent" WHERE action = \'EMPLOYEE_ROLE_UPDATED\' AND "targetId" = $1', [memberId]);
    expect(events.rows[0].count).toBe(2);

    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await expect(db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerB.email])).rejects.toMatchObject({ code: "23505" });
  } finally {
    await coachContext.close();
    if (memberId) await db.query('UPDATE "OrganizationMembership" SET role = \'MEMBER\', phone = NULL WHERE id = $1', [memberId]);
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email IN ($1, $2)', [e2e.users.ownerA.email, e2e.users.ownerB.email]);
    await db.query('DELETE FROM "Course" WHERE "organizationId" = $1 AND title = $2', [e2e.organizationA.id, courseTitle]);
    await db.query('DELETE FROM "Team" WHERE "organizationId" = $1 AND name = $2', [e2e.organizationA.id, courseTitle]);
    await db.query('DELETE FROM "User" WHERE email = $1', [email]);
    await db.end();
  }
});
