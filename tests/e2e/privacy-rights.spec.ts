import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { expect, test } from "./support/fixtures.ts";
import { apiRequest, login } from "./support/flows.ts";
import { readZip } from "../support-zip.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";

/** LMS-159 (#169): right of access (export) and right to be forgotten (delete). */
async function database() {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const result = await db.query<{ name: string }>("SELECT current_database() AS name");
  assertCurrentDatabase(result.rows[0]?.name ?? "");
  return db;
}

test("a learner downloads their own data and nobody else's", async ({ page, e2e }) => {
  await login(page, e2e.users.memberA);
  await page.goto("/learn/profile");
  // v1.4.15 (#212): "Mijn gegevens" staat ingeklapt onderaan het profiel.
  await page.locator(".profile-data > summary").click();
  await expect(page.getByRole("link", { name: "Mijn gegevens downloaden" })).toBeVisible();
  const own = await page.request.get("/api/learn/export");
  expect(own.status()).toBe(200);
  expect(own.headers()["content-disposition"]).toMatch(/^attachment; filename="kademe-gegevens-\d{4}-\d{2}-\d{2}\.json"$/);
  expect(own.headers()["cache-control"]).toContain("no-store");
  const data = await own.json();
  expect(data).toMatchObject({ format: "kademe-personal-data", version: 1, school: e2e.organizationA.name, person: { email: e2e.users.memberA.email, role: "MEMBER" } });
  expect(JSON.stringify(data)).not.toContain("passwordHash");
  expect(JSON.stringify(data)).not.toContain(e2e.users.ownerA.email);

  const { employees } = (await apiRequest(page, "/api/organizations/employees", "GET")).body as { employees: Array<{ id: string }> };
  expect((await page.request.get(`/api/organizations/employees/${employees[0]!.id}/export`)).status()).toBe(403);
});

test("the school exports a member's data, which is audited, and a foreign school cannot", async ({ page, browser, baseURL, e2e }) => {
  const db = await database();
  try {
    await login(page, e2e.users.ownerA);
    const { employees } = (await apiRequest(page, "/api/organizations/employees", "GET")).body as { employees: Array<{ id: string; email: string }> };
    const member = employees.find(({ email }) => email === e2e.users.memberA.email)!;
    await page.goto(`/admin/employees/${member.id}`);
    // v1.4.21 (#215): downloaden staat in het meer-menu van de persoon.
    await page.locator(".person-hero summary").click();
    await expect(page.getByRole("link", { name: "Gegevens downloaden" })).toHaveAttribute("href", `/api/organizations/employees/${member.id}/export`);
    const response = await page.request.get(`/api/organizations/employees/${member.id}/export`);
    expect(response.status()).toBe(200);
    expect((await response.json()).person.email).toBe(e2e.users.memberA.email);
    const audit = await db.query('SELECT COUNT(*)::int AS count FROM "AuditEvent" WHERE action = \'EMPLOYEE_DATA_EXPORTED\' AND "targetId" = $1', [member.id]);
    expect(audit.rows[0].count).toBeGreaterThanOrEqual(1);

    const foreign = await browser.newContext({ baseURL });
    try {
      const other = await foreign.newPage();
      await login(other, e2e.users.ownerB);
      expect((await other.request.get(`/api/organizations/employees/${member.id}/export`)).status()).toBe(404);
    } finally {
      await foreign.close();
    }
  } finally {
    await db.end();
  }
});

test("the directeur downloads the whole school from the dashboard, which is audited, and a schoolbeheerder cannot", async ({ page, browser, baseURL, e2e }) => {
  const db = await database();
  try {
    await login(page, e2e.users.ownerA);
    await page.goto("/admin");
    const pending = page.waitForEvent("download");
    await page.getByRole("link", { name: "Schoolgegevens downloaden" }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toMatch(/^kademe-school-\d{4}-\d{2}-\d{2}\.zip$/);
    const files = readZip(await readFile(await download.path()));
    const members = files.get("tabellen/leden.csv")!.toString();
    expect(members).toContain(e2e.users.memberA.email);
    expect(members).not.toContain(e2e.users.ownerB.email);
    const audit = await db.query('SELECT COUNT(*)::int AS count FROM "AuditEvent" WHERE action = \'ORGANIZATION_DATA_EXPORTED\' AND "targetId" = $1', [e2e.organizationA.id]);
    expect(audit.rows[0].count).toBe(1);

    const other = await browser.newContext({ baseURL });
    try {
      const adminPage = await other.newPage();
      await login(adminPage, e2e.users.adminA);
      await adminPage.goto("/admin");
      await expect(adminPage.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(adminPage.getByRole("link", { name: "Schoolgegevens downloaden" })).toHaveCount(0);
      expect((await adminPage.request.get("/api/organizations/export")).status()).toBe(403);
    } finally {
      await other.close();
    }
  } finally {
    await db.end();
  }
});

test("deleting a member who belongs to no other school erases the account itself", async ({ page, e2e }) => {
  const db = await database();
  const email = `forget-${crypto.randomUUID()}@example.test`;
  try {
    await login(page, e2e.users.ownerA);
    const created = await apiRequest(page, "/api/organizations/employees", "POST", { email, name: "Te vergeten leerling" });
    expect(created.status).toBe(201);
    const id = (created.body as { employee: { id: string } }).employee.id;
    expect((await apiRequest(page, `/api/organizations/employees/${id}/deactivate`, "POST", {})).status).toBe(200);
    expect((await apiRequest(page, `/api/organizations/employees/${id}`, "DELETE", {})).status).toBe(204);
    const users = await db.query('SELECT COUNT(*)::int AS count FROM "User" WHERE email = $1', [email]);
    expect(users.rows[0].count).toBe(0);
  } finally {
    await db.query('DELETE FROM "User" WHERE email = $1', [email]);
    await db.end();
  }
});
