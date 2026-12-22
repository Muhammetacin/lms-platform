import { Pool } from "pg";
import { validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, assertNoHorizontalOverflow, login } from "./support/flows.ts";

let cleanup: (() => Promise<void>) | null = null;
test.afterEach(async () => { await cleanup?.(); cleanup = null; });

// LMS-190 (#269): more than 100 people, a class in the CSV import and inviting a whole class.
test("a large school searches everyone, imports into a class and invites the class", async ({ page, e2e }) => {
  await login(page, e2e.users.ownerA);
  const suffix = crypto.randomUUID().slice(0, 8);
  const team = await apiRequest(page, "/api/organizations/teams", "POST", { name: `Klas ${suffix}`, description: null });
  expect(team.status).toBe(201);
  // Every test of this run shares the school: leave it as small as it was.
  cleanup = async () => {
    const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
    await db.query('DELETE FROM "User" WHERE email LIKE $1', [`groot-%-${suffix}@example.test`]);
    await db.query('DELETE FROM "Team" WHERE name = $1', [`Klas ${suffix}`]);
    await db.end();
  };
  const teamId = (team.body as { team: { id: string } }).team.id;

  await page.goto("/admin/employees");
  await page.getByRole("button", { name: "CSV importeren" }).click();
  const dialog = page.getByRole("dialog", { name: "Leerlingen importeren" });
  const rows = Array.from({ length: 130 }, (_, index) => {
    const number = String(index + 1).padStart(3, "0");
    return `groot-${number}-${suffix}@example.test,Leerling ${number} ${suffix},${index < 3 ? `Klas ${suffix}` : ""}`;
  });
  await dialog.locator('input[name="file"]').setInputFiles({ name: "school.csv", mimeType: "text/csv", buffer: Buffer.from(`email,name,class\n${rows.join("\n")}\n`) });
  await dialog.getByRole("button", { name: "Leerlingen importeren", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "130 leerlingen geïmporteerd" })).toBeVisible();

  const dataRows = page.locator(".employee-list-section tbody tr");
  await expect(dataRows).toHaveCount(50);
  await page.getByRole("button", { name: "Meer tonen" }).click();
  await expect(dataRows).toHaveCount(100);
  await page.getByRole("searchbox", { name: "Zoek leerlingen" }).fill(`Leerling 130 ${suffix}`);
  await expect(dataRows).toHaveCount(1);
  await assertNoHorizontalOverflow(page);

  await page.goto(`/admin/teams/${teamId}`);
  await expect(page.getByRole("list", { name: "Leerlingen van de klas" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Leerling toevoegen" }).click();
  const add = page.getByRole("dialog", { name: "Leerling aan klas toevoegen" });
  await expect(add.getByText(/De keuzelijst toont de eerste 50 van/)).toBeVisible();
  await add.getByRole("searchbox").fill(`Leerling 129 ${suffix}`);
  await expect(add.getByText(/De keuzelijst toont de eerste 50 van/)).toHaveCount(0);
  await add.getByRole("button", { name: "Annuleren" }).click();

  let calls = 0;
  await page.route("**/api/organizations/employees/*/invitation", async (route) => {
    calls += 1;
    await route.fulfill(calls === 2
      ? { status: 503, contentType: "application/json", body: JSON.stringify({ error: "invitation_delivery_failed" }) }
      : { status: 201, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });
  await page.getByRole("button", { name: "Klas uitnodigen" }).click();
  const invite = page.getByRole("dialog", { name: "Hele klas uitnodigen" });
  await expect(invite.getByText(/3 leerlingen van/)).toBeVisible();
  await invite.getByRole("button", { name: "Uitnodigingen versturen" }).click();
  await expect(invite.getByText("2 uitnodigingen verstuurd.")).toBeVisible();
  await expect(invite.getByText(`Niet gelukt voor: Leerling 002 ${suffix}.`)).toBeVisible();
  expect(calls).toBe(3);
  await invite.getByRole("button", { name: "Sluiten" }).click();
  await expect(invite).toHaveCount(0);
});
