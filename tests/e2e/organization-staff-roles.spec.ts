import { Pool } from "pg";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, createCourse, login } from "./support/flows.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";

test("an owner assigns organization roles while a coach manages training and regular members", async ({ page, browser, baseURL, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const result = await db.query<{ name: string }>("SELECT current_database() AS name");
  assertCurrentDatabase(result.rows[0]?.name ?? "");
  const coachContext = await browser.newContext({ baseURL });
  const email = `coach-employee-${crypto.randomUUID()}@example.test`;
  const courseTitle = `Coach-cursus ${crypto.randomUUID().slice(0, 8)}`;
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
    const rolePicker = page.getByRole("combobox", { name: "Organisatierol" });
    await rolePicker.press("ArrowDown");
    await rolePicker.press("End");
    await rolePicker.press("Enter");
    await expect(rolePicker).toHaveText("Beheerder");
    await page.getByRole("button", { name: "Rol opslaan" }).click();
    await expect(page.getByText("Rol opgeslagen.")).toBeVisible();
    await expect(page.locator(".employee-profile-grid").getByText("Beheerder", { exact: true })).toBeVisible();

    await rolePicker.click();
    await page.getByRole("option", { name: "Coach / leraar" }).click();
    await page.getByRole("button", { name: "Rol opslaan" }).click();
    await expect(page.locator(".employee-profile-grid").getByText("Coach / leraar", { exact: true })).toBeVisible();

    const coach = await coachContext.newPage();
    await login(coach, e2e.users.memberA, "/admin");
    await expect(coach.getByRole("link", { name: "Rapportage" })).toHaveCount(0);
    await createCourse(coach, courseTitle);
    expect((await apiRequest(coach, "/api/organizations/teams", "POST", { name: courseTitle, description: null })).status).toBe(201);
    expect((await apiRequest(coach, "/api/organizations/employees", "POST", { email, name: "Coach test member" })).status).toBe(201);
    expect((await apiRequest(coach, "/api/organizations/settings", "PATCH", { name: "Verboden wijziging" })).status).toBe(403);
    expect((await apiRequest(coach, `${memberPath}/role`, "PATCH", { role: "ADMIN" })).status).toBe(403);
    expect((await apiRequest(coach, ownerPath, "PATCH", { name: "Verboden wijziging" })).status).toBe(403);
    expect((await apiRequest(coach, `${ownerPath}/profile`, "PATCH", { employeeName: "Verboden wijziging" })).status).toBe(403);
    expect((await apiRequest(coach, `${ownerPath}/deactivate`, "POST", {})).status).toBe(403);
    await coach.goto("/organizations");
    await expect(coach.getByRole("rowheader", { name: e2e.organizationB.name })).toHaveCount(0);
    await expect(coach.getByRole("button", { name: /Naam wijzigen/ })).toHaveCount(0);

    const events = await db.query('SELECT COUNT(*)::int AS count FROM "AuditEvent" WHERE action = \'EMPLOYEE_ROLE_UPDATED\' AND "targetId" = $1', [memberId]);
    expect(events.rows[0].count).toBe(2);

    await db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerA.email]);
    await expect(db.query('UPDATE "User" SET "platformAdmin" = true WHERE email = $1', [e2e.users.ownerB.email])).rejects.toMatchObject({ code: "23505" });
  } finally {
    await coachContext.close();
    if (memberId) await db.query('UPDATE "OrganizationMembership" SET role = \'MEMBER\' WHERE id = $1', [memberId]);
    await db.query('UPDATE "User" SET "platformAdmin" = false WHERE email IN ($1, $2)', [e2e.users.ownerA.email, e2e.users.ownerB.email]);
    await db.query('DELETE FROM "Course" WHERE "organizationId" = $1 AND title = $2', [e2e.organizationA.id, courseTitle]);
    await db.query('DELETE FROM "Team" WHERE "organizationId" = $1 AND name = $2', [e2e.organizationA.id, courseTitle]);
    await db.query('DELETE FROM "User" WHERE email = $1', [email]);
    await db.end();
  }
});
